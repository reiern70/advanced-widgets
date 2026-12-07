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
 * The tabs whose markup a server writes (contract/tabs.json): a click on a tab, or on its entry in the menu of all
 * tabs, shows its panel at once and sends `select`, which the server may refuse; the keys move between the tabs; the
 * menu's button shows while the tabs overflow their list. It writes no markup and no text: it sets attributes and
 * classes of the server's elements, and the menu's position through the CSSOM. Tabs without the event keep their links.
 */

import type { Adapter, Call, Unsubscribe } from './adapter.js';

/** The attribute of the tabs' element. */
const HOST = 'data-antilia-tabs';

/** The tabs' event. */
export const SELECT = 'select';

/** The classes of the parts this module reads, Advanced Widgets' own. */
const LIST = 'antilia-tabs-list';
const TAB = 'antilia-tab';
const BUTTON = 'antilia-tab-button';
const PANELS = 'antilia-tabs-panels';
const PANEL = 'antilia-tabs-panel';
const OVERFLOW = 'antilia-tabs-overflow';
const OVERFLOW_BUTTON = 'antilia-tabs-overflow-button';
const SUBMENU = 'antilia-menu-submenu';
const ENTRY = 'antilia-menu-submenu-link';

/** The attribute of the menu whose value is the classes of its current entry, in the tabs' look. */
const CURRENT_CLASSES = 'data-current-classes';

/** The attribute of a lazy tab's panel that waits for its content. */
const LOAD = 'data-load';

/** The custom properties that place the menu, as its style sheet reads them. */
const MENU_X = '--antilia-menu-x';
const MENU_Y = '--antilia-menu-y';
const MENU_MAX_HEIGHT = '--antilia-menu-max-height';

/** The pixels the menu keeps from the edges of the window. */
export const MARGIN = 4;

/** What this module keeps of tabs while their selects are on their way. */
interface Choosing {
	/** The selects sent and not done yet. */
	pending: number;
	/** The tab to choose again when the selects end refused: the server's last. */
	back: string;
	/** Whether a select was refused since the selects began. */
	refused: boolean;
}

/** What a started document keeps. */
interface Page {
	adapter: Adapter;
	view: Window & typeof globalThis;
	/** The menu open, and its tabs; one at a time. */
	open: { root: HTMLElement; menu: HTMLElement } | null;
	/** The tabs whose overflow is looked at again at the next frame. */
	looked: Set<HTMLElement>;
	looking: boolean;
	/** Measures the tabs whose list, menu or tabs changed size. */
	sizes: ResizeObserver | null;
}

/** The tabs whose selects are on their way, by their elements. */
const choosing = new WeakMap<Element, Choosing>();

/** The selects the server took. */
const taken = new WeakSet<Call>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The tabs that `node` is in. */
function rootOf(node: EventTarget | null): HTMLElement | null {
	return node instanceof Element ? node.closest<HTMLElement>(`[${HOST}]`) : null;
}

/** The list of tabs of `root`. */
function listOf(root: HTMLElement): HTMLElement | null {
	return root.querySelector<HTMLElement>(`:scope > .${LIST}`);
}

/** The links of the tabs of `root`, in their order. */
function linksOf(root: HTMLElement): HTMLAnchorElement[] {
	return Array.from(root.querySelectorAll<HTMLAnchorElement>(`:scope > .${LIST} > .${TAB} > a.${BUTTON}`));
}

/** The key of the tab whose link is `link`. */
function keyOf(link: Element): string {
	return link.parentElement?.getAttribute('data-tab') ?? '';
}

/** The link of tab `key` of `root`. */
function linkOf(root: HTMLElement, key: string): HTMLAnchorElement | undefined {
	return linksOf(root).find((link) => keyOf(link) === key);
}

/** The key of the tab `root` shows. */
function shownOf(root: HTMLElement): string {
	const link = linksOf(root).find((each) => each.getAttribute('aria-selected') === 'true');
	return link ? keyOf(link) : '';
}

/** The panels of `root`. */
function panelsOf(root: HTMLElement): HTMLElement[] {
	return Array.from(root.querySelectorAll<HTMLElement>(`:scope > .${PANELS} > .${PANEL}`));
}

/** The panel of the tab whose link is `link`. */
function panelOf(link: HTMLElement): HTMLElement | null {
	return link.ownerDocument.getElementById(link.getAttribute('aria-controls') ?? '');
}

/** The menu of all tabs of `root`, its button and its entries. */
function menuOf(root: HTMLElement): { container: HTMLElement; button: HTMLButtonElement; menu: HTMLElement } | null {
	const container = root.querySelector<HTMLElement>(`:scope > .${LIST} > .${OVERFLOW}`);
	const button = container?.querySelector<HTMLButtonElement>(`.${OVERFLOW_BUTTON}`);
	const menu = container?.querySelector<HTMLElement>(`.${SUBMENU}`);
	return container && button && menu ? { container, button, menu } : null;
}

/** The entries of `menu`. */
function entriesOf(menu: HTMLElement): HTMLAnchorElement[] {
	return Array.from(menu.querySelectorAll<HTMLAnchorElement>(`a.${ENTRY}`));
}

/** Whether `root` lays its tabs down the side. */
function vertical(root: HTMLElement): boolean {
	return listOf(root)?.getAttribute('aria-orientation') === 'vertical';
}

/** Shows tab `key` of `root`: its link chosen and focusable, its panel shown, the others hidden, its entry current. */
function show(root: HTMLElement, key: string): void {
	for (const link of linksOf(root)) {
		const chosen = keyOf(link) === key;
		link.setAttribute('aria-selected', String(chosen));
		link.tabIndex = chosen ? 0 : -1;
		link.parentElement?.toggleAttribute('data-selected', chosen);
		const panel = panelOf(link);
		if (panel) {
			panel.hidden = !chosen;
		}
	}
	const parts = menuOf(root);
	if (parts) {
		const current = (parts.container.getAttribute(CURRENT_CLASSES) ?? '').split(/\s+/).filter(Boolean);
		for (const entry of entriesOf(parts.menu)) {
			const chosen = entry.getAttribute('data-tab') === key;
			for (const name of current) {
				entry.classList.toggle(name, chosen);
			}
			if (chosen) {
				entry.setAttribute('aria-current', 'true');
			} else {
				entry.removeAttribute('aria-current');
			}
		}
	}
}

/** Scrolls the list of `root` so that `link`'s tab shows, clear of the menu's button at its end. */
function reveal(page: Page, root: HTMLElement, link: HTMLElement): void {
	const list = listOf(root);
	const tab = link.parentElement;
	if (!list || !tab) {
		return;
	}
	const container = menuOf(root)?.container;
	const end = container && !container.hidden ? container.getBoundingClientRect() : null;
	const box = list.getBoundingClientRect();
	const at = tab.getBoundingClientRect();
	if (vertical(root)) {
		const bottom = end ? end.top : box.bottom;
		if (at.top < box.top) {
			list.scrollTop -= box.top - at.top;
		} else if (at.bottom > bottom) {
			list.scrollTop += at.bottom - bottom;
		}
	} else if (page.view.getComputedStyle(list).direction === 'rtl') {
		const left = end ? end.right : box.left;
		if (at.right > box.right) {
			list.scrollLeft += at.right - box.right;
		} else if (at.left < left) {
			list.scrollLeft -= left - at.left;
		}
	} else {
		const right = end ? end.left : box.right;
		if (at.left < box.left) {
			list.scrollLeft -= box.left - at.left;
		} else if (at.right > right) {
			list.scrollLeft += at.right - right;
		}
	}
}

/**
 * Chooses tab `key` of `root`: shows it at once and sends the select, which the server may refuse. The focus goes to
 * its link when `focus`.
 */
function choose(page: Page, root: HTMLElement, key: string, focus: boolean): void {
	const link = linkOf(root, key);
	if (!link) {
		return;
	}
	const from = shownOf(root);
	if (focus) {
		link.focus({ preventScroll: true });
	}
	reveal(page, root, link);
	if (key === from) {
		return;
	}
	show(root, key);
	const panel = panelOf(link);
	if (panel?.hasAttribute(LOAD)) {
		panel.setAttribute('aria-busy', 'true');
	}
	const state = choosing.get(root) ?? { pending: 0, back: from, refused: false };
	if (state.pending === 0) {
		state.back = from;
		state.refused = false;
	}
	state.pending += 1;
	choosing.set(root, state);
	if (!page.adapter.fire(root, SELECT, { tab: key, from })) {
		state.pending -= 1;
		state.refused = true;
		settle(page, root, state);
	}
}

/** Once no select of `root` is on its way, chooses the server's last tab again when one was refused. */
function settle(page: Page, root: HTMLElement, state: Choosing): void {
	if (state.pending > 0 || !state.refused) {
		return;
	}
	state.refused = false;
	const active = root.ownerDocument.activeElement;
	const refused = linksOf(root).find((link) => link === active);
	const menu = menuOf(root);
	const inMenu = menu !== null && menu.container.contains(active);
	show(root, state.back);
	for (const panel of panelsOf(root)) {
		panel.removeAttribute('aria-busy');
	}
	const back = linkOf(root, state.back);
	if (back) {
		if (refused || inMenu) {
			back.focus({ preventScroll: true });
		}
		reveal(page, root, back);
	}
}

/** The tabs of a select: its element, when it is tabs. */
function selecting(call: Call): HTMLElement | null {
	return call.event === SELECT && call.element instanceof HTMLElement && call.element.hasAttribute(HOST)
		? call.element
		: null;
}

/** A moment of a call: notes the selects the server took, and what tab it took; a select done may choose back. */
function onCall(page: Page, call: Call, phase: string): void {
	const root = selecting(call);
	const state = root ? choosing.get(root) : undefined;
	if (!root || !state) {
		return;
	}
	if (phase === 'success') {
		taken.add(call);
		const tab = call.fields.tab;
		state.back = tab === undefined || tab === null ? '' : String(tab);
	} else if (phase === 'done') {
		// A select is over: when no other is on its way and one was refused, the server's last tab is chosen again.
		state.pending = Math.max(0, state.pending - 1);
		if (!taken.has(call)) {
			state.refused = true;
		}
		settle(page, root, state);
	}
}

/**
 * Opens the menu of `root`, below its button or above it, where it fits, and focuses its entry `at`; opened by the
 * pointer, the focus stays on the button.
 */
function openMenu(page: Page, root: HTMLElement, at: 'current' | 'first' | 'last' | 'none'): void {
	const parts = menuOf(root);
	if (!parts) {
		return;
	}
	if (page.open && page.open.menu !== parts.menu) {
		closeMenu(page, false);
	}
	const { button, menu } = parts;
	menu.hidden = false;
	button.setAttribute('aria-expanded', 'true');
	page.open = { root, menu };
	place(page, button, menu);
	const entries = entriesOf(menu);
	const current = entries.find((entry) => entry.getAttribute('aria-current') === 'true');
	const targets = { none: undefined, first: entries[0], last: entries.at(-1), current: current ?? entries[0] };
	targets[at]?.focus();
}

/** Places `menu` under `button`, or above it when it fits better there, within the window. */
function place(page: Page, button: HTMLElement, menu: HTMLElement): void {
	const around = button.getBoundingClientRect();
	menu.style.setProperty(MENU_MAX_HEIGHT, 'none');
	const width = menu.offsetWidth;
	const height = menu.offsetHeight;
	const below = page.view.innerHeight - around.bottom - MARGIN;
	const above = around.top - MARGIN;
	// Under the button's start, or, where it does not fit, its end under the button's end.
	const x = Math.max(MARGIN, around.left + width > page.view.innerWidth - MARGIN ? around.right - width : around.left);
	let y = around.bottom;
	let room = below;
	if (height > below && above > below) {
		room = above;
		y = Math.max(MARGIN, around.top - height);
	}
	menu.style.setProperty(MENU_X, `${Math.round(x)}px`);
	menu.style.setProperty(MENU_Y, `${Math.round(y)}px`);
	menu.style.setProperty(MENU_MAX_HEIGHT, `${Math.max(0, Math.floor(room))}px`);
}

/** Closes the menu open, the focus back on its button when `focus`. */
function closeMenu(page: Page, focus: boolean): void {
	if (!page.open) {
		return;
	}
	const { root, menu } = page.open;
	page.open = null;
	menu.hidden = true;
	const button = menuOf(root)?.button;
	button?.setAttribute('aria-expanded', 'false');
	if (focus) {
		button?.focus();
	}
}

/** Shows the button of the menu of `root` while its tabs overflow their list. */
function measure(page: Page, root: HTMLElement): void {
	const list = listOf(root);
	const container = menuOf(root)?.container;
	if (!list || !container || !root.isConnected) {
		return;
	}
	// Measured without the button, the list's scroll is clamped to what fits: it is put back with the button.
	const { scrollLeft, scrollTop } = list;
	container.hidden = true;
	const overflows = vertical(root)
		? list.scrollHeight > list.clientHeight + 1
		: list.scrollWidth > list.clientWidth + 1;
	container.hidden = !overflows;
	list.scrollLeft = scrollLeft;
	list.scrollTop = scrollTop;
	if (!overflows && page.open?.root === root) {
		closeMenu(page, false);
	}
}

/** Measures the tabs of `root` at the next frame, once for many changes. */
function look(page: Page, root: HTMLElement): void {
	page.looked.add(root);
	if (!page.looking) {
		page.looking = true;
		page.view.requestAnimationFrame(() => {
			page.looking = false;
			const roots = Array.from(page.looked);
			page.looked.clear();
			roots.forEach((each) => measure(page, each));
		});
	}
}

/** Starts the tabs of `root`: watches the sizes that make it overflow, and brings its chosen tab into view. */
function start(page: Page, root: HTMLElement): void {
	const list = listOf(root);
	if (!list) {
		return;
	}
	if (page.sizes) {
		page.sizes.observe(list);
		for (const tab of list.querySelectorAll(`:scope > .${TAB}, :scope > .${OVERFLOW}`)) {
			page.sizes.observe(tab);
		}
	}
	measure(page, root);
	const shown = linkOf(root, shownOf(root));
	if (shown) {
		reveal(page, root, shown);
	}
}

/** Starts the tabs in `element`, or around it, which an update put into the page. */
function added(page: Page, element: Element): void {
	const around = rootOf(element);
	const roots = new Set<HTMLElement>(around ? [around] : []);
	for (const root of element.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		roots.add(root);
	}
	roots.forEach((root) => start(page, root));
}

/** Forgets the tabs in `element`, which an update takes out of the page. */
function removing(page: Page, element: Element): void {
	if (page.open && element.contains(page.open.menu)) {
		page.open = null;
	}
	if (!page.sizes) {
		return;
	}
	const roots = element.hasAttribute(HOST)
		? [element]
		: Array.from(element.querySelectorAll(`[${HOST}]`));
	for (const root of roots) {
		for (const watched of root.querySelectorAll(`:scope > .${LIST}, :scope > .${LIST} > *`)) {
			page.sizes.unobserve(watched);
		}
	}
}

/** Whether `event` is a plain click of the main button, which a link follows in the same page. */
function plain(event: MouseEvent): boolean {
	return event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
}

/** A click: the menu's button, a tab or an entry of the menu, or a click outside the menu open, which closes it. */
function onClick(page: Page, event: MouseEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	if (page.open && !page.open.menu.contains(target) && !menuOf(page.open.root)?.button.contains(target)) {
		closeMenu(page, false);
	}
	const root = rootOf(target);
	if (!root || event.defaultPrevented) {
		return;
	}
	const parts = menuOf(root);
	if (parts && parts.button.contains(target)) {
		event.preventDefault();
		if (page.open?.menu === parts.menu) {
			closeMenu(page, true);
		} else {
			// A click the keyboard made, Enter or Space, takes the focus into the menu.
			openMenu(page, root, event.detail === 0 ? 'current' : 'none');
		}
		return;
	}
	const link = target?.closest<HTMLAnchorElement>(`a.${BUTTON}, a.${ENTRY}`);
	if (!link || !page.adapter.takes(root, SELECT) || !plain(event) || rootOf(link) !== root) {
		return;
	}
	const key = link.classList.contains(ENTRY) ? (link.getAttribute('data-tab') ?? '') : keyOf(link);
	if (!linkOf(root, key)) {
		return;
	}
	event.preventDefault();
	if (link.classList.contains(ENTRY)) {
		closeMenu(page, false);
	}
	choose(page, root, key, true);
}

/** A key: the menu's button opens it, its entries move, the tabs' arrows, Home and End choose a tab. */
function onKey(page: Page, event: KeyboardEvent): void {
	const target = event.target instanceof HTMLElement ? event.target : null;
	const root = rootOf(target);
	if (!root || !target || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) {
		return;
	}
	const parts = menuOf(root);
	if (parts && target === parts.button) {
		if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
			event.preventDefault();
			openMenu(page, root, event.key === 'ArrowDown' ? 'first' : 'last');
		} else if (event.key === 'Escape' && page.open?.menu === parts.menu) {
			event.preventDefault();
			closeMenu(page, true);
		}
		return;
	}
	if (parts && target.classList.contains(ENTRY) && parts.menu.contains(target)) {
		const entries = entriesOf(parts.menu);
		const at = entries.indexOf(target as HTMLAnchorElement);
		const to: Record<string, number> = {
			ArrowDown: (at + 1) % entries.length,
			ArrowUp: (at - 1 + entries.length) % entries.length,
			Home: 0,
			End: entries.length - 1
		};
		if (event.key in to) {
			event.preventDefault();
			entries[to[event.key]]?.focus();
		} else if (event.key === 'Escape') {
			event.preventDefault();
			event.stopPropagation();
			closeMenu(page, true);
		} else if (event.key === 'Tab') {
			closeMenu(page, false);
		} else if (event.key === ' ') {
			event.preventDefault();
			target.click();
		}
		return;
	}
	if (!target.classList.contains(BUTTON) || target.getAttribute('role') !== 'tab') {
		return;
	}
	const links = linksOf(root);
	const at = links.indexOf(target as HTMLAnchorElement);
	if (at < 0) {
		return;
	}
	const down = vertical(root);
	const rtl = !down && page.view.getComputedStyle(target).direction === 'rtl';
	const next = down ? 'ArrowDown' : rtl ? 'ArrowLeft' : 'ArrowRight';
	const previous = down ? 'ArrowUp' : rtl ? 'ArrowRight' : 'ArrowLeft';
	let to = -1;
	if (event.key === next) {
		to = (at + 1) % links.length;
	} else if (event.key === previous) {
		to = (at - 1 + links.length) % links.length;
	} else if (event.key === 'Home') {
		to = 0;
	} else if (event.key === 'End') {
		to = links.length - 1;
	}
	const link = links[to];
	if (!link) {
		return;
	}
	event.preventDefault();
	if (page.adapter.takes(root, SELECT)) {
		choose(page, root, keyOf(link), true);
	} else {
		link.focus();
	}
}

/**
 * Starts the tabs of the document, those an update of the page brings too; once for a document.
 *
 * @param adapter the server's, which sends their selects, tells of the selects' moments and of the elements an update
 *        puts into the page or takes out
 * @param document the document
 * @returns stops them
 */
export function startTabs(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const view = (document.defaultView ?? window) as Window & typeof globalThis;
	const page: Page = { adapter, view, open: null, looked: new Set(), looking: false, sizes: null };
	if (typeof view.ResizeObserver === 'function') {
		page.sizes = new view.ResizeObserver((entries) => {
			for (const entry of entries) {
				const root = rootOf(entry.target);
				if (root) {
					look(page, root);
				}
			}
		});
	}
	const listening = new AbortController();
	const options = { signal: listening.signal };
	document.addEventListener('click', (event) => onClick(page, event), options);
	document.addEventListener('keydown', (event) => onKey(page, event), options);
	// The menu stays where its button was: a scroll of the page, or a resize, closes it.
	view.addEventListener('scroll', (event) => {
		if (page.open && !(event.target instanceof Node && page.open.menu.contains(event.target))) {
			closeMenu(page, false);
		}
	}, { capture: true, signal: listening.signal });
	view.addEventListener('resize', () => closeMenu(page, false), options);
	const unsubscribe = [
		adapter.onCall((call, phase) => onCall(page, call, phase)),
		adapter.onNodeAdded((element) => added(page, element)),
		adapter.onNodeRemoving((element) => removing(page, element))
	];
	for (const root of document.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
		start(page, root);
	}
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			listening.abort();
			page.sizes?.disconnect();
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(document, stop);
	return stop;
}
