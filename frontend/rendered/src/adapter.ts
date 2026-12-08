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

/** A call an element of the page makes to the server: the same object at each of its moments. */
export interface Call {
	/** The element that makes it. */
	readonly element: Element;
	/** Its event. */
	readonly event: string;
	/** The fields it sends, as they were when it started. */
	readonly fields: Fields;
}

/** The moments of a call: it starts, the server took it, it is over, taken or not. */
export type CallPhase = 'start' | 'success' | 'done';

/** The names of the functions a server's answer calls: lowercase letters, digits, dots and dashes, a letter first. */
export const CALL_NAME = /^[a-z][a-z0-9.-]*$/;

export const ANSWER_MOST = 4_000_000;

/** How a module talks to the server that wrote its markup. */
export interface Adapter {
	/** The server: 'bails', 'wicket' or 'none'. */
	readonly name: string;

	/** Sends the event of the element to the server; false when the server takes no such event there, or is not in the page. */
	fire(element: Element, event: string, fields?: Fields): boolean;

	/** Whether the element itself, not one around it, sends the event to the server, which is in the page to take it. */
	takes(element: Element, event: string): boolean;

	/** Calls the listener with each element an update of the page puts into it. */
	onNodeAdded(listener: (element: Element) => void): Unsubscribe;

	/** Calls the listener with each element an update of the page is about to take out of it. */
	onNodeRemoving(listener: (element: Element) => void): Unsubscribe;

	/** Calls the listener at each moment of each call the page's elements make, with the same call each time. */
	onCall(listener: (call: Call, phase: CallPhase) => void): Unsubscribe;

	/**
	 * Registers the function the server's answers call by the name, which gets the call's argument; throws for a name
	 * that is not of CALL_NAME, or that another function holds.
	 */
	register(name: string, fn: (args: unknown) => void): Unsubscribe;

	/**
	 * @returns the URL of a module's own request: the url, when it is http(s) of the page's origin, with the fields and
	 *          what the server finds the page by; null for any other
	 */
	resourceUrl(url: string, fields?: Fields): string | null;

	/** The token the server checks on a module's own requests; null when it checks none. */
	token(): string | null;

	/** The headers a module's own request carries for the server to check it; a module sends them to the page's origin only. */
	headers(): Readonly<Record<string, string>>;
}

/** A page without a server to talk to. */
export const noServer: Adapter = Object.freeze({
	name: 'none',
	fire: () => false,
	takes: () => false,
	onNodeAdded: () => () => undefined,
	onNodeRemoving: () => () => undefined,
	onCall: () => () => undefined,
	register: (name: string) => {
		checkCallName(name);
		return () => undefined;
	},
	resourceUrl: () => null,
	token: () => null,
	headers: () => Object.freeze({})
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

/** Throws for the name of a function an answer calls that is not of CALL_NAME. */
export function checkCallName(name: string): void {
	if (typeof name !== 'string' || !CALL_NAME.test(name)) {
		throw new TypeError(`@antilia/rendered: "${String(name)}" is no name of a function an answer calls`);
	}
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
 * @returns the URL with the fields added to its query, before its fragment; the URL as it is without fields
 */
export function withQuery(url: string, fields: Fields = {}): string {
	const pairs = fieldsOf(fields).map(({ name, value }) => `${encodeURIComponent(name)}=${encodeURIComponent(value)}`);
	if (pairs.length === 0) {
		return url;
	}
	const hash = url.indexOf('#');
	const path = hash < 0 ? url : url.slice(0, hash);
	const fragment = hash < 0 ? '' : url.slice(hash);
	const joint = !path.includes('?') ? '?' : path.endsWith('?') || path.endsWith('&') ? '' : '&';
	return `${path}${joint}${pairs.join('&')}${fragment}`;
}

/**
 * @returns the fields a server's client keeps for a call, a list of {name, value} or an object of them, by their names:
 *          a list for a name sent more than once; a value that is no text, number or boolean, as a file, is left out
 */
export function fieldsFrom(sent: unknown): Fields {
	const pairs: Array<[string, unknown]> = Array.isArray(sent)
		? sent.flatMap((each: unknown) => {
			const { name, value } = (each ?? {}) as { name?: unknown; value?: unknown };
			return typeof name === 'string' ? [[name, value] as [string, unknown]] : [];
		})
		: typeof sent === 'object' && sent !== null
			? Object.entries(sent)
			: [];
	const fields: Record<string, string | number | boolean | Array<string | number | boolean>> = {};
	for (const [name, value] of pairs) {
		const values = (Array.isArray(value) ? value : [value]).filter(
			(each): each is string | number | boolean => ['string', 'number', 'boolean'].includes(typeof each)
		);
		for (const each of values) {
			const before = fields[name];
			fields[name] = before === undefined ? each : [...(Array.isArray(before) ? before : [before]), each];
		}
	}
	for (const value of Object.values(fields)) {
		if (Array.isArray(value)) {
			Object.freeze(value);
		}
	}
	return Object.freeze(fields);
}

/** The calls made, by the objects a server's client keeps of them. */
const calls = new WeakMap<object, Call>();

/**
 * @param kept the object a server's client keeps of a call, and gives at each of its moments
 * @param read makes the call of it; null when it has no element or no event
 * @returns the call of the object, the same each time; null for none
 */
export function callOf(kept: unknown, read: (kept: Record<string, unknown>) => Call | null): Call | null {
	if (typeof kept !== 'object' || kept === null) {
		return null;
	}
	let call = calls.get(kept);
	if (!call) {
		const made = read(kept as Record<string, unknown>);
		if (!made) {
			return null;
		}
		call = Object.freeze({ element: made.element, event: made.event, fields: made.fields });
		calls.set(kept, call);
	}
	return call;
}
