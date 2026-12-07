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

import { type Adapter, type Fields, routeOf, type Unsubscribe } from '../adapter.js';

/** The part of Bails' client, window.Bails, the adapter uses. */
export interface BailsClient {
	fire(element: Element, event: string, fields?: Record<string, unknown>): boolean;
	onNodeAdded(listener: (element: Element) => void): Unsubscribe;
}

/** The attribute whose URL takes an event, followed by the event's name. */
export const BAILS_EVENT_PREFIX = 'data-bails-on-';

/** The name of the meta element of the request token. */
export const BAILS_TOKEN = 'bails-token';

/** The page's Bails client, loaded before the modules. */
function pageClient(): BailsClient | undefined {
	return (window as { Bails?: BailsClient }).Bails;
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
		onNodeAdded(listener: (element: Element) => void): Unsubscribe {
			return client()?.onNodeAdded(listener) ?? (() => undefined);
		},
		token(): string | null {
			return document.querySelector(`meta[name="${BAILS_TOKEN}"]`)?.getAttribute('content') || null;
		}
	};
}
