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
 * What the glue of the widgets for Bails (src/bails) knows of a Bails page: its client, window.Bails, and the meta
 * elements of its <head>. Their source is Bails' docs/ajax-protocol.md (https://github.com/reiern70/bails); this is
 * the part of it the glue uses, which a new version of Bails keeps. The other half of the contract is the options the
 * Rust side of each widget writes into data-antilia-options, whose examples are in fixtures/.
 */

/**
 * The fields a widget sends with an event it fires: a value of text, a number or a boolean, or a list of them under
 * the same name; null and undefined send nothing.
 */
export type Fields = Record<string, unknown>;

/** What the widgets use of the Bails client, window.Bails. */
export interface BailsApi {
	/**
	 * Sends an event the browser does not have, such as a dialog closed with Escape or a table's row action, to the
	 * handler of the element's component, or of the nearest one around it with a handler of the event, as the client
	 * sends the events of the elements.
	 *
	 * @returns whether the event is sent: not when no component there has a handler of it, or the page is going away
	 */
	fire(element: Element, event: string, fields?: Fields): boolean;

	/** Registers the function an Ajax answer's calls, or the page's, name `name`; it gets the call's arguments. */
	register(name: string, fn: (...args: never[]) => unknown): void;

	/** Calls the listener once an update has put an element into the page; returns what stops listening. */
	onNodeAdded(listener: (element: Element) => void): () => void;

	/** Calls the listener before an update takes an element out of the page; returns what stops listening. */
	onNodeRemoving(listener: (element: Element) => void): () => void;

	/** Gives the listener the messages the server pushes; returns what stops listening. */
	onMessage(listener: (message: unknown) => void): () => void;
}

/**
 * The meta elements of a Bails page's <head> the widgets read: bails-state, the token of the page's state, which the
 * client changes with each answer and a widget's resource takes as `s`; and bails-token, the session's token against
 * cross-site requests, which a widget's POST sends in the header Bails-Token.
 */
export type BailsMeta = 'bails-state' | 'bails-token';

declare global {
	interface Window {
		/** The Bails client of the page. */
		Bails?: BailsApi;
	}
}
