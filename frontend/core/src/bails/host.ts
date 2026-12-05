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

/*
 * The host of Advanced Widgets' @antilia/core in a Bails page: what its components need of the page they run in, from
 * the Bails client, window.Bails (bails-client.d.ts). They start and stop with their elements as the client's
 * updates add and take them out, and get the messages the server pushes; their errors go to the console.
 */

import type { Host } from '../host.js';
import type { BailsApi, BailsMeta } from './bails-client.js';

export type { BailsApi, BailsMeta, Fields } from './bails-client.js';

/** Where the host writes errors. */
export interface ErrorLog {
	error(message: string, error?: unknown): void;
}

/**
 * @param bails the page's client
 * @param log where errors go, the console by default
 * @returns the host of @antilia/core backed by the client
 */
export function bailsHost(bails: BailsApi, log: ErrorLog = console): Host {
	return {
		onNodeAdded: (listener) => bails.onNodeAdded(listener),
		onNodeRemoving: (listener) => bails.onNodeRemoving(listener),
		onMessage: (listener) => bails.onMessage(listener),
		log: {
			error(message, error) {
				log.error(message, error);
			}
		}
	};
}

/**
 * @param document the page
 * @param name the meta element's name
 * @returns what the page's meta element of that name holds, as the client's last answer left it; empty without one
 */
export function meta(document: Document, name: BailsMeta): string {
	return document.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)?.content ?? '';
}
