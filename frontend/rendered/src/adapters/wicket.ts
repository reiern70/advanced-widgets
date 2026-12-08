/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { ANSWER_MOST, type Adapter, type Call, CALL_NAME, type CallPhase, callOf, checkCallName, type Field, type Fields,
	fieldsFrom, fieldsOf, routeOf, sameOrigin, type Unsubscribe, withQuery } from '../adapter.js';

/** The attributes of a call of Wicket's Ajax the adapter sends. */
export interface WicketCallAttributes {
	u: string;
	m: 'POST';
	e: string;
	c?: string;
	ep: Field[];
}

type Subscriber = (event: unknown, payload: unknown) => void;

/** The part of the page's Wicket the adapter uses. */
export interface WicketGlobal {
	Ajax?: {
		Call?: new () => { ajax(attributes: WicketCallAttributes): unknown };
	};
	Event?: {
		subscribe?(topic: string, subscriber: Subscriber): void;
		unsubscribe?(topic: string, subscriber: Subscriber): void;
		publish?(topic: string, ...payload: unknown[]): void;
		Topic?: Record<string, string>;
	};
}

/** The attribute whose callback URL takes an event, followed by the event's name. */
export const WICKET_EVENT_PREFIX = 'data-antilia-on-';

/** The topic of the function of the name an answer calls, followed by the name. */
export const WICKET_CALL_TOPIC = '/antilia/call/';

/** The topics of a call's moments, and the names Wicket gives them. */
const CALL_TOPICS: ReadonlyArray<[CallPhase, string, string]> = [
	['start', 'AJAX_CALL_INIT', '/ajax/call/init'],
	['success', 'AJAX_CALL_SUCCESS', '/ajax/call/success'],
	['done', 'AJAX_CALL_DONE', '/ajax/call/done']
];

/** The names of the functions registered through the adapter, by the Wicket they are registered with. */
const registered = new WeakMap<WicketGlobal, Set<string>>();

export const WICKET_PUSH_TOPIC = '/websocket/message';

const pushes = new WeakMap<WicketGlobal, Unsubscribe>();

function pushed(page: WicketGlobal, message: unknown): void {
	if (typeof message !== 'string' || message.length > ANSWER_MOST || !message.startsWith('{')) {
		return;
	}
	let sent: unknown;
	try {
		sent = JSON.parse(message);
	} catch {
		return;
	}
	const { call, args } = sent as { call?: unknown; args?: unknown };
	if (typeof call === 'string' && CALL_NAME.test(call) && registered.get(page)?.has(call)) {
		page.Event?.publish?.(WICKET_CALL_TOPIC + call, args);
	}
}

/** The page's Wicket. */
function pageWicket(): WicketGlobal | undefined {
	return (window as { Wicket?: WicketGlobal }).Wicket;
}

/** The URL of the element's own callback of the event, of the page's origin; null for none. */
function callbackOf(element: Element, event: string): string | null {
	return sameOrigin(element.getAttribute(WICKET_EVENT_PREFIX + event), element.ownerDocument);
}

/** The call of the attributes of one of Wicket's: its element by its id, its event and its fields. */
function readCall(kept: Record<string, unknown>): Call | null {
	const { c, e, ep, event: cause } = kept;
	const element = typeof c === 'string' && c !== '' ? document.getElementById(c) : null;
	const type = (cause as { type?: unknown } | null | undefined)?.type;
	const named = Array.isArray(e) ? e.find((each: unknown) => typeof each === 'string') : e;
	const event = typeof type === 'string' && type !== '' ? type : named;
	return element && typeof event === 'string' && event !== '' ? { element, event, fields: fieldsFrom(ep) } : null;
}

/** Subscribes the subscriber to the topic of Wicket's events; null without them. */
function subscribed(page: WicketGlobal | undefined, topic: string, subscriber: Subscriber): Unsubscribe | null {
	const events = page?.Event;
	if (!events?.subscribe) {
		return null;
	}
	events.subscribe(topic, subscriber);
	return () => events.unsubscribe?.(topic, subscriber);
}

/** Calls the listener with each element the topic of Wicket's events tells of. */
function onNode(page: WicketGlobal | undefined, key: string, topic: string, listener: (element: Element) => void):
	Unsubscribe {
	const subscriber: Subscriber = (_event, element) => {
		if (element instanceof Element) {
			listener(element);
		}
	};
	return subscribed(page, page?.Event?.Topic?.[key] ?? topic, subscriber) ?? (() => undefined);
}

/**
 * @param wicket gives the page's Wicket, which the adapter asks for each time
 * @returns the adapter of a page Wicket wrote
 */
export function wicketAdapter(wicket: () => WicketGlobal | undefined = pageWicket): Adapter {
	return {
		name: 'wicket',
		fire(element: Element, event: string, fields?: Fields): boolean {
			const route = routeOf(element, WICKET_EVENT_PREFIX, event);
			const page = wicket();
			const Call = page?.Ajax?.Call;
			if (!route || !page || !Call) {
				return false;
			}
			const url = callbackOf(route, event);
			if (!url) {
				return false;
			}
			const attributes: WicketCallAttributes = { u: url, m: 'POST', e: event, ep: fieldsOf(fields) };
			if (route.id) {
				attributes.c = route.id;
			}
			// as for an event Wicket listens to itself, those listening to the calls' start hear of it first
			page.Event?.publish?.(page.Event.Topic?.AJAX_CALL_INIT ?? '/ajax/call/init', attributes);
			new Call().ajax(attributes);
			return true;
		},
		takes(element: Element, event: string): boolean {
			return !!wicket()?.Ajax?.Call && routeOf(element, WICKET_EVENT_PREFIX, event) === element &&
				callbackOf(element, event) !== null;
		},
		onNodeAdded(listener: (element: Element) => void): Unsubscribe {
			return onNode(wicket(), 'DOM_NODE_ADDED', '/dom/node/added', listener);
		},
		onNodeRemoving(listener: (element: Element) => void): Unsubscribe {
			return onNode(wicket(), 'DOM_NODE_REMOVING', '/dom/node/removing', listener);
		},
		onCall(listener: (call: Call, phase: CallPhase) => void): Unsubscribe {
			const page = wicket();
			const stops = CALL_TOPICS.map(([phase, key, topic]) =>
				subscribed(page, page?.Event?.Topic?.[key] ?? topic, (_event, kept) => {
					const call = callOf(kept, readCall);
					if (call) {
						listener(call, phase);
					}
				})
			);
			return () => stops.forEach((stop) => stop?.());
		},
		register(name: string, fn: (args: unknown) => void): Unsubscribe {
			checkCallName(name);
			const page = wicket();
			if (!page?.Event?.subscribe) {
				return () => undefined;
			}
			const names = registered.get(page) ?? new Set<string>();
			registered.set(page, names);
			if (names.has(name)) {
				throw new Error(`@antilia/rendered: a function is registered as "${name}" already`);
			}
			names.add(name);
			const stop = subscribed(page, WICKET_CALL_TOPIC + name, (_event, args) => fn(args))!;
			if (!pushes.has(page)) {
				pushes.set(page, subscribed(page, WICKET_PUSH_TOPIC, (_event, message) => pushed(page, message))!);
			}
			let live = true;
			return () => {
				if (live) {
					live = false;
					names.delete(name);
					stop();
					if (names.size === 0) {
						pushes.get(page)?.();
						pushes.delete(page);
					}
				}
			};
		},
		resourceUrl(url: string, fields: Fields = {}): string | null {
			const own = sameOrigin(url, document);
			return own === null ? null : withQuery(own, fields);
		},
		token(): string | null {
			return null;
		},
		headers(): Readonly<Record<string, string>> {
			return Object.freeze({});
		}
	};
}
