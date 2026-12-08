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
 * The dialogs whose markup a server writes (contract/dialog.json): a dialog that opens takes the focus, which the dialog
 * on top, the last opened, keeps and gives back as it closes; Escape, its cross and its backdrop close it at once and
 * send `close`, which the server may refuse, or, where it says so, ask the server with `closing`; its header drags it
 * and folds it; it sets its width, titles its cross and names it by its title; a backdrop that is a popover is shown in
 * the top layer; an update keeps all that. It writes no markup and no text: it sets attributes and classes of the
 * server's elements, and the dialog's position and width through the CSSOM.
 */

import type { Adapter, Call, CallPhase, Unsubscribe } from './adapter.js';
import { modifiedIn } from './shared/modified.js';

/** The attribute of the dialog's element: how many times it was opened. */
const HOST = 'data-antilia-dialog';

/** The attributes of the dialog's element that say what the browser does. */
const ESCAPE = 'data-close-on-escape';
const BACKDROP = 'data-close-on-click';
const TRAP = 'data-trap-focus';
const WIDTH = 'data-width';
const CLOSE_LABEL = 'data-close-label';
const ON_REQUEST = 'data-close-on-request';

/** The attribute of an element of the dialog that closes it, as its cross does. */
const CLOSER = 'data-modal-close';

/** The event the dialog's element sends to be closed. */
export const CLOSE = 'close';

/** The event the dialog's element sends, staying open, when it asks the server to close it. */
export const CLOSING = 'closing';

/** The classes of the parts this module reads and sets, Advanced Widgets' own. */
const OVERLAY = 'modal-dialog-overlay';
const DIALOG = 'modal-dialog';
const HEADER = 'modal-dialog-header';
const TITLE = 'modal-dialog-title';
const CROSS = 'modal-dialog-close';
const DRAGGABLE = 'modal-dialog-draggable';
const DRAGGING = 'modal-dialog-dragging';
const FOLDABLE = 'modal-dialog-foldable';
const FOLDED = 'modal-dialog-folded';
const TRAPPING = 'modal-dialog-trap';

/** The widths the dialog takes: a number and a unit of these, nothing else. */
export const LENGTH = /^\d{1,5}(?:\.\d{1,4})?(?:px|%|rem|em|vw|ch)$/;

/** The elements that may take the focus, those disabled or out of the tab order left out after. */
const FOCUSABLE = [
	'a[href]',
	'area[href]',
	'button',
	'input:not([type="hidden"])',
	'select',
	'textarea',
	'iframe',
	'summary',
	'[tabindex]',
	'[contenteditable]:not([contenteditable="false"])'
].join(', ');

/** The elements a user types into or chooses in: the dialog's focus goes to its first. */
const FIELD = 'input, select, textarea, [contenteditable]';

/** The elements of a header a press on which neither drags the dialog nor folds it. */
const INTERACTIVE = 'a[href], button, input, select, textarea, label, summary, [contenteditable]';

/** What this module keeps of an open dialog, across the updates that write it again. */
interface Memory {
	/** The opening it is of: the value of the dialog's element. */
	opened: string;
	/** The element that had the focus when it opened, which gets it back as it closes. */
	opener: HTMLElement | null;
	/** Its id, to find it again when an update replaced it. */
	openerId: string;
	/** The last element of the dialog that had the focus, which gets it back after the focus left. */
	inside: HTMLElement | null;
	/** Where it was moved to, as the CSS of `left` and `top`; empty where it was not. */
	left: string;
	top: string;
	/** Whether it is folded; `null` until it was folded or unfolded. */
	folded: boolean | null;
	/** Whether it is being dragged. */
	dragging: boolean;
	/** The name it gave the dialog, its title's text, when the server named it by nothing; empty when it gave none. */
	name: string;
	/** Whether it was closed in the browser, and the server's answer is not in yet. */
	closing: boolean;
	/** The element of it that had the focus when it was closed, which gets it back when the server refuses that. */
	back: HTMLElement | null;
	/** The `close` events on their way. */
	pending: number;
	/** When it opened, after the dialogs opened before it. */
	order: number;
}

/** What a started document keeps. */
interface Page {
	adapter: Adapter;
	document: Document;
	view: Window & typeof globalThis;
	/** What this module keeps of the open dialogs, by the id of their elements, or by the elements without one. */
	memories: Map<string | HTMLElement, Memory>;
	/** The element a press of the pointer began on, for a click on the backdrop. */
	pressed: EventTarget | null;
	/** The drag on its way: its dialog's element, the pointer and where it is. */
	drag: { host: HTMLElement; pointer: number; x: number; y: number } | null;
	/** The dialogs opened so far. */
	openings: number;
}

/** The watchers of the dialogs' elements. */
const observers = new WeakMap<HTMLElement, MutationObserver>();

/** The stop functions of the started documents. */
const started = new WeakMap<Document, Unsubscribe>();

/** The key of the memory of `host`. */
function keyOf(host: HTMLElement): string | HTMLElement {
	return host.id || host;
}

/** The dialog's element that holds `node`, the nearest. */
function hostOf(node: EventTarget | null): HTMLElement | null {
	return node instanceof Element ? node.closest<HTMLElement>(`[${HOST}]`) : null;
}

/** The backdrop and the dialog of `host`, while it is open. */
function partsOf(host: HTMLElement): { overlay: HTMLElement; dialog: HTMLElement } | null {
	const overlay = host.querySelector<HTMLElement>(`:scope > .${OVERLAY}`);
	const dialog = overlay?.querySelector<HTMLElement>(`:scope > .${DIALOG}`);
	return overlay && dialog ? { overlay, dialog } : null;
}

/** The dialog's element of `dialog`, a `.modal-dialog`. */
function hostOfDialog(dialog: Element | null): HTMLElement | null {
	const host = dialog?.parentElement?.parentElement;
	return host?.hasAttribute(HOST) && partsOf(host)?.dialog === dialog ? host : null;
}

/** The part `selector` of `dialog` that holds `node`: one of its own, not of a dialog inside it. */
function ownPart(dialog: HTMLElement, node: EventTarget | null, selector: string): HTMLElement | null {
	const part = node instanceof Element ? node.closest<HTMLElement>(selector) : null;
	return part && part.closest(`.${DIALOG}`) === dialog ? part : null;
}

/** The header of `dialog`. */
function headerOf(dialog: HTMLElement): HTMLElement | null {
	const headers = Array.from(dialog.querySelectorAll<HTMLElement>(`.${HEADER}`));
	return headers.find((header) => header.closest(`.${DIALOG}`) === dialog) ?? null;
}

/** Whether `host` is open and shown: not closed in the browser while its answer comes. */
function shown(host: HTMLElement): boolean {
	const parts = partsOf(host);
	return !!parts && !parts.overlay.hidden;
}

/** The dialogs started and shown, in the order they opened. */
function opened(page: Page): HTMLElement[] {
	const order = (host: HTMLElement): number => page.memories.get(keyOf(host))?.order ?? 0;
	return Array.from(page.document.querySelectorAll<HTMLElement>(`[${HOST}]`))
		.filter((host) => shown(host) && page.memories.has(keyOf(host)))
		.sort((one, other) => order(one) - order(other));
}

/** The dialog on top: the last opened of those shown, which is over the others. */
function top(page: Page): HTMLElement | null {
	return opened(page).at(-1) ?? null;
}

/** Whether `overlay` is a popover of a browser that shows those in the top layer. */
function popover(overlay: HTMLElement): boolean {
	return overlay.hasAttribute('popover') && typeof overlay.showPopover === 'function';
}

/**
 * Shows in the top layer the backdrops that are popovers while their dialogs are shown, in the order they opened: one
 * an update wrote again comes back under those opened after it. Hides the others.
 */
function raise(page: Page): void {
	let above = false;
	for (const host of opened(page)) {
		const { overlay } = partsOf(host)!;
		if (!popover(overlay)) {
			continue;
		}
		const open = overlay.matches(':popover-open');
		if (open && above) {
			overlay.hidePopover();
		}
		if (!open || above) {
			overlay.showPopover();
			above = true;
		}
	}
	for (const host of page.document.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		const overlay = partsOf(host)?.overlay;
		if (overlay && overlay.hidden && popover(overlay) && overlay.matches(':popover-open')) {
			overlay.hidePopover();
		}
	}
}

/** The elements of `dialog` that take the focus with Tab, in their order. */
function focusables(dialog: HTMLElement): HTMLElement[] {
	return Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
		(element) =>
			element.tabIndex >= 0 &&
			!(element as HTMLElement & { disabled?: boolean }).disabled &&
			!element.closest('[hidden], [inert]') &&
			element.closest(`.${DIALOG}`) === dialog &&
			element.getClientRects().length > 0
	);
}

/** Focuses `dialog` itself, which can take the focus then. */
function focusDialog(dialog: HTMLElement): void {
	if (!dialog.hasAttribute('tabindex')) {
		dialog.setAttribute('tabindex', '-1');
	}
	dialog.focus();
}

/** Focuses the first field of `dialog`, else its first element but its cross, else its first, else the dialog. */
function focusFirst(dialog: HTMLElement): void {
	const elements = focusables(dialog);
	const first =
		elements.find((element) => element.matches(FIELD)) ??
		elements.find((element) => !element.classList.contains(CROSS)) ??
		elements[0];
	if (first) {
		first.focus();
	} else {
		focusDialog(dialog);
	}
}

/** Whether the focus is nowhere, or in `host`. */
function lost(host: HTMLElement): boolean {
	const active = host.ownerDocument.activeElement;
	return !active || active === host.ownerDocument.body || !active.isConnected || host.contains(active);
}

/** Gives the focus back to the element that had it when the dialog of `memory` opened, else to the dialog on top. */
function giveBack(page: Page, memory: Memory): void {
	const opener = memory.opener?.isConnected
		? memory.opener
		: memory.openerId
			? page.document.getElementById(memory.openerId)
			: null;
	if (opener instanceof HTMLElement && opener.getClientRects().length > 0 && !opener.closest('[hidden], [inert]')) {
		opener.focus();
		return;
	}
	const host = top(page);
	const parts = host && partsOf(host);
	if (parts) {
		focusFirst(parts.dialog);
	}
}

/** Sets `name` of `element` to `value`, or takes it away for `null`, when it is not so already. */
function set(element: Element, name: string, value: string | null): void {
	if (value === null) {
		if (element.hasAttribute(name)) {
			element.removeAttribute(name);
		}
	} else if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

/** Sets the property `name` of `element`'s style to `value`, or takes it away for an empty one, through the CSSOM. */
function style(element: HTMLElement, name: string, value: string): void {
	if (element.style.getPropertyValue(name) === value) {
		return;
	}
	if (value) {
		element.style.setProperty(name, value);
	} else {
		element.style.removeProperty(name);
	}
}

/** Gives `element` the class `name` when `on`, and takes it away otherwise, when it is not so already. */
function toggle(element: Element, name: string, on: boolean): void {
	if (element.classList.contains(name) !== on) {
		element.classList.toggle(name, on);
	}
}

/** Marks the dialog on top that keeps the focus, and no other, and shows the backdrops in the top layer. */
function mark(page: Page): void {
	raise(page);
	const above = top(page);
	for (const host of page.document.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		const parts = partsOf(host);
		if (parts) {
			toggle(parts.dialog, TRAPPING, host === above && host.hasAttribute(TRAP));
			observers.get(host)?.takeRecords();
		}
	}
}

/**
 * Writes again on the open dialog `host` what this module set and an update wrote as the server renders it: whether
 * it is shown, where it was moved, its width, whether it is folded or dragged, its cross's title and its name. It
 * changes only what differs, so it may run after any change.
 */
function restore(page: Page, host: HTMLElement): void {
	const memory = page.memories.get(keyOf(host));
	const parts = partsOf(host);
	if (!memory || !parts) {
		return;
	}
	const { overlay, dialog } = parts;
	set(overlay, 'hidden', memory.closing ? '' : null);
	style(dialog, 'left', memory.left);
	style(dialog, 'top', memory.top);
	const width = host.getAttribute(WIDTH) ?? '';
	style(dialog, 'width', LENGTH.test(width) ? width : '');
	toggle(dialog, DRAGGING, memory.dragging);
	toggle(dialog, FOLDED, memory.folded === true);
	if (memory.folded !== null) {
		const header = headerOf(dialog);
		if (header) {
			set(header, 'aria-expanded', String(!memory.folded));
		}
	}
	const label = host.getAttribute(CLOSE_LABEL);
	if (label) {
		for (const cross of dialog.querySelectorAll<HTMLElement>(`.${CROSS}`)) {
			if (cross.closest(`.${DIALOG}`) === dialog && !cross.hasAttribute('title')) {
				cross.setAttribute('title', label);
				if (!cross.hasAttribute('aria-label')) {
					cross.setAttribute('aria-label', label);
				}
			}
		}
	}
	// A dialog the server named by nothing is named by its title: by the title's id, else by its text. The module gives
	// the title no id, which the server's next update would not have, and a morph would then replace the title (#236).
	const name = dialog.getAttribute('aria-label');
	if (!dialog.hasAttribute('aria-labelledby') && (name === null || (memory.name !== '' && name === memory.name))) {
		const title = Array.from(dialog.querySelectorAll<HTMLElement>(`.${TITLE}`)).find(
			(element) => element.closest(`.${DIALOG}`) === dialog
		);
		memory.name = title && !title.id ? (title.textContent ?? '').replace(/\s+/g, ' ').trim() : '';
		set(dialog, 'aria-label', memory.name || null);
		if (title?.id) {
			dialog.setAttribute('aria-labelledby', title.id);
		}
	}
	// What it changed is its own.
	observers.get(host)?.takeRecords();
}

/**
 * Brings what this module keeps of `host` in line with what the page shows: a dialog that opened, or opened anew,
 * starts, with the focus; one open stays as the user left it; one that closed gives the focus back.
 */
function sync(page: Page, host: HTMLElement): void {
	const key = keyOf(host);
	const memory = page.memories.get(key);
	const parts = partsOf(host);
	if (!parts) {
		if (memory) {
			page.memories.delete(key);
			if (lost(host)) {
				giveBack(page, memory);
			}
		}
		mark(page);
		return;
	}
	const opened = host.getAttribute(HOST) ?? '';
	if (memory && memory.opened === opened) {
		restore(page, host);
		mark(page);
		return;
	}
	// Opened, or opened anew: what had the focus outside it gets it back as it closes.
	const active = page.document.activeElement;
	const outside = active instanceof HTMLElement && active !== page.document.body && !host.contains(active);
	const opener = outside ? active : (memory?.opener ?? null);
	page.memories.set(key, {
		opened,
		opener,
		openerId: outside ? active.id : (memory?.openerId ?? ''),
		inside: null,
		left: '',
		top: '',
		folded: null,
		dragging: false,
		name: memory?.name ?? '',
		closing: false,
		back: null,
		pending: memory?.pending ?? 0,
		order: ++page.openings
	});
	restore(page, host);
	mark(page);
	if (host.hasAttribute(TRAP) && host === top(page)) {
		focusFirst(parts.dialog);
	}
}

/**
 * The user asks to close the dialog `host`: it hides at once, gives the focus back, and sends `close`; one that says so
 * stays and sends `closing`, with whether it has changes not saved.
 */
function requestClose(page: Page, host: HTMLElement): void {
	const memory = page.memories.get(keyOf(host));
	const parts = partsOf(host);
	if (!memory || !parts || memory.closing) {
		return;
	}
	if (host.hasAttribute(ON_REQUEST)) {
		if (page.adapter.takes(host, CLOSING)) {
			page.adapter.fire(host, CLOSING, { modified: modifiedIn(parts.dialog) });
		}
		return;
	}
	// Its own event, never one of a dialog around it: a disabled dialog has none.
	if (!page.adapter.takes(host, CLOSE) || !page.adapter.fire(host, CLOSE)) {
		return;
	}
	const active = page.document.activeElement;
	memory.back = active instanceof HTMLElement && parts.dialog.contains(active) ? active : null;
	memory.closing = true;
	memory.pending += 1;
	endDrag(page);
	restore(page, host);
	mark(page);
	giveBack(page, memory);
}

/** The dialog's element of a `close`. */
function closing(call: Call): HTMLElement | null {
	return call.event === CLOSE && call.element instanceof HTMLElement && call.element.hasAttribute(HOST)
		? call.element
		: null;
}

/** A moment of a call: a `close` that is over, when none other is on its way, may have been refused. */
function onCall(page: Page, call: Call, phase: CallPhase): void {
	const host = closing(call);
	if (host && phase === 'done') {
		done(page, host);
	}
}

/**
 * A `close` is over. When none other is on its way and the dialog is still open, of the same opening, whether the
 * answer wrote it again or not, or failed, the server refused it: the dialog shows again, as it was.
 */
function done(page: Page, closed: HTMLElement): void {
	const key = keyOf(closed);
	const memory = page.memories.get(key);
	if (!memory) {
		return;
	}
	memory.pending = Math.max(0, memory.pending - 1);
	// The dialog's element now: an update may have written it again, with its id.
	const host = closed.isConnected ? closed : typeof key === 'string' ? page.document.getElementById(key) : null;
	const parts = host && partsOf(host);
	if (memory.pending > 0 || !memory.closing || !parts || host.getAttribute(HOST) !== memory.opened) {
		return;
	}
	memory.closing = false;
	restore(page, host);
	mark(page);
	if (memory.back?.isConnected && parts.dialog.contains(memory.back)) {
		memory.back.focus();
	} else {
		focusFirst(parts.dialog);
	}
}

/** Moves the dialog of `host` by `x` and `y` pixels, so it stays in the window, its header at least. */
function moveBy(page: Page, host: HTMLElement, x: number, y: number): void {
	const memory = page.memories.get(keyOf(host));
	const parts = partsOf(host);
	if (!memory || !parts) {
		return;
	}
	const { dialog } = parts;
	const box = dialog.getBoundingClientRect();
	const header = headerOf(dialog);
	const kept = header ? header.getBoundingClientRect().bottom - box.top : box.height;
	const view = page.document.documentElement;
	const within = (value: number, most: number): number => Math.min(Math.max(value, 0), Math.max(0, most));
	const left = within(box.left + x, view.clientWidth - box.width);
	const top = within(box.top + y, view.clientHeight - kept);
	// `left` and `top` are of the box the dialog is placed in, without its margins.
	const around = dialog.offsetParent?.getBoundingClientRect() ?? { left: 0, top: 0 };
	const computed = page.view.getComputedStyle(dialog);
	memory.left = `${left - around.left - (parseFloat(computed.marginLeft) || 0)}px`;
	memory.top = `${top - around.top - (parseFloat(computed.marginTop) || 0)}px`;
	restore(page, host);
}

/** Ends the drag on its way. */
function endDrag(page: Page): void {
	if (!page.drag) {
		return;
	}
	const { host } = page.drag;
	page.drag = null;
	const memory = page.memories.get(keyOf(host));
	if (memory) {
		memory.dragging = false;
		restore(page, host);
	}
}

/** Starts watching `host` for the updates that write it again. */
function start(page: Page, host: HTMLElement): void {
	if (!observers.has(host)) {
		const observer = new page.view.MutationObserver(() => sync(page, host));
		observer.observe(host, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
			attributeFilter: [
				'hidden',
				'class',
				'style',
				'title',
				'aria-label',
				'aria-labelledby',
				'aria-expanded',
				'id',
				HOST,
				WIDTH
			]
		});
		observers.set(host, observer);
	}
	sync(page, host);
}

/** Stops watching `host`. */
function stopWatching(host: HTMLElement): void {
	observers.get(host)?.disconnect();
	observers.delete(host);
}

/** Starts the dialogs in `element`, or around it, which an update put into the page. */
function added(page: Page, element: Element): void {
	const around = hostOf(element);
	if (around) {
		start(page, around);
	}
	for (const host of element.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		start(page, host);
	}
}

/** Stops the dialogs in `element`, which an update takes out of the page; their focus goes back once it is gone. */
function removing(page: Page, element: Element): void {
	const hosts = element.hasAttribute(HOST)
		? [element as HTMLElement]
		: Array.from(element.querySelectorAll<HTMLElement>(`[${HOST}]`));
	for (const host of hosts) {
		stopWatching(host);
		// An element written in its place, with its id, starts again with what this module keeps of it.
		page.view.queueMicrotask(() => {
			const key = keyOf(host);
			const memory = page.memories.get(key);
			const again = typeof key === 'string' ? page.document.getElementById(key) : null;
			if (memory && !again?.hasAttribute(HOST)) {
				page.memories.delete(key);
				if (lost(host)) {
					giveBack(page, memory);
				}
				mark(page);
			}
		});
	}
}

/** The keys go to the dialog on top after the elements in it took theirs: a menu's Escape closes its submenu first. */
function onKey(page: Page, event: KeyboardEvent): void {
	if (event.defaultPrevented || event.isComposing) {
		return;
	}
	const host = top(page);
	const parts = host && partsOf(host);
	if (!host || !parts) {
		return;
	}
	const { dialog } = parts;
	const inside = event.target instanceof Node && dialog.contains(event.target);
	if (event.key === 'Escape') {
		if (inside && host.hasAttribute(ESCAPE)) {
			event.preventDefault();
			requestClose(page, host);
		}
		return;
	}
	if (event.key !== 'Tab' || !host.hasAttribute(TRAP) || event.altKey || event.ctrlKey || event.metaKey) {
		return;
	}
	const elements = focusables(dialog);
	if (elements.length === 0) {
		event.preventDefault();
		focusDialog(dialog);
		return;
	}
	const first = elements[0];
	const last = elements[elements.length - 1];
	const target = event.target;
	if (event.shiftKey ? !inside || target === first || target === dialog : !inside || target === last) {
		event.preventDefault();
		(event.shiftKey ? last : first).focus();
	}
}

/** The focus that leaves the dialog on top that keeps it comes back to it. */
function onFocusIn(page: Page, event: FocusEvent): void {
	const host = top(page);
	const parts = host && partsOf(host);
	if (!host || !parts) {
		return;
	}
	const memory = page.memories.get(keyOf(host));
	const target = event.target;
	if (target instanceof HTMLElement && parts.dialog.contains(target)) {
		if (memory) {
			memory.inside = target;
		}
		return;
	}
	if (!host.hasAttribute(TRAP) || !(target instanceof Node) || target === page.document.body) {
		return;
	}
	if (memory?.inside?.isConnected && parts.dialog.contains(memory.inside) && memory.inside.getClientRects().length > 0) {
		memory.inside.focus();
	} else {
		focusFirst(parts.dialog);
	}
}

/** The backdrop of the dialog on top closes it when it says so; a dialog's cross, or its closer, closes it. */
function onClick(page: Page, event: MouseEvent): void {
	const target = event.target;
	// The backdrop, pressed and released on it.
	if (target instanceof HTMLElement && target.classList.contains(OVERLAY)) {
		const host = target.parentElement;
		if (host && host === top(page) && host.hasAttribute(BACKDROP) && page.pressed === target) {
			requestClose(page, host);
		}
		return;
	}
	const closer = target instanceof Element ? target.closest<HTMLElement>(`.${CROSS}, [${CLOSER}]`) : null;
	const host = closer && hostOfDialog(closer.closest(`.${DIALOG}`));
	if (!closer || !host) {
		return;
	}
	event.preventDefault();
	requestClose(page, host);
}

/** Dragging the header of a dialog moves it. */
function onPointerDown(page: Page, event: PointerEvent): void {
	if (event.button !== 0 || page.drag) {
		return;
	}
	const dialog = event.target instanceof Element ? event.target.closest<HTMLElement>(`.${DIALOG}`) : null;
	const host = hostOfDialog(dialog);
	const header = dialog && ownPart(dialog, event.target, `.${HEADER}`);
	if (!dialog || !host || !header || !dialog.classList.contains(DRAGGABLE)) {
		return;
	}
	if (event.target instanceof Element && event.target.closest(INTERACTIVE)) {
		return;
	}
	const memory = page.memories.get(keyOf(host));
	if (!memory || memory.closing) {
		return;
	}
	header.setPointerCapture?.(event.pointerId);
	page.drag = { host, pointer: event.pointerId, x: event.clientX, y: event.clientY };
	memory.dragging = true;
	restore(page, host);
}

/** The pointer that drags a dialog moves it by as much. */
function onPointerMove(page: Page, event: PointerEvent): void {
	const drag = page.drag;
	if (!drag || event.pointerId !== drag.pointer) {
		return;
	}
	const x = event.clientX - drag.x;
	const y = event.clientY - drag.y;
	drag.x = event.clientX;
	drag.y = event.clientY;
	if (x !== 0 || y !== 0) {
		moveBy(page, drag.host, x, y);
	}
}

/** A double click on the header of a dialog folds it to its header, and another unfolds it. */
function onDoubleClick(page: Page, event: MouseEvent): void {
	const dialog = event.target instanceof Element ? event.target.closest<HTMLElement>(`.${DIALOG}`) : null;
	const host = hostOfDialog(dialog);
	if (!dialog || !host || !dialog.classList.contains(FOLDABLE) || !ownPart(dialog, event.target, `.${HEADER}`)) {
		return;
	}
	if (event.target instanceof Element && event.target.closest(INTERACTIVE)) {
		return;
	}
	const memory = page.memories.get(keyOf(host));
	if (!memory || memory.closing) {
		return;
	}
	memory.folded = !(memory.folded ?? false);
	restore(page, host);
	// The focus in what folding hides goes to the dialog.
	const active = page.document.activeElement;
	const hidden = active instanceof HTMLElement && dialog.contains(active) && active.getClientRects().length === 0;
	if (memory.folded && hidden) {
		focusDialog(dialog);
	}
}

/**
 * Starts the dialogs of the document, those in it and those its updates bring, talking to the server through the
 * adapter; a document started already is not started again.
 *
 * @returns stops them
 */
export function startDialogs(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const view = (document.defaultView ?? window) as Window & typeof globalThis;
	const page: Page = { adapter, document, view, memories: new Map(), pressed: null, drag: null, openings: 0 };
	const listening = new AbortController();
	const options = { signal: listening.signal };
	view.addEventListener('keydown', (event) => onKey(page, event), options);
	document.addEventListener('focusin', (event) => onFocusIn(page, event), options);
	document.addEventListener('pointerdown', (event) => {
		page.pressed = event.target;
	}, { capture: true, signal: listening.signal });
	document.addEventListener('click', (event) => onClick(page, event), options);
	document.addEventListener('pointerdown', (event) => onPointerDown(page, event), options);
	document.addEventListener('pointermove', (event) => onPointerMove(page, event), options);
	for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
		document.addEventListener(type, (event) => {
			if (page.drag && event.pointerId === page.drag.pointer) {
				endDrag(page);
			}
		}, options);
	}
	document.addEventListener('dblclick', (event) => onDoubleClick(page, event), options);
	const unsubscribe = [
		adapter.onCall((call, phase) => onCall(page, call, phase)),
		adapter.onNodeAdded((element) => added(page, element)),
		adapter.onNodeRemoving((element) => removing(page, element))
	];
	for (const host of document.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		start(page, host);
	}
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			listening.abort();
			unsubscribe.forEach((each) => each());
			for (const host of document.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
				stopWatching(host);
			}
			page.drag = null;
			page.memories.clear();
		}
	};
	started.set(document, stop);
	return stop;
}
