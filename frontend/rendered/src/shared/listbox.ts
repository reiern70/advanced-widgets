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
 * What the modules of the widgets that open a list share: the drop-down's, the auto-complete's and the date picker's.
 * It is no module of its own: the build puts what a module imports of it into that module's bundle.
 *
 * It writes no markup: it sets attributes, classes and the CSSOM, text with textContent, and copies the parts of a
 * template the server wrote.
 */

import type { Adapter, Call, Unsubscribe } from '../adapter.js';

/** The attribute of the wrapper that holds the classes the look gives the active option. */
const ACTIVE_CLASS = 'data-active-class';

/** The pixels kept between the list and the window's edges. */
const MARGIN = 8;

/** The pixels between the field and its list. */
const GAP = 4;

/** The class of a chip. */
export const CHIP = 'antilia-chip';

/** The class of the text of a chip. */
export const CHIP_TEXT = 'antilia-chip-text';

/** The class of a chip's x. */
export const CHIP_REMOVE = 'antilia-chip-remove';

/** The class of the chip of the chosen ones the field shows no chip of. */
export const CHIP_MORE = 'antilia-chip-more';

/** The options PageUp and PageDown move by. */
export const PAGE = 10;

/** Sets `name` to `value`, or removes it for null, unless it is so already. */
export function set(element: Element, name: string, value: string | null): void {
	if (value === null) {
		if (element.hasAttribute(name)) {
			element.removeAttribute(name);
		}
	} else if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

/** Sets or removes the CSSOM property `name` of `element`, unless it is so already. */
export function style(element: HTMLElement, name: string, value: string | null): void {
	if (value === null) {
		if (element.style.getPropertyValue(name) !== '') {
			element.style.removeProperty(name);
		}
	} else if (element.style.getPropertyValue(name) !== value) {
		element.style.setProperty(name, value);
	}
	if (element.style.length === 0 && element.hasAttribute('style')) {
		element.removeAttribute('style');
	}
}

function toggleClasses(element: Element, classes: string[], on: boolean): void {
	for (const name of classes) {
		if (element.classList.contains(name) !== on) {
			element.classList.toggle(name, on);
		}
	}
}

/** Text folded for a search: no case, no accents. */
export function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/** `text` with `{0}` in it standing for `value`. */
export function fill(text: string, value: string): string {
	return text.replace('{0}', () => value);
}

/** A copy of the part at `at` of `template`. */
export function copied(template: HTMLTemplateElement | null, at: number): HTMLElement | null {
	const part = template?.content.children[at];
	return part instanceof HTMLElement ? (template!.ownerDocument.importNode(part, true) as HTMLElement) : null;
}

/** Writes `label` into the copy of a chip, and the label of its x, `remove` with `{0}` standing for it. */
export function chipped(chip: HTMLElement, label: string, remove: string): void {
	const text = chip.querySelector(`.${CHIP_TEXT}`);
	if (text) {
		text.textContent = label;
	}
	const x = chip.querySelector(`.${CHIP_REMOVE}`);
	if (x) {
		x.setAttribute('aria-label', fill(remove, label));
		x.setAttribute('title', fill(remove, label));
	}
}

/**
 * Gives `elements` the name of `labels`, the labels of the field in `host`: by their ids when they all have one and
 * none holds the field, else by their own text, without the field's.
 */
export function named(labels: HTMLLabelElement[], host: HTMLElement, elements: Element[]): void {
	if (labels.length === 0) {
		return;
	}
	if (labels.every((label) => label.id !== '' && !label.contains(host))) {
		const ids = labels.map((label) => label.id).join(' ');
		for (const element of elements) {
			set(element, 'aria-labelledby', ids);
			set(element, 'aria-label', null);
		}
		return;
	}
	const text = labels
		.map((label) => ownText(label, host))
		.filter((text) => text !== '')
		.join(' ');
	for (const element of elements) {
		if (!element.hasAttribute('aria-labelledby') && text !== '') {
			set(element, 'aria-label', text);
		}
	}
}

/** The text of `label` outside `host`, its spaces folded. */
function ownText(label: HTMLLabelElement, host: HTMLElement): string {
	const walker = label.ownerDocument.createTreeWalker(label, NodeFilter.SHOW_TEXT);
	const texts: string[] = [];
	for (let node = walker.nextNode(); node; node = walker.nextNode()) {
		if (!host.contains(node)) {
			texts.push(node.textContent ?? '');
		}
	}
	return texts.join('').replace(/\s+/g, ' ').trim();
}

/** The window of the element's document. */
export function viewOf(element: Element): Window & typeof globalThis {
	return (element.ownerDocument.defaultView ?? globalThis.window) as Window & typeof globalThis;
}

/** Places the open `menu` under `field`, or above it where there is more room, inside the window; `list` scrolls. */
export function place(field: Element, menu: HTMLElement, list: HTMLElement): void {
	const view = viewOf(field);
	const button = field.getBoundingClientRect();
	style(menu, 'min-width', `${button.width}px`);
	style(list, 'max-height', null);
	let box = menu.getBoundingClientRect();
	const below = view.innerHeight - button.bottom - GAP - MARGIN;
	const above = button.top - GAP - MARGIN;
	const up = box.height > below && above > below;
	const room = up ? above : below;
	if (box.height > room && list.clientHeight > 0) {
		style(list, 'max-height', `${Math.max(list.clientHeight - (box.height - room), 0)}px`);
		box = menu.getBoundingClientRect();
	}
	const top = up ? button.top - GAP - box.height : button.bottom + GAP;
	const left = Math.max(MARGIN, Math.min(button.left, view.innerWidth - MARGIN - box.width));
	style(menu, 'left', `${left}px`);
	style(menu, 'top', `${top}px`);
}

/**
 * Shows `menu` in the top layer and places it at `field`, or hides it and takes away its place: `menu` is the list's
 * box, hidden and a popover as the server writes it, and `list` the part of it that scrolls.
 */
export function shown(field: Element, menu: HTMLElement, list: HTMLElement, open: boolean): void {
	if (open) {
		if (menu.hidden) {
			menu.hidden = false;
		}
		if (menu.hasAttribute('popover') && !menu.matches(':popover-open')) {
			menu.showPopover();
		}
		place(field, menu, list);
		return;
	}
	if (menu.hasAttribute('popover') && menu.matches(':popover-open')) {
		menu.hidePopover();
	}
	if (!menu.hidden) {
		menu.hidden = true;
	}
	for (const name of ['min-width', 'left', 'top']) {
		style(menu, name, null);
	}
	style(list, 'max-height', null);
}

/** Gives the active option of `items`, if any, the classes the look of the widget in `host` gives it. */
export function marked(host: HTMLElement, items: HTMLElement[], active: HTMLElement | null): void {
	const classes = (host.getAttribute(ACTIVE_CLASS) ?? '').split(/\s+/).filter((name) => name !== '');
	for (const each of items) {
		toggleClasses(each, classes, each === active);
	}
}

/**
 * Where the active one of `count` options goes from `at`, -1 for none, by `by` options, or to the first or the last:
 * -1 when there are none.
 */
export function stepped(count: number, at: number, by: number | 'first' | 'last'): number {
	if (count === 0) {
		return -1;
	}
	if (by === 'first') {
		return 0;
	}
	if (by === 'last') {
		return count - 1;
	}
	if (at < 0) {
		return by > 0 ? 0 : count - 1;
	}
	return Math.max(0, Math.min(count - 1, at + by));
}

/** Whether the key types a character, with no key that makes it a shortcut. */
export function printable(event: KeyboardEvent): boolean {
	return event.key.length === 1 && event.key !== ' ' && !event.ctrlKey && !event.metaKey && !event.altKey;
}

/** Sends the input and change events of `field`, as the browser does when the user changes it. */
export function changed(field: Element): void {
	field.dispatchEvent(new Event('input', { bubbles: true }));
	field.dispatchEvent(new Event('change', { bubbles: true }));
}

/** What a module keeps of the changes of a widget: the values the server last took, and those on their way. */
export interface Changes {
	/** The values the server last took. */
	accepted: string[];
	/** The calls of its changes on their way. */
	pending: number;
	/** Whether one of them was refused. */
	refused: boolean;
}

/** What a module tells of its widgets, so that this file starts and follows them. */
export interface Kind {
	/** The attribute of a widget's wrapper. */
	host: string;
	/** The attributes an update may change that the module sets or reads. */
	watched: string[];
	/** Shows the widget as the module keeps it. */
	restore(host: HTMLElement): void;
	/** An update changed the widget where `records` say, before it is shown again. */
	updated(host: HTMLElement, records: MutationRecord[]): void;
	/** The key the module keeps the widget by: its id, or itself without one. */
	keyOf(host: HTMLElement): string | HTMLElement;
	/** Whether the module keeps the widget of `key` open. */
	isOpen(key: string | HTMLElement): boolean;
	/** The module forgets the widget of `key`. */
	forget(key: string | HTMLElement): void;
	/** The widget whose list is open, if any: one at a time. */
	current(): HTMLElement | null;
	/** Makes `host` the widget whose list is open, or none. */
	setCurrent(host: HTMLElement | null): void;
	/** Closes the list of the widget, giving the focus back to its field if `focus`. */
	close(host: HTMLElement, focus: boolean): void;
	/** Places the open list of the widget again. */
	place(host: HTMLElement): void;
	/** What the module keeps of the changes of the widget. */
	changes(host: HTMLElement): Changes;
	/** The values a change of the widget sends, or null when it is none of this module. */
	values(host: HTMLElement): string[] | null;
	/** The server refused a change: the widget shows `accepted`, what it took. */
	refused(host: HTMLElement, accepted: string[]): void;
}

/** The watchers of the widgets' elements. */
const observers = new WeakMap<HTMLElement, MutationObserver>();

/** Drops what the watcher of `host` saw of the changes just made to it, as the module made them itself. */
export function settled(host: HTMLElement): void {
	observers.get(host)?.takeRecords();
}

/**
 * Starts the widgets of `kind` in the page and those an update puts into it, and follows them: an update restores what
 * it took away; a press outside the open list closes it, and scrolling or a resize places it again; a change the server
 * refuses leaves the widget as the server last took it.
 *
 * @returns stops following them
 */
export function follow(kind: Kind, adapter: Adapter, page: Document): Unsubscribe {
	const sent = new WeakMap<Call, string[]>();
	const taken = new WeakSet<Call>();
	const started = new Set<HTMLElement>();
	const view = page.defaultView ?? window;

	const hostOf = (element: Element | null): HTMLElement | null =>
		element?.closest<HTMLElement>(`[${kind.host}]`) ?? null;

	const start = (host: HTMLElement): void => {
		if (!observers.has(host)) {
			const observer = new MutationObserver((records) => {
				kind.updated(host, records);
				kind.restore(host);
			});
			observer.observe(host, {
				subtree: true,
				childList: true,
				characterData: true,
				attributes: true,
				attributeFilter: kind.watched
			});
			observers.set(host, observer);
			started.add(host);
		}
		kind.changes(host);
		kind.restore(host);
	};

	const stopWatching = (host: HTMLElement): void => {
		observers.get(host)?.disconnect();
		observers.delete(host);
		started.delete(host);
	};

	// A press outside the open list's widget closes it.
	const pressed = (event: Event): void => {
		const current = kind.current();
		if (current && !(event.target instanceof Node && current.contains(event.target))) {
			kind.close(current, false);
		}
	};
	page.addEventListener('pointerdown', pressed, true);

	const moved = (): void => {
		const current = kind.current();
		if (current && kind.isOpen(kind.keyOf(current))) {
			kind.place(current);
		}
	};
	for (const type of ['scroll', 'resize']) {
		view.addEventListener(type, moved, { capture: true, passive: true });
	}

	/** The widget of the page whose change the call sends, if any. */
	const changing = (call: Call): HTMLElement | null => {
		if (call.event !== 'change' || call.element.ownerDocument !== page) {
			return null;
		}
		return call.element.hasAttribute(kind.host) ? (call.element as HTMLElement) : hostOf(call.element);
	};

	// Without the server's client, the widgets still open and choose, and a form sends their fields.
	const stopCalls = adapter.onCall((call, phase) => {
		const host = changing(call);
		if (!host) {
			return;
		}
		if (phase === 'start') {
			// A change is sent: what it sends is kept, to be what the server took.
			const values = kind.values(host);
			if (values) {
				sent.set(call, values);
				kind.changes(host).pending += 1;
			}
			return;
		}
		const kept = sent.get(call);
		if (!kept) {
			return;
		}
		if (phase === 'success') {
			taken.add(call);
			return;
		}
		// A change is over: when none other is on its way and one was refused, the widget shows what the server took.
		const changes = kind.changes(host);
		changes.pending = Math.max(0, changes.pending - 1);
		if (taken.has(call)) {
			changes.accepted = kept;
		} else {
			changes.refused = true;
		}
		if (changes.pending > 0 || !changes.refused) {
			return;
		}
		changes.refused = false;
		kind.refused(host, changes.accepted);
	});

	// Starts the widgets an update put into the page.
	const stopAdded = adapter.onNodeAdded((element) => {
		if (element.ownerDocument !== page) {
			return;
		}
		const around = hostOf(element);
		if (around) {
			start(around);
		}
		for (const host of element.querySelectorAll<HTMLElement>(`[${kind.host}]`)) {
			start(host);
		}
	});

	// Stops the widgets an update takes out of the page; one written again with its id keeps what the module kept.
	const stopRemoving = adapter.onNodeRemoving((element) => {
		if (element.ownerDocument !== page) {
			return;
		}
		const hosts = element.hasAttribute(kind.host)
			? [element as HTMLElement]
			: Array.from(element.querySelectorAll<HTMLElement>(`[${kind.host}]`));
		for (const host of hosts) {
			stopWatching(host);
			if (kind.current() === host) {
				kind.setCurrent(null);
			}
			queueMicrotask(() => {
				const key = kind.keyOf(host);
				const again = typeof key === 'string' ? page.getElementById(key) : null;
				if (again?.hasAttribute(kind.host)) {
					if (kind.isOpen(key)) {
						kind.setCurrent(again);
					}
				} else {
					kind.forget(key);
				}
			});
		}
	});

	for (const host of page.querySelectorAll<HTMLElement>(`[${kind.host}]`)) {
		start(host);
	}

	return () => {
		page.removeEventListener('pointerdown', pressed, true);
		for (const type of ['scroll', 'resize']) {
			view.removeEventListener(type, moved, { capture: true });
		}
		stopCalls();
		stopAdded();
		stopRemoving();
		for (const host of Array.from(started)) {
			stopWatching(host);
		}
	};
}
