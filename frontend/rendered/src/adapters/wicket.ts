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

import { type Adapter, type Field, type Fields, fieldsOf, routeOf, type Unsubscribe } from '../adapter.js';

/** The attributes of a call of Wicket's Ajax the adapter sends. */
export interface WicketCallAttributes {
	u: string;
	m: 'POST';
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

/** The page's Wicket. */
function pageWicket(): WicketGlobal | undefined {
	return (window as { Wicket?: WicketGlobal }).Wicket;
}

/**
 * @returns the URL, when it is http or https and of the page's origin; else null
 */
export function sameOrigin(url: string | null, document: Document): string | null {
	if (url === null || url.trim() === '') {
		return null;
	}
	try {
		const resolved = new URL(url, document.baseURI);
		const page = new URL(document.URL);
		return (resolved.protocol === 'http:' || resolved.protocol === 'https:') && resolved.origin === page.origin
			? url
			: null;
	} catch {
		return null;
	}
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
			const url = sameOrigin(route.getAttribute(WICKET_EVENT_PREFIX + event), element.ownerDocument);
			if (!url) {
				return false;
			}
			const attributes: WicketCallAttributes = { u: url, m: 'POST', ep: fieldsOf(fields) };
			if (route.id) {
				attributes.c = route.id;
			}
			// as for an event Wicket listens to itself, those listening to the calls' start hear of it first
			page.Event?.publish?.(page.Event.Topic?.AJAX_CALL_INIT ?? '/ajax/call/init', attributes);
			new Call().ajax(attributes);
			return true;
		},
		onNodeAdded(listener: (element: Element) => void): Unsubscribe {
			const events = wicket()?.Event;
			if (!events?.subscribe) {
				return () => undefined;
			}
			const topic = events.Topic?.DOM_NODE_ADDED ?? '/dom/node/added';
			const subscriber: Subscriber = (_event, element) => {
				if (element instanceof Element) {
					listener(element);
				}
			};
			events.subscribe(topic, subscriber);
			return () => events.unsubscribe?.(topic, subscriber);
		},
		token(): string | null {
			return null;
		}
	};
}
