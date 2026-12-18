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
 * it when it changes: its `data-dt-action` when it is checked, its `data-dt-action-unchecked` when it is not; a
 * <select> sends it when it changes, with its value as the field `value`. An element with `aria-disabled="true"` sends
 * nothing. The table's links, which follow their own URLs without a script, send the event instead when the server
 * takes it on the table; it answers with the table rendered again.
 *
 * The module also sets the indeterminate state of the checkboxes with `data-dt-indeterminate`, which no attribute
 * holds; shows a row selected, and the page's checkbox checked or mixed, as soon as a checkbox changes, before the
 * answer; toggles the columns of a column chooser and sends its apply button's action with the columns chosen as the
 * field `value`, and closes it on Escape or a click outside; sends the action `data-dt-close` of a table's overlay on
 * Escape, unless a field in it changed, and places the overlay's window where the table is in sight; lays out a body
 * of a height, `data-dt-body-height`, whose rows are in a table of their own, under the header; sizes the columns of a
 * `colgroup.ant-data-table-colgroup`; loads the next rows of an infinite table as its last row,
 * `tr.ant-data-table-more`, comes into sight; gives the focus back after an update took the element that had it out
 * of a table, or disabled it: to the element of the same action in the same row, else to an enabled one of the same
 * action, else to the table; and registers `antilia-table-top({ id })`, which scrolls a table whose top is above the
 * window back into sight. It listens to the document's clicks, changes, keys and focus, so a table an update brings
 * works with nothing started for it. It writes no markup but copies of a row template filled with rows of JSON: it sets
 * properties, classes and the styles of the layout.
 */

import { ANSWER_MOST, type Adapter, type Fields, sameOrigin, type Unsubscribe } from './adapter.js';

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

/** The checkbox of a row's selection. */
const ROW_BOX = 'input.ant-data-table-select';

/** The checkbox of the selection of the page's rows. */
const PAGE_BOX = 'input.ant-data-table-select-page';

/** The attribute of a table whose rows are selected one at a time, of the value `one`. */
const SELECTION = 'data-dt-selection';

/** The attribute of a table naming the classes of its selected rows; AW's `selected` when it has none. */
const SELECTED_CLASS = 'data-dt-selected-class';

/** A table's column chooser. */
const CHOOSER = 'details.ant-data-table-column-chooser';

/** The attribute of a column chooser's button naming its column. */
const COLUMN = 'data-dt-column';

/** The attribute of a column chooser's button that sends the columns chosen. */
const APPLY = 'data-dt-apply';

/** A table's overlay: a question or a form over it. */
const OVERLAY = 'caption.ant-data-table-overlay';

/** The class of an overlay over the whole page, which CSS places. */
const OVER_PAGE = 'ant-data-table-overlay-body';

/** The window of an overlay. */
const WINDOW = '.ant-data-table-overlay-window';

/** The attribute of an overlay naming the action that closes it. */
const CLOSE = 'data-dt-close';

/** The attribute of an element in an overlay that the user changed, such as a form the server wrote again. */
const CHANGED = 'data-dt-changed';

/** The element of a body of a height, which scrolls the rows. */
const BODY = '.ant-data-table-body';

/** The attribute of a body naming its height. */
const HEIGHT = 'data-dt-body-height';

/** A body's height: a length in pixels, a share of the table's parent, or of the font's or the window's sizes. */
export const HEIGHT_PATTERN = /^\d{1,4}(\.\d{1,4})?(px|%|rem|em|vh)$/;

/** The table of the rows, in a body of a height. */
const ROWS = 'table.ant-data-table-rows';

/** The columns a server sizes, or leaves to the module to fit to the rows. */
const COLGROUP = 'colgroup.ant-data-table-colgroup';

/** The attribute of a column naming its width. */
const WIDTH = 'data-dt-width';

/** A column's width: a share of the table, or a length. */
export const WIDTH_PATTERN = /^(\d{1,3}(\.\d{1,6})?%|\d{1,4}(\.\d{1,4})?(px|rem|em))$/;

/** The attribute of a table as wide as its parent. */
const FILL = 'data-dt-fill';

/** The header cells' row. */
const HEADERS = 'tr.ant-data-table-headers';

/** The empty cell at the end of the rows, under the room of a body's scroll bar. */
const FILLER = 'ant-data-table-filler';

/** The longest value an action sends; one longer is not sent. */
export const VALUE_MOST = 256;

/** The table's event. */
export const EVENT = 'action';

/** The function the server's answers call to scroll a table back into sight. */
export const TOP = 'antilia-table-top';

export const ROWS_CALL = 'antilia-table-rows';

const TEMPLATE = 'template.ant-data-table-row-template';

const ROWS_URL = 'data-dt-rows';

const FIRST = 'data-dt-first';

const COUNT = 'data-dt-count';

const ITEM_COUNT = 'data-dt-item-count';

const RECOUNT = 'data-dt-recount';

const POLL = 'data-dt-poll';

export const POLL_PATTERN = /^[1-9]\d{3,6}$/;

const FIELD = 'data-dt-field';

const CHECKED = 'data-dt-checked';

const FILLS = 'data-dt-attr-';

const FILLED: Readonly<Record<string, readonly string[] | null>> = {
	'aria-label': null,
	'aria-description': null,
	title: null,
	alt: ['img', 'area', 'input'],
	value: ['input', 'option', 'button', 'progress', 'meter'],
	href: ['a', 'area'],
	'data-antilia-copy': null
};

/** The attribute naming the path of a row's value an element takes as a class. */
const CLASS = 'data-dt-class';

/** A class a row's value adds to an element. */
export const CLASS_TOKEN = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;

/** The schemes of the links a row fills that leave the page's origin. */
const LINK_SCHEMES = ['mailto:', 'tel:'];

const ROWS_ERROR = 'tr.ant-data-table-rows-error';

const ACTION_DISABLED = 'ant-data-table-action-disabled';

const UNAVAILABLE = 'data-dt-unavailable';

export const COUNT_MOST = 1000;

export const TEXT_MOST = 1000;

export { ANSWER_MOST };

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
	/** Watches the tables of bodies of a height and their header cells; none where the browser has no ResizeObserver. */
	resizing: ResizeObserver | null;
	/** The tables whose columns were fitted to their rows. */
	fitted: WeakSet<Element>;
	/** Aborted as the module stops: its listeners. */
	listening: AbortController;
	fetching: Map<Element, AbortController>;
	polls: Map<Element, ReturnType<typeof setTimeout>>;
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

/** Sends `action` of the row `element` is in to its table, with `value` if any: whether the server took it. */
function send(page: Page, element: Element, action: string | null, value: string | null = null): boolean {
	const table = tableOf(element);
	if (!table || !action || !page.adapter.takes(table, EVENT) || (value !== null && value.length > VALUE_MOST)) {
		return false;
	}
	const key = keyOf(element, table);
	const fields: Fields = { action, ...(key === null ? {} : { key }), ...(value === null ? {} : { value }) };
	return page.adapter.fire(table, EVENT, fields);
}

/** Whether `element` is disabled as an action: it sends nothing, and the focus does not go to it. */
function disabled(element: Element): boolean {
	return element.getAttribute('aria-disabled') === 'true';
}

/** A click on an action that is no field: sent, or nothing at all when it is disabled; a column chooser's columns. */
function clicked(page: Page, event: MouseEvent): void {
	const target = event.target;
	closeChoosers(page, target instanceof Node ? target : null);
	if (!(target instanceof Element)) {
		return;
	}
	const column = target.closest(`${CHOOSER} [${COLUMN}]`);
	if (column && tableOf(column)) {
		column.setAttribute('aria-pressed', String(column.getAttribute('aria-pressed') !== 'true'));
		updateChooser(column.closest(CHOOSER)!);
		return;
	}
	const element = target.closest(`[${ACTION}]`);
	if (!element || element instanceof HTMLInputElement || element instanceof HTMLSelectElement || !tableOf(element)) {
		return;
	}
	if (disabled(element)) {
		event.preventDefault();
		return;
	}
	const chooser = element.hasAttribute(APPLY) ? element.closest<HTMLDetailsElement>(CHOOSER) : null;
	if (send(page, element, element.getAttribute(ACTION), chooser ? chosen(chooser) : null)) {
		event.preventDefault();
		if (chooser) {
			chooser.open = false;
		}
	}
}

/** A field of an action that changed: a checkbox's action, or the one it sends unchecked; a <select>'s, with its value. */
function changed(page: Page, event: Event): void {
	const field = event.target;
	if (field instanceof HTMLSelectElement && field.hasAttribute(ACTION) && tableOf(field) && !disabled(field)) {
		send(page, field, field.getAttribute(ACTION), field.value);
		return;
	}
	if (!(field instanceof HTMLInputElement) || field.type !== 'checkbox' || !field.hasAttribute(ACTION)) {
		return;
	}
	select(field);
	const action = field.checked ? field.getAttribute(ACTION) : (field.getAttribute(UNCHECKED) ?? field.getAttribute(ACTION));
	send(page, field, action);
}

/** The rows of the table, not those of a table in one of its cells. */
function rowsOf(table: Element): HTMLTableRowElement[] {
	return Array.from(table.querySelectorAll<HTMLTableRowElement>('tr[data-key]')).filter((row) => tableOf(row) === table);
}

/** The checkbox of the row's selection, if it has one. */
function boxOf(row: Element): HTMLInputElement | null {
	return Array.from(row.querySelectorAll<HTMLInputElement>(ROW_BOX)).find((box) => box.closest('tr') === row) ?? null;
}

/**
 * Shows at once the selection a checkbox changed: the page's checkbox checks or unchecks every row's, a row's alone
 * leaves the others unchecked in a table of one selected row at a time; then the rows checked are shown selected, and
 * the page's checkbox checked when all are, mixed when some are.
 */
function select(box: HTMLInputElement): void {
	const table = tableOf(box);
	if (!table || !(box.matches(ROW_BOX) || box.matches(PAGE_BOX))) {
		return;
	}
	const rows = rowsOf(table);
	const boxes = rows.map(boxOf);
	if (box.matches(PAGE_BOX)) {
		boxes.forEach((each) => {
			if (each) {
				each.checked = box.checked;
			}
		});
	} else if (box.checked && table.getAttribute(SELECTION) === 'one') {
		boxes.forEach((each) => {
			if (each && each !== box) {
				each.checked = false;
			}
		});
	}
	const classes = (table.getAttribute(SELECTED_CLASS) ?? 'selected').split(/\s+/).filter(Boolean);
	rows.forEach((row, index) => {
		const checked = boxes[index]?.checked ?? false;
		classes.forEach((name) => row.classList.toggle(name, checked));
	});
	markPage(table, boxes);
}

/** Checks the page's checkbox when all rows' boxes are, mixed when some are. */
function markPage(table: Element, boxes: (HTMLInputElement | null)[]): void {
	const page = Array.from(table.querySelectorAll<HTMLInputElement>(PAGE_BOX)).find((each) => tableOf(each) === table);
	if (page) {
		const shown = boxes.filter((each): each is HTMLInputElement => each !== null);
		const checked = shown.filter((each) => each.checked).length;
		page.checked = shown.length > 0 && checked === shown.length;
		page.indeterminate = checked > 0 && checked < shown.length;
	}
}

/** The columns a chooser has chosen, by their ids, separated by commas. */
function chosen(chooser: Element): string {
	return Array.from(chooser.querySelectorAll(`[${COLUMN}][aria-pressed="true"]`))
		.map((column) => column.getAttribute(COLUMN))
		.join(',');
}

/** Disables a chooser's apply button while it has no column chosen. */
function updateChooser(chooser: Element): void {
	const apply = chooser.querySelector<HTMLButtonElement>(`button[${APPLY}]`);
	if (apply) {
		apply.disabled = chooser.querySelector(`[${COLUMN}][aria-pressed="true"]`) === null;
	}
}

/** Closes the open choosers of the tables but the one the click went into. */
function closeChoosers(page: Page, target: Node | null): void {
	for (const chooser of page.document.querySelectorAll<HTMLDetailsElement>(`table[${TABLE}] ${CHOOSER}[open]`)) {
		if (!target || !chooser.contains(target)) {
			chooser.open = false;
		}
	}
}

/** Whether the user changed a field in the element, or an element in it says so. */
function changedIn(element: Element): boolean {
	if (element.querySelector(`[${CHANGED}]`)) {
		return true;
	}
	return Array.from(element.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
		'input, select, textarea')).some((field) => {
		if (field instanceof HTMLInputElement && (field.type === 'checkbox' || field.type === 'radio')) {
			return field.checked !== field.defaultChecked;
		}
		if (field instanceof HTMLSelectElement) {
			const options = Array.from(field.options);
			const preset = options.some((option) => option.defaultSelected);
			return options.some((option, index) =>
				option.selected !== (option.defaultSelected || (!preset && !field.multiple && index === 0)));
		}
		return field.value !== field.defaultValue;
	});
}

/** Escape: closes the open chooser it was pressed in, or sends the closing action of the overlay, unless changed. */
function pressed(page: Page, event: KeyboardEvent): void {
	const target = event.target;
	if (event.key !== 'Escape' || !(target instanceof Element) || !tableOf(target)) {
		return;
	}
	const chooser = target.closest<HTMLDetailsElement>(CHOOSER);
	if (chooser?.open) {
		event.preventDefault();
		chooser.open = false;
		chooser.querySelector<HTMLElement>('summary')?.focus();
		return;
	}
	const overlay = target.closest<HTMLElement>(OVERLAY);
	if (overlay && !overlay.hidden) {
		event.preventDefault();
		if (!changedIn(overlay)) {
			send(page, overlay, overlay.getAttribute(CLOSE));
		}
	}
}

/** Moves the windows of the tables' overlays shown into the part of their table in sight; CSS places those over the page. */
function place(root: ParentNode): void {
	for (const box of root.querySelectorAll<HTMLElement>(`table[${TABLE}] > ${OVERLAY}:not([hidden]) > ${WINDOW}`)) {
		const table = tableOf(box);
		if (!table || box.parentElement!.classList.contains(OVER_PAGE)) {
			continue;
		}
		const margin = 16;
		const highest = Math.max(margin, table.offsetHeight - box.offsetHeight - margin);
		box.style.top = `${Math.min(Math.max(margin, margin - table.getBoundingClientRect().top), highest)}px`;
	}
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
		if (templateOf(table)) {
			load(page, table, true);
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

/** The body of a height of the table, with the table of its rows. */
function bodyOf(table: Element): { body: HTMLElement; rows: HTMLTableElement } | null {
	const body = Array.from(table.querySelectorAll<HTMLElement>(BODY)).find((each) => tableOf(each) === table);
	const rows = body?.querySelector<HTMLTableElement>(ROWS);
	return body && rows ? { body, rows } : null;
}

/** The header cells of the table, the filler's too. */
function headersOf(table: Element): HTMLTableCellElement[] {
	const row = Array.from(table.querySelectorAll<HTMLTableRowElement>(HEADERS)).find((each) => tableOf(each) === table);
	return row ? Array.from(row.cells) : [];
}

/** The columns of a table's own colgroup, or of the table of its rows. */
function colsOf(table: Element, selector = COLGROUP): HTMLTableColElement[] {
	const colgroup = Array.from(table.children).find((each) => each.matches(selector));
	return colgroup ? Array.from(colgroup.children).filter((each) => each instanceof HTMLTableColElement) : [];
}

/**
 * @returns the height of a body as `value` names it, of HEIGHT_PATTERN; a share of the height of the table's parent in
 *          pixels when that parent has a height of its own, which does not depend on the table; '' for none
 */
function heightOf(table: HTMLElement, value: string | null): string {
	if (value === null || !HEIGHT_PATTERN.test(value)) {
		return '';
	}
	if (!value.endsWith('%')) {
		return value;
	}
	// a table of the document's, in an element
	const parent = table.parentElement!;
	const height = parent.clientHeight;
	table.style.display = 'none';
	const without = parent.clientHeight;
	table.style.removeProperty('display');
	return without === height && height > 0 ? `${(height * parseFloat(value)) / 100}px` : '';
}

/**
 * Measures the widths the header cells' columns take by their content and the rows': those of copies of the header
 * cells put above the rows a while, in the table of the rows laid out as wide as its content, or as its parent for a
 * table as wide as its parent.
 */
function measure(table: HTMLElement, body: HTMLElement, rows: HTMLTableElement,
	fill = table.hasAttribute(FILL)): number[] {
	const cols = colsOf(rows, 'colgroup');
	const saved = cols.map((col) => col.style.width);
	const width = rows.style.width;
	cols.forEach((col) => col.style.removeProperty('width'));
	body.style.width = `${table.parentElement?.clientWidth ?? 0}px`;
	rows.style.width = fill ? '' : 'max-content';
	rows.style.tableLayout = 'auto';
	const copies = rows.createTHead().insertRow();
	for (const header of headersOf(table)) {
		const copy = header.cloneNode(true) as HTMLElement;
		copy.removeAttribute('id');
		copy.querySelectorAll('[id]').forEach((element) => element.removeAttribute('id'));
		copies.appendChild(copy);
	}
	const widths = Array.from(copies.cells).map((cell) => cell.getBoundingClientRect().width);
	copies.parentElement!.remove();
	rows.style.removeProperty('table-layout');
	rows.style.width = width;
	body.style.removeProperty('width');
	cols.forEach((col, index) => (col.style.width = saved[index]));
	return widths;
}

/** The pixel widths of the header cells' columns by their content and the rows', [] without a body of a height. */
export function measureColumns(cells: Element[], fill?: boolean): number[] {
	const table = cells.length > 0 ? tableOf(cells[0]) : null;
	const found = table ? bodyOf(table) : null;
	if (!table || !found) {
		return [];
	}
	const headers = headersOf(table);
	const widths = measure(table, found.body, found.rows, fill ?? table.hasAttribute(FILL));
	return cells.map(
		(cell) => widths[headers.indexOf(cell as HTMLTableCellElement)] ?? cell.getBoundingClientRect().width
	);
}

/**
 * Sizes the columns of the table's colgroup.ant-data-table-colgroup: as wide as their `data-dt-width`, of
 * WIDTH_PATTERN; without, once there are rows, as their content and the rows' in a body of a height; and makes a table
 * with `data-dt-fill` as wide as its parent.
 */
function size(page: Page, table: HTMLElement): void {
	const cols = colsOf(table);
	const widths = cols.map((col) => col.getAttribute(WIDTH));
	const fill = table.hasAttribute(FILL);
	if (widths.some((width) => width !== null)) {
		cols.forEach((col, index) => {
			const width = widths[index];
			col.style.width = width !== null && WIDTH_PATTERN.test(width) ? width : '';
		});
		table.style.tableLayout = 'fixed';
	} else {
		const found = bodyOf(table);
		if (cols.length > 0 && found && !page.fitted.has(table) && rowsOf(table).length > 0) {
			page.fitted.add(table);
			const measured = measure(table, found.body, found.rows);
			const total = measured.reduce((sum, width) => sum + width, 0);
			cols.forEach((col, index) => {
				const width = measured[index] ?? 0;
				col.style.width = fill ? `${total > 0 ? (width / total) * 100 : 0}%` : `${width}px`;
			});
			table.style.tableLayout = 'fixed';
			table.style.width = fill ? '100%' : `${total}px`;
		}
	}
	if (fill) {
		table.style.width = '100%';
	}
}

/**
 * Lays out the table's body of a height: as high as it says, and the columns of the table of its rows as wide as the
 * header cells above them, the filler's less the room of the body's scroll bar; the table of the rows takes the
 * classes the table has, those scripts give it too.
 */
function layout(page: Page, table: HTMLElement): void {
	size(page, table);
	const found = bodyOf(table);
	if (!found) {
		return;
	}
	const { body, rows } = found;
	const classes = `${table.className} ant-data-table-rows`.trim();
	if (rows.className !== classes) {
		rows.className = classes;
	}
	const height = heightOf(table, body.getAttribute(HEIGHT));
	if (height === '') {
		body.style.removeProperty('height');
	} else {
		body.style.height = height;
	}
	const headers = headersOf(table);
	const widths = headers.map((header) => header.getBoundingClientRect().width);
	const last = headers.length - 1;
	if (last >= 0 && headers[last].classList.contains(FILLER)) {
		widths[last] = Math.max(0, widths[last] - (body.offsetWidth - body.clientWidth));
	}
	colsOf(rows, 'colgroup').forEach((col, index) => {
		col.style.width = index < widths.length ? `${widths[index]}px` : '';
	});
	const style = table.ownerDocument.defaultView!.getComputedStyle(table);
	const spacing = style.borderCollapse === 'collapse' ? 0 : parseFloat(style.borderSpacing) || 0;
	rows.style.borderSpacing = style.borderSpacing;
	rows.style.marginLeft = `${-spacing}px`;
	rows.style.width = `${widths.reduce((sum, width) => sum + width, 0) + spacing * (widths.length + 1)}px`;
}

/** The tables of the document with a body of a height, a colgroup to size, or as wide as their parents. */
function laidOut(page: Page): HTMLElement[] {
	return Array.from(page.document.querySelectorAll<HTMLElement>(`table[${TABLE}]`)).filter(
		(table) => table.hasAttribute(FILL) || bodyOf(table) !== null || colsOf(table).length > 0
	);
}

/** Lays the tables out, and watches anew the sizes of those of a body of a height and of their header cells. */
function arrange(page: Page): void {
	const tables = laidOut(page);
	tables.forEach((table) => layout(page, table));
	if (page.resizing) {
		page.resizing.disconnect();
		for (const table of tables.filter((each) => bodyOf(each) !== null)) {
			page.resizing.observe(table);
			headersOf(table).forEach((header) => page.resizing!.observe(header));
		}
	}
}

interface Row {
	key: string;
	number: number | null;
	selected: boolean | null;
	data: Record<string, unknown>;
	hidden: string[];
	disabled: Map<string, string>;
}

interface Answer {
	rows: Row[];
	itemCount: number;
	currentPage: number | null;
	footer: Record<string, unknown> | null | undefined;
	top: boolean;
}

function isObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCount(value: unknown, least: number): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= least;
}

function rowOf(sent: unknown): Row | null {
	if (!isObject(sent)) {
		return null;
	}
	const { key, number, selected, data, hiddenActions, disabledActions } = sent;
	if (typeof key !== 'string' || key === '' || Array.from(key).length > VALUE_MOST || !isObject(data)
		|| (number !== undefined && !isCount(number, 1)) || (selected !== undefined && typeof selected !== 'boolean')
		|| (hiddenActions !== undefined && !(Array.isArray(hiddenActions)
			&& hiddenActions.every((each) => typeof each === 'string')))
		|| (disabledActions !== undefined && !(isObject(disabledActions)
			&& Object.values(disabledActions).every((each) => typeof each === 'string')))) {
		return null;
	}
	return {
		key,
		number: number ?? null,
		selected: selected ?? null,
		data,
		hidden: (hiddenActions as string[] | undefined) ?? [],
		disabled: new Map(Object.entries((disabledActions as Record<string, string> | undefined) ?? {})
			.map(([name, reason]) => [name, cut(reason)]))
	};
}

export function answerOf(sent: unknown, most: number): Answer | null {
	if (!isObject(sent) || !Array.isArray(sent.rows) || sent.rows.length > COUNT_MOST || !isCount(sent.itemCount, 0)
		|| (sent.currentPage !== undefined && !isCount(sent.currentPage, 0))
		|| (sent.footer !== undefined && sent.footer !== null && !isObject(sent.footer))
		|| (sent.top !== undefined && typeof sent.top !== 'boolean')) {
		return null;
	}
	const rows = sent.rows.map(rowOf);
	if (rows.some((row) => row === null)) {
		return null;
	}
	return {
		rows: (rows as Row[]).slice(0, Math.max(0, most)),
		itemCount: sent.itemCount,
		currentPage: (sent.currentPage as number | undefined) ?? null,
		footer: sent.footer as Record<string, unknown> | null | undefined,
		top: sent.top === true
	};
}

function cut(text: string): string {
	return text.length > TEXT_MOST ? Array.from(text).slice(0, TEXT_MOST).join('') : text;
}

function textOf(value: unknown): string {
	if (typeof value === 'string') {
		return cut(value);
	}
	return (typeof value === 'number' && Number.isFinite(value)) || typeof value === 'boolean' ? String(value) : '';
}

function valueAt(data: unknown, path: string): unknown {
	let value = data;
	for (const name of path.split('.')) {
		if (typeof value !== 'object' || value === null || !Object.hasOwn(value, name)) {
			return undefined;
		}
		value = (value as Record<string, unknown>)[name];
	}
	return value;
}

function rowValue(row: Row, path: string): unknown {
	switch (path) {
		case '@number':
			return row.number;
		case '@key':
			return row.key;
		case '@selected':
			return row.selected === true;
		default:
			return valueAt(row.data, path);
	}
}

function numberOr(value: string | null, otherwise: number): number {
	return value !== null && /^-?\d+(\.\d+)?$/.test(value) ? Number(value) : otherwise;
}

function setFilled(element: Element, name: string, text: string): void {
	const on = FILLED[name];
	const tag = element.localName;
	if (on === undefined || (on !== null && !on.includes(tag))) {
		return;
	}
	if (name === 'href') {
		if (linkOf(text, element.ownerDocument) === null) {
			element.removeAttribute(name);
		} else {
			element.setAttribute(name, text);
		}
		return;
	}
	if (name === 'value' && (tag === 'progress' || tag === 'meter')) {
		const value = numberOr(text, NaN);
		const least = tag === 'meter' ? numberOr(element.getAttribute('min'), 0) : 0;
		if (value >= least && value <= numberOr(element.getAttribute('max'), 1)) {
			element.setAttribute(name, text);
		} else {
			element.removeAttribute(name);
		}
		return;
	}
	element.setAttribute(name, text);
}

/** @returns `url` when it is a `mailto:` or `tel:` link, or a link of the page's origin; else null */
function linkOf(url: string, document: Document): string | null {
	try {
		if (LINK_SCHEMES.includes(new URL(url, document.baseURI).protocol)) {
			return url;
		}
	} catch {
		return null;
	}
	return sameOrigin(url, document);
}

function fill(element: Element, of: (path: string) => unknown): void {
	for (const field of element.querySelectorAll(`[${FIELD}]`)) {
		field.textContent = textOf(of(field.getAttribute(FIELD)!));
	}
	for (const each of element.querySelectorAll(`[${CLASS}]`)) {
		const token = textOf(of(each.getAttribute(CLASS)!));
		if (CLASS_TOKEN.test(token)) {
			each.classList.add(token);
		}
	}
	const filling = Object.keys(FILLED).map((name) => `[${FILLS}${name}]`).join(', ');
	for (const each of element.querySelectorAll(filling)) {
		for (const name of Object.keys(FILLED)) {
			const pattern = each.getAttribute(`${FILLS}${name}`);
			if (pattern !== null) {
				setFilled(each, name, cut(pattern.replace(/\{\{\s*([^{}\s]+)\s*\}\}/g, (_, path: string) => textOf(of(path)))));
			}
		}
	}
	for (const box of element.querySelectorAll<HTMLInputElement>(`input[${CHECKED}]`)) {
		box.checked = box.defaultChecked = of(box.getAttribute(CHECKED)!) === true;
	}
}

function restrict(copy: Element, row: Row): void {
	for (const element of Array.from(copy.querySelectorAll(`[${ACTION}]`))) {
		const action = element.getAttribute(ACTION)!;
		const hidden = row.hidden.includes(action);
		const reason = row.disabled.get(action);
		if (!hidden && reason === undefined) {
			continue;
		}
		if (element.getAttribute(UNAVAILABLE) === 'text') {
			element.replaceWith(...Array.from(element.childNodes));
		} else if (hidden) {
			element.remove();
		} else {
			element.setAttribute('aria-disabled', 'true');
			element.classList.add(ACTION_DISABLED);
			if (reason) {
				element.setAttribute('title', reason);
				element.setAttribute('aria-description', reason);
			}
		}
	}
}

function templateOf(table: Element): HTMLTemplateElement | null {
	return Array.from(table.querySelectorAll<HTMLTemplateElement>(TEMPLATE)).find((each) => tableOf(each) === table)
		?? null;
}

function selectedClasses(table: Element): string[] {
	return (table.getAttribute(SELECTED_CLASS) ?? 'selected').split(/\s+/).filter(Boolean);
}

/** The elements of the rows shown, with the one of the row template each is a copy of. */
const origins = new WeakMap<Element, Element>();

function copyOf(template: HTMLTemplateElement, row: Row & { selected: boolean }, index: number, classes: string[]):
	Element | null {
	const source = Array.from(template.content.children).find((each) => each.localName === 'tr');
	if (!source) {
		return null;
	}
	const copy = template.ownerDocument.importNode(source, true);
	const sources = source.querySelectorAll('*');
	copy.querySelectorAll('*').forEach((each, at) => origins.set(each, sources[at]));
	origins.set(copy, source);
	copy.setAttribute('data-key', row.key);
	if (row.number !== null) {
		copy.setAttribute('data-number', String(row.number));
	}
	fill(copy, (path) => rowValue(row, path));
	restrict(copy, row);
	copy.classList.add(index % 2 === 0 ? 'even' : 'odd');
	const box = boxOf(copy);
	if (box) {
		box.checked = box.defaultChecked = row.selected;
	}
	classes.forEach((name) => copy.classList.toggle(name, row.selected));
	return copy;
}

function isSelected(row: Element, classes: string[]): boolean {
	return boxOf(row)?.checked ?? classes.every((name) => row.classList.contains(name));
}

function markPageBox(table: Element): void {
	const boxes = rowsOf(table).map(boxOf).filter((box): box is HTMLInputElement => box !== null);
	const pageBox = Array.from(table.querySelectorAll<HTMLInputElement>(PAGE_BOX)).find((box) => tableOf(box) === table);
	if (pageBox) {
		const checked = boxes.filter((box) => box.checked).length;
		pageBox.defaultChecked = boxes.length > 0 && checked === boxes.length;
		pageBox.toggleAttribute(INDETERMINATE, checked > 0 && checked < boxes.length);
	}
}

function count(template: Element, name: string): number | null {
	const value = template.getAttribute(name);
	return value !== null && /^\d{1,15}$/.test(value) ? Number(value) : null;
}

function windowOf(table: Element, template: Element, more: boolean): { first: number; count: number } {
	const first = count(template, FIRST) ?? 0;
	const size = Math.min(COUNT_MOST, Math.max(1, count(template, COUNT) ?? COUNT_MOST));
	const shown = rowsOf(table).length;
	return more ? { first: first + shown, count: size } : { first, count: Math.min(COUNT_MOST, Math.max(size, shown)) };
}

function errorOf(table: Element): HTMLElement | null {
	return Array.from(table.querySelectorAll<HTMLElement>(ROWS_ERROR)).find((each) => tableOf(each) === table) ?? null;
}

function failed(table: Element): void {
	table.removeAttribute('aria-busy');
	const error = errorOf(table);
	if (error) {
		error.hidden = false;
	}
}

function show(page: Page, table: HTMLElement, template: HTMLTemplateElement, answer: Answer, more: boolean): void {
	table.removeAttribute('aria-busy');
	const body = template.parentElement!;
	const classes = selectedClasses(table);
	const shown = rowsOf(table);
	const selected = new Set(shown.filter((row) => isSelected(row, classes)).map((row) => row.getAttribute('data-key')));
	if (!more) {
		shown.forEach((row) => row.remove());
	}
	const last = Array.from(body.children).find((each) => each.matches(`tr.${MORE}`)) ?? null;
	const before = more ? shown.length : 0;
	answer.rows.forEach((row, index) => {
		const copy = copyOf(template, { ...row, selected: row.selected ?? selected.has(row.key) }, before + index, classes);
		if (copy) {
			body.insertBefore(copy, last);
		}
	});
	markPageBox(table);
	if (last && rowsOf(table).length >= answer.itemCount) {
		unwatch(page, last);
		last.remove();
	}
	const footer = Array.from(table.querySelectorAll('tfoot > tr.ant-data-table-footer'))
		.find((each) => tableOf(each) === table);
	if (footer && answer.footer !== undefined) {
		fill(footer, (path) => valueAt(answer.footer, path));
	}
	const error = errorOf(table);
	if (error) {
		error.hidden = true;
	}
	const items = count(template, ITEM_COUNT);
	const size = count(template, COUNT);
	const current = size ? Math.floor((count(template, FIRST) ?? 0) / size) : null;
	if (more || (items !== null && items !== answer.itemCount)
		|| (current !== null && answer.currentPage !== null && answer.currentPage !== current)) {
		template.setAttribute(ITEM_COUNT, String(answer.itemCount));
		send(page, template, template.getAttribute(RECOUNT));
	}
	if (answer.top && table.getBoundingClientRect().top < 0) {
		table.scrollIntoView({ block: 'start' });
	}
	updated(page);
}

function load(page: Page, table: HTMLElement, more = false): void {
	const template = templateOf(table);
	if (!template || (more && page.fetching.has(table))) {
		return;
	}
	page.fetching.get(table)?.abort();
	const asked = windowOf(table, template, more);
	const url = page.adapter.resourceUrl(template.getAttribute(ROWS_URL) ?? '', asked);
	if (url === null) {
		page.fetching.delete(table);
		failed(table);
		return;
	}
	const controller = new AbortController();
	page.fetching.set(table, controller);
	table.setAttribute('aria-busy', 'true');
	const ours = (): boolean => page.fetching.get(table) === controller;
	fetch(url, {
		signal: controller.signal,
		credentials: 'same-origin',
		cache: 'no-store',
		headers: { ...page.adapter.headers(), Accept: 'application/json' }
	})
		.then((response) => {
			const length = Number(response.headers.get('Content-Length') ?? 0);
			if (!response.ok || !/^application\/json\b/i.test(response.headers.get('Content-Type') ?? '')
				|| length > ANSWER_MOST) {
				throw new Error(`the rows were not answered: ${response.status}`);
			}
			return response.text();
		})
		.then((text) => {
			if (text.length > ANSWER_MOST) {
				throw new Error('the rows answered are too long');
			}
			const answer = answerOf(JSON.parse(text), asked.count);
			if (!answer) {
				throw new Error('the rows answered are of another shape');
			}
			if (ours()) {
				page.fetching.delete(table);
				if (table.isConnected) {
					show(page, table, template, answer, more);
				}
			}
		})
		.catch(() => {
			if (ours()) {
				page.fetching.delete(table);
				failed(table);
			}
		});
}

function lengthOf(value: unknown): number {
	try {
		return JSON.stringify(value)?.length ?? Infinity;
	} catch {
		return Infinity;
	}
}

/** Takes a row the server wrote as a copy of what `copy` is one of, if they are alike: whether it is one. */
function adopt(shown: Element, copy: Element): boolean {
	if (origins.has(shown)) {
		return origins.get(shown) === origins.get(copy);
	}
	const ours = [shown, ...shown.querySelectorAll('*')];
	const theirs = [copy, ...copy.querySelectorAll('*')];
	if (ours.length !== theirs.length || ours.some((each, at) => each.localName !== theirs[at].localName
		|| each.childElementCount !== theirs[at].childElementCount
		|| each.getAttribute(ACTION) !== theirs[at].getAttribute(ACTION))) {
		return false;
	}
	ours.forEach((each, at) => {
		const origin = origins.get(theirs[at]);
		if (origin) {
			origins.set(each, origin);
		}
	});
	return true;
}

/** Removes the siblings from `from` up to `to`, or to the last. */
function removeUpTo(from: ChildNode | null, to: ChildNode | null): void {
	for (let next = from; next && next !== to;) {
		const gone = next;
		next = gone.nextSibling;
		gone.remove();
	}
}

/** Writes `copy` into `shown`, both of one element of the row template, keeping the elements that are in both. */
function rewrite(shown: Element, copy: Element): void {
	for (const name of shown.getAttributeNames()) {
		if (!copy.hasAttribute(name)) {
			shown.removeAttribute(name);
		}
	}
	for (const name of copy.getAttributeNames()) {
		const value = copy.getAttribute(name)!;
		// the template's own style is in both, and a policy refuses one set as an attribute
		if (name !== 'style' && shown.getAttribute(name) !== value) {
			shown.setAttribute(name, value);
		}
	}
	let next = shown.firstChild;
	for (const child of Array.from(copy.childNodes)) {
		const origin = child instanceof Element ? origins.get(child) : undefined;
		const like = origin && Array.from(shown.children).find((each) => origins.get(each) === origin);
		if (like) {
			removeUpTo(next, like);
			rewrite(like, child as Element);
			next = like.nextSibling;
		} else if (child instanceof Text && next instanceof Text) {
			if (next.data !== child.data) {
				next.data = child.data;
			}
			next = next.nextSibling;
		} else {
			shown.insertBefore(child, next);
		}
	}
	removeUpTo(next, null);
	if (shown instanceof HTMLInputElement && copy instanceof HTMLInputElement) {
		shown.checked = copy.checked;
		if (shown.value !== copy.value) {
			shown.value = copy.value;
		}
	} else if (shown instanceof HTMLTextAreaElement && copy instanceof HTMLTextAreaElement) {
		shown.value = copy.value;
	} else if (shown instanceof HTMLOptionElement && copy instanceof HTMLOptionElement) {
		shown.selected = copy.selected;
	}
}

function replaceRow(page: Page, table: HTMLElement, template: HTMLTemplateElement, row: Row): void {
	const rows = rowsOf(table);
	const shown = rows.find((each) => each.getAttribute('data-key') === row.key);
	if (!shown) {
		return;
	}
	const kept = Number(shown.getAttribute('data-number'));
	const copy = copyOf(template, { ...row, number: row.number ?? (kept >= 1 ? kept : null),
		selected: row.selected ?? isSelected(shown, selectedClasses(table)) }, rows.indexOf(shown), selectedClasses(table));
	if (copy) {
		if (adopt(shown, copy)) {
			rewrite(shown, copy);
		} else {
			shown.replaceWith(copy);
		}
		markPageBox(table);
		updated(page);
	}
}

function rowsCalled(page: Page, sent: unknown): void {
	const { id, answer, row } = isObject(sent) ? sent : {};
	const table = typeof id === 'string' ? page.document.getElementById(id) : null;
	const template = table && tableOf(table) === table ? templateOf(table) : null;
	if (!table || !template) {
		return;
	}
	if (row !== undefined) {
		const read = lengthOf(row) > ANSWER_MOST ? null : rowOf(row);
		if (read) {
			replaceRow(page, table, template, read);
		} else {
			failed(table);
		}
		return;
	}
	if (answer === undefined) {
		load(page, table);
		return;
	}
	page.fetching.get(table)?.abort();
	page.fetching.delete(table);
	const read = lengthOf(answer) > ANSWER_MOST ? null : answerOf(answer, windowOf(table, template, false).count);
	if (read) {
		show(page, table, template, read, false);
	} else {
		failed(table);
	}
}

function poll(page: Page, table: HTMLElement, template: Element): void {
	const every = template.getAttribute(POLL);
	if (page.polls.has(table) || every === null || !POLL_PATTERN.test(every)) {
		return;
	}
	page.polls.set(table, setTimeout(() => {
		page.polls.delete(table);
		if (table.isConnected) {
			if (!page.fetching.has(table)) {
				load(page, table);
			}
			poll(page, table, template);
		}
	}, Number(every)));
}

function scan(page: Page): void {
	for (const table of page.document.querySelectorAll<HTMLElement>(`table[${TABLE}]`)) {
		const template = templateOf(table);
		if (!template) {
			continue;
		}
		if (sameOrigin(template.getAttribute(ROWS_URL), page.document) === null) {
			failed(table);
			continue;
		}
		if (table.getAttribute('aria-busy') === 'true' && !page.fetching.has(table)) {
			load(page, table);
		}
		poll(page, table, template);
	}
}

/** After each call: the checkboxes' states, the tables' focus, their last rows watched anew, layout and overlays. */
function updated(page: Page): void {
	mark(page.document);
	for (const table of page.document.querySelectorAll(`table[${TABLE}]`)) {
		const boxes = rowsOf(table).map(boxOf);
		if (boxes.some((box) => box !== null)) {
			markPage(table, boxes);
		}
	}
	refocus(page);
	watch(page, page.document);
	arrange(page);
	place(page.document);
	page.document.querySelectorAll(`table[${TABLE}] ${CHOOSER}`).forEach(updateChooser);
	scan(page);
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
		resizing: null,
		fitted: new WeakSet(),
		listening: new AbortController(),
		fetching: new Map(),
		polls: new Map()
	};
	if (typeof view.IntersectionObserver === 'function') {
		page.observer = new view.IntersectionObserver((entries) => seen(page, entries));
	}
	if (typeof view.ResizeObserver === 'function') {
		page.resizing = new view.ResizeObserver((entries) => {
			for (const table of new Set(entries.map(({ target }) => tableOf(target)))) {
				if (table?.isConnected) {
					layout(page, table);
				}
			}
		});
	}
	const { signal } = page.listening;
	document.addEventListener('click', (event) => clicked(page, event), { signal });
	document.addEventListener('change', (event) => changed(page, event), { signal });
	document.addEventListener('focusin', (event) => focused(page, event), { signal });
	document.addEventListener('keydown', (event) => pressed(page, event), { signal });
	const unsubscribe = [
		adapter.register(TOP, (sent) => top(page, sent)),
		adapter.register(ROWS_CALL, (sent) => rowsCalled(page, sent)),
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
	arrange(page);
	place(document);
	scan(page);
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			page.listening.abort();
			page.observer?.disconnect();
			page.resizing?.disconnect();
			page.fetching.forEach((each) => each.abort());
			page.fetching.clear();
			page.polls.forEach((each) => clearTimeout(each));
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(document, stop);
	return stop;
}
