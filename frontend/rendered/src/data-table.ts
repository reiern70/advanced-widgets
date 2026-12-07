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
 * The data tables whose markup a server writes (contract/data-table.json), rows and all, with `data-antilia-table` on
 * the <table>. An element of a table with `data-dt-action` sends the table's event `action` when it is clicked, with
 * the fields `action`, the attribute's value, and `key`, the `data-key` of its row when it is in one; a checkbox sends
 * it when it changes: its `data-dt-action` when it is checked, its `data-dt-action-unchecked` when it is not. An
 * element with `aria-disabled="true"` sends nothing. The table's links, which follow their own URLs without a script,
 * send the event instead when the server takes it on the table; it answers with the table rendered again.
 *
 * The module also sets the indeterminate state of the checkboxes with `data-dt-indeterminate`, which no attribute
 * holds; loads the next rows of an infinite table as its last row, `tr.ant-data-table-more`, comes into sight; gives the
 * focus back after an update took the element that had it out of a table, or disabled it: to the element of the same
 * action in the same row, else to an enabled one of the same action, else to the table; and registers
 * `antilia-table-top({ id })`, which scrolls a table whose top is above the window back into sight. It listens to the
 * document's clicks, changes and focus, so a table an update brings works with nothing started for it. It writes no
 * markup.
 */

import type { Adapter, Fields, Unsubscribe } from './adapter.js';

/** The attribute of a table's <table>. */
const TABLE = 'data-antilia-table';

/** The attribute of an element that sends an action, whose value names it. */
const ACTION = 'data-dt-action';

/** The attribute of a checkbox that names the action it sends when it is unchecked. */
const UNCHECKED = 'data-dt-action-unchecked';

/** The attribute of a checkbox shown in its indeterminate state. */
const INDETERMINATE = 'data-dt-indeterminate';

/** The class of the last row of an infinite table that has more rows. */
const MORE = 'ant-data-table-more';

/** The table's event. */
export const EVENT = 'action';

/** The function the server's answers call to scroll a table back into sight. */
export const TOP = 'antilia-table-top';

/** The element of a table that had the focus last, with what finds its like after an update. */
interface Focused {
	element: Element;
	table: string;
	key: string | null;
	action: string | null;
}

/** What the module keeps of a document. */
interface Page {
	adapter: Adapter;
	document: Document;
	/** The tables that sent their next rows' action and wait for its answer. */
	loading: WeakSet<Element>;
	/** Watches the last rows of the infinite tables; none where the browser has no IntersectionObserver. */
	observer: IntersectionObserver | null;
	focused: Focused | null;
	/** Aborted as the module stops: its listeners. */
	listening: AbortController;
}

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The table `element` is in, if it is in one. */
function tableOf(element: Element): HTMLElement | null {
	return element.closest<HTMLElement>(`table[${TABLE}]`);
}

/** The key of the row of `table` that `element` is in; `null` outside its rows. */
function keyOf(element: Element, table: Element): string | null {
	const row = element.closest('tr[data-key]');
	return row && tableOf(row) === table ? row.getAttribute('data-key') : null;
}

/** Sends `action` of the row `element` is in to its table: whether the server took it. */
function send(page: Page, element: Element, action: string | null): boolean {
	const table = tableOf(element);
	if (!table || !action || !page.adapter.takes(table, EVENT)) {
		return false;
	}
	const key = keyOf(element, table);
	const fields: Fields = key === null ? { action } : { action, key };
	return page.adapter.fire(table, EVENT, fields);
}

/** Whether `element` is disabled as an action: it sends nothing, and the focus does not go to it. */
function disabled(element: Element): boolean {
	return element.getAttribute('aria-disabled') === 'true';
}

/** A click on an action that is no checkbox: sent, or nothing at all when it is disabled. */
function clicked(page: Page, event: MouseEvent): void {
	const target = event.target;
	const element = target instanceof Element ? target.closest(`[${ACTION}]`) : null;
	if (!element || element instanceof HTMLInputElement || !tableOf(element)) {
		return;
	}
	if (disabled(element)) {
		event.preventDefault();
		return;
	}
	if (send(page, element, element.getAttribute(ACTION))) {
		event.preventDefault();
	}
}

/** A checkbox of an action that changed: its action, or the one it sends unchecked. */
function changed(page: Page, event: Event): void {
	const input = event.target;
	if (!(input instanceof HTMLInputElement) || input.type !== 'checkbox' || !input.hasAttribute(ACTION)) {
		return;
	}
	const action = input.checked ? input.getAttribute(ACTION) : (input.getAttribute(UNCHECKED) ?? input.getAttribute(ACTION));
	send(page, input, action);
}

/** Sets the indeterminate state of the checkboxes of the tables in `root`. */
function mark(root: ParentNode): void {
	for (const box of root.querySelectorAll<HTMLInputElement>(`table[${TABLE}] input[type="checkbox"][${ACTION}]`)) {
		box.indeterminate = box.hasAttribute(INDETERMINATE);
	}
}

/** The last rows of infinite tables that came into sight: each sends its table's next rows' action, once at a time. */
function seen(page: Page, entries: IntersectionObserverEntry[]): void {
	for (const entry of entries) {
		const table = tableOf(entry.target);
		if (!entry.isIntersecting || !table || page.loading.has(table) || !entry.target.isConnected) {
			continue;
		}
		const link = entry.target.querySelector(`[${ACTION}]`);
		if (link && send(page, link, link.getAttribute(ACTION))) {
			page.loading.add(table);
		}
	}
}

/** Watches the last rows of the infinite tables in `root` anew, which tells at once those already in sight. */
function watch(page: Page, root: ParentNode): void {
	if (!page.observer) {
		return;
	}
	for (const row of root.querySelectorAll(`table[${TABLE}] tr.${MORE}`)) {
		page.observer.unobserve(row);
		page.observer.observe(row);
	}
}

/** Stops watching the last rows in `element`, which an update takes out of the page. */
function unwatch(page: Page, element: Element): void {
	if (!page.observer) {
		return;
	}
	const rows = element.matches(`tr.${MORE}`) ? [element] : Array.from(element.querySelectorAll(`tr.${MORE}`));
	for (const row of rows) {
		page.observer.unobserve(row);
	}
}

/** Keeps what finds the like of the element of a table that took the focus. */
function focused(page: Page, event: FocusEvent): void {
	const target = event.target;
	const table = target instanceof Element ? tableOf(target) : null;
	page.focused =
		target instanceof Element && table && table.id !== ''
			? { element: target, table: table.id, key: keyOf(target, table), action: target.getAttribute(ACTION) }
			: null;
}

/** Gives the focus back to a table whose update took away the element that had it, or disabled it. */
function refocus(page: Page): void {
	const last = page.focused;
	if (!last || (last.element.isConnected && !disabled(last.element))) {
		return;
	}
	const active = page.document.activeElement;
	if (active && active !== page.document.body && active !== last.element && active.isConnected) {
		return;
	}
	const table = page.document.getElementById(last.table);
	if (!table || tableOf(table) !== table) {
		return;
	}
	let target: HTMLElement | null = null;
	if (last.action !== null) {
		const like = Array.from(table.querySelectorAll<HTMLElement>(`[${ACTION}]`)).filter(
			(element) => element.getAttribute(ACTION) === last.action && tableOf(element) === table && !disabled(element)
		);
		target = like.find((element) => last.key !== null && keyOf(element, table) === last.key) ?? like[0] ?? null;
	}
	if (!target) {
		target = table;
		if (!table.hasAttribute('tabindex')) {
			table.tabIndex = -1;
		}
	}
	target.focus({ preventScroll: true });
}

/** Scrolls the table of the call's `id` back into sight when its top is above the window. */
function top(page: Page, sent: unknown): void {
	const id = typeof sent === 'object' && sent !== null ? (sent as { id?: unknown }).id : undefined;
	const table = typeof id === 'string' ? page.document.getElementById(id) : null;
	if (table && tableOf(table) === table && table.getBoundingClientRect().top < 0) {
		table.scrollIntoView({ block: 'start' });
	}
}

/** After each call: the checkboxes' states, the tables' focus, and their last rows watched anew. */
function updated(page: Page): void {
	mark(page.document);
	refocus(page);
	watch(page, page.document);
}

/**
 * Starts the data tables of the document, those an update of the page brings too; once for a document.
 *
 * @param adapter the server's, which takes the tables' event, tells of the calls and of the elements an update takes
 *        out, and calls TOP
 * @param document the document
 * @returns stops them
 */
export function startDataTable(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const view = document.defaultView ?? window;
	const page: Page = {
		adapter,
		document,
		loading: new WeakSet(),
		observer: null,
		focused: null,
		listening: new AbortController()
	};
	if (typeof view.IntersectionObserver === 'function') {
		page.observer = new view.IntersectionObserver((entries) => seen(page, entries));
	}
	const { signal } = page.listening;
	document.addEventListener('click', (event) => clicked(page, event), { signal });
	document.addEventListener('change', (event) => changed(page, event), { signal });
	document.addEventListener('focusin', (event) => focused(page, event), { signal });
	const unsubscribe = [
		adapter.register(TOP, (sent) => top(page, sent)),
		adapter.onCall((call, phase) => {
			if (phase === 'done') {
				const table = tableOf(call.element);
				if (table) {
					page.loading.delete(table);
				}
				updated(page);
			}
		}),
		adapter.onNodeRemoving((element) => unwatch(page, element))
	];
	mark(document);
	watch(page, document);
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			page.listening.abort();
			page.observer?.disconnect();
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(document, stop);
	return stop;
}
