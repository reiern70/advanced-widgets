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

import { type Adapter, type Call, type CallPhase, callOf, checkCallName, type Fields, fieldsFrom, routeOf, sameOrigin,
	type Unsubscribe, withQuery } from '../adapter.js';

/** A listener of a topic of Bails' client: the topic's event, then what the topic publishes. */
type Subscriber = (event: unknown, payload: unknown) => void;

/** The part of Bails' client, window.Bails, the adapter uses. */
export interface BailsClient {
	fire(element: Element, event: string, fields?: Record<string, unknown>): boolean;
	onNodeAdded(listener: (element: Element) => void): Unsubscribe;
	onNodeRemoving?(listener: (element: Element) => void): Unsubscribe;
	register?(name: string, fn: (...args: never[]) => unknown): void;
	Event?: {
		Topic?: Readonly<Record<string, string>>;
		subscribe?(topic: string, subscriber: Subscriber): Unsubscribe;
	};
}

/** The attribute whose URL takes an event, followed by the event's name. */
export const BAILS_EVENT_PREFIX = 'data-bails-on-';

/** The name of the meta element of the request token. */
export const BAILS_TOKEN = 'bails-token';

/** The header of the request token on a module's own requests. */
export const BAILS_TOKEN_HEADER = 'Bails-Token';

/** The name of the meta element of the page's state, which a module's own request carries as BAILS_STATE_PARAM. */
export const BAILS_STATE = 'bails-state';

/** The parameter of the page's state. */
export const BAILS_STATE_PARAM = 's';

/** The topics of a call's moments, and the names Bails' client gives them. */
const CALL_TOPICS: ReadonlyArray<[CallPhase, string, string]> = [
	['start', 'AJAX_CALL_INIT', '/ajax/call/init'],
	['success', 'AJAX_CALL_SUCCESS', '/ajax/call/success'],
	['done', 'AJAX_CALL_DONE', '/ajax/call/done']
];

/** The names of the functions registered through the adapter, by the clients they are registered with. */
const registered = new WeakMap<BailsClient, Set<string>>();

/** The page's Bails client, loaded before the modules. */
function pageClient(): BailsClient | undefined {
	return (window as { Bails?: BailsClient }).Bails;
}

/** The content of the page's meta element of the name; null when it has none, or an empty one. */
function meta(name: string): string | null {
	return document.querySelector(`meta[name="${name}"]`)?.getAttribute('content') || null;
}

/** The call of what Bails' client keeps of one: its element, its event and its fields. */
function readCall(kept: Record<string, unknown>): Call | null {
	const { element, e, ep } = kept;
	return element instanceof Element && typeof e === 'string' ? { element, event: e, fields: fieldsFrom(ep) } : null;
}

/**
 * @param client gives Bails' client, which the adapter asks for each time
 * @returns the adapter of a page Bails wrote
 */
export function bailsAdapter(client: () => BailsClient | undefined = pageClient): Adapter {
	return {
		name: 'bails',
		fire(element: Element, event: string, fields?: Fields): boolean {
			const bails = client();
			return !!bails && routeOf(element, BAILS_EVENT_PREFIX, event) !== null && bails.fire(element, event, fields);
		},
		takes(element: Element, event: string): boolean {
			return !!client() && routeOf(element, BAILS_EVENT_PREFIX, event) === element;
		},
		onNodeAdded(listener: (element: Element) => void): Unsubscribe {
			return client()?.onNodeAdded(listener) ?? (() => undefined);
		},
		onNodeRemoving(listener: (element: Element) => void): Unsubscribe {
			return client()?.onNodeRemoving?.(listener) ?? (() => undefined);
		},
		onCall(listener: (call: Call, phase: CallPhase) => void): Unsubscribe {
			const events = client()?.Event;
			if (!events?.subscribe) {
				return () => undefined;
			}
			const stops = CALL_TOPICS.map(([phase, key, topic]) =>
				events.subscribe!(events.Topic?.[key] ?? topic, (_event, kept) => {
					const call = callOf(kept, readCall);
					if (call) {
						listener(call, phase);
					}
				})
			);
			return () => stops.forEach((stop) => stop());
		},
		register(name: string, fn: (args: unknown) => void): Unsubscribe {
			checkCallName(name);
			const bails = client();
			if (!bails?.register) {
				return () => undefined;
			}
			const names = registered.get(bails) ?? new Set<string>();
			registered.set(bails, names);
			if (names.has(name)) {
				throw new Error(`@antilia/rendered: a function is registered as "${name}" already`);
			}
			names.add(name);
			let live = true;
			// Bails' client keeps a function until another takes its name: this one does nothing once stopped
			bails.register(name, (args: unknown) => {
				if (live) {
					fn(args);
				}
			});
			return () => {
				if (live) {
					live = false;
					names.delete(name);
				}
			};
		},
		resourceUrl(url: string, fields: Fields = {}): string | null {
			const own = sameOrigin(url, document);
			const state = meta(BAILS_STATE);
			return own === null ? null : withQuery(own, state === null ? fields : { ...fields, [BAILS_STATE_PARAM]: state });
		},
		token(): string | null {
			return meta(BAILS_TOKEN);
		},
		headers(): Readonly<Record<string, string>> {
			const token = meta(BAILS_TOKEN);
			const headers: Record<string, string> = token === null ? {} : { [BAILS_TOKEN_HEADER]: token };
			return Object.freeze(headers);
		}
	};
}
