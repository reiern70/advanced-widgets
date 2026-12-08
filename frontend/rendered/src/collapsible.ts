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

/* The collapsible panels whose markup a server writes (contract/collapsible.json): one the server remembers reports its toggles. */

import type { Adapter, Unsubscribe } from './adapter.js';

/** The attribute of a panel's <details> whose server remembers it: whether the server knows it expanded. */
export const EXPANDED = 'data-antilia-expanded';

/** The event a toggle sends, with the field open. */
export const TOGGLE = 'toggle';

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/**
 * Starts the collapsible panels of the document; once for a document.
 *
 * @param adapter the server's, which takes the toggles
 * @param page the document
 * @returns stops them
 */
export function startCollapsibles(adapter: Adapter, page: Document = document): Unsubscribe {
	const before = started.get(page);
	if (before) {
		return before;
	}
	// the browser fires toggle also as it puts in a <details open>: only a state the server does not know is sent
	const toggled = (event: Event): void => {
		const details = event.target;
		if (!(details instanceof Element) || details.localName !== 'details' ||
			!details.classList.contains('antilia-collapsible') || !details.hasAttribute(EXPANDED)) {
			return;
		}
		const open = (details as HTMLDetailsElement).open;
		if ((details.getAttribute(EXPANDED) === 'true') !== open && adapter.fire(details, TOGGLE, { open })) {
			details.setAttribute(EXPANDED, String(open));
		}
	};
	page.addEventListener(TOGGLE, toggled, true);
	const stop = (): void => {
		if (started.get(page) === stop) {
			started.delete(page);
			page.removeEventListener(TOGGLE, toggled, true);
		}
	};
	started.set(page, stop);
	return stop;
}
