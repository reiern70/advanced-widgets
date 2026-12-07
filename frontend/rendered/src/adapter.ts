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

/** Stops listening. */
export type Unsubscribe = () => void;

/** A field's value: null and undefined send nothing, an array a field for each of its items. */
export type FieldValue = string | number | boolean | null | undefined | readonly (string | number | boolean)[];

/** The fields an event carries, by their names. */
export type Fields = Readonly<Record<string, FieldValue>>;

/** A field as a request carries it. */
export interface Field {
	name: string;
	value: string;
}

/** How a module talks to the server that wrote its markup. */
export interface Adapter {
	/** The server: 'bails', 'wicket' or 'none'. */
	readonly name: string;

	/** Sends the event of the element to the server; false when the server takes no such event there, or is not in the page. */
	fire(element: Element, event: string, fields?: Fields): boolean;

	/** Calls the listener with each element an update of the page puts into it. */
	onNodeAdded(listener: (element: Element) => void): Unsubscribe;

	/** The token the server checks on a module's own requests; null when it checks none. */
	token(): string | null;
}

/** A page without a server to talk to. */
export const noServer: Adapter = Object.freeze({
	name: 'none',
	fire: () => false,
	onNodeAdded: () => () => undefined,
	token: () => null
});

/** The names of events, which name attributes too. */
const EVENT = /^[a-z][a-z0-9-]*$/;

/**
 * @returns the fields as a request carries them, in their order
 */
export function fieldsOf(fields: Fields = {}): Field[] {
	const list: Field[] = [];
	for (const [name, value] of Object.entries(fields)) {
		const values: readonly unknown[] = Array.isArray(value) ? value : [value];
		for (const each of values) {
			if (each !== null && each !== undefined) {
				list.push({ name, value: String(each) });
			}
		}
	}
	return list;
}

/**
 * @returns the element, or the closest one around it, whose attribute prefix + event routes the event; null for none
 *          or for an event name that is not lowercase letters, digits and dashes
 */
export function routeOf(element: Element, prefix: string, event: string): Element | null {
	return EVENT.test(event) ? element.closest(`[${prefix}${event}]`) : null;
}
