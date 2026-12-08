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

/* The popovers whose markup a server writes (contract/popover.json): shown in the top layer, placed at their trigger. */

import type { Adapter, Unsubscribe } from './adapter.js';
import { placeBubble } from './placement.js';

const HOST = 'data-antilia-popover';
const TRIGGER = 'data-trigger';
const PLACEMENT = 'data-placement';
const MAX_WIDTH = 'data-max-width';

/** The event the popover's element sends once the user closed it, with the field OPENING. */
export const CLOSE = 'close';

/** The field of CLOSE naming the opening closed, the host's count, so a server leaves a later one open. */
export const OPENING = 'opening';

const COUNT = /^\d{1,9}$/;

const BUBBLE = 'antilia-popover';
const CROSS = 'antilia-popover-close';
const BODY = 'antilia-popover-body';
const OPEN = 'antilia-popover-open';

const X = '--antilia-popover-x';
const Y = '--antilia-popover-y';
const ARROW = '--antilia-popover-arrow';
const WIDEST = '--antilia-popover-max-width';

/** The widest a bubble gets: a number and a unit of these, nothing else. */
export const LENGTH = /^\d{1,5}(?:\.\d{1,4})?(?:px|%|rem|em|vw|ch)$/;

/** The id of a trigger. */
export const TRIGGER_ID = /^[A-Za-z_][\w:.-]{0,255}$/;

const ATTRIBUTES = [HOST, TRIGGER, PLACEMENT, MAX_WIDTH, 'hidden', 'popover', 'style', 'data-side'];

/** What this module keeps of an open popover. */
interface Memory {
	/** The opening it is of: the value of the popover's element. */
	opened: string;
	/** Whether the user closed it, and the server has not written it closed yet. */
	closing: boolean;
}

/** What a started document keeps. */
interface Page {
	adapter: Adapter;
	document: Document;
	view: Window & typeof globalThis;
	memories: Map<string | HTMLElement, Memory>;
	frame: number;
	resizer: ResizeObserver | null;
	observer: MutationObserver;
}

const started = new WeakMap<Document, Unsubscribe>();

function keyOf(host: HTMLElement): string | HTMLElement {
	return host.id || host;
}

function bubbleOf(host: HTMLElement): HTMLElement | null {
	return host.querySelector<HTMLElement>(`:scope > .${BUBBLE}`);
}

function triggerOf(page: Page, host: HTMLElement): HTMLElement | null {
	const id = bubbleOf(host)?.getAttribute(TRIGGER) ?? '';
	const trigger = TRIGGER_ID.test(id) ? page.document.getElementById(id) : null;
	return trigger instanceof HTMLElement && !host.contains(trigger) ? trigger : null;
}

function hosts(page: Page): HTMLElement[] {
	return Array.from(page.document.querySelectorAll<HTMLElement>(`[${HOST}]`));
}

/** The open popovers the user has not closed, with their bubble. */
function shown(page: Page): Array<{ host: HTMLElement; bubble: HTMLElement }> {
	return hosts(page).flatMap((host) => {
		const bubble = bubbleOf(host);
		const memory = page.memories.get(keyOf(host));
		return bubble && memory && !memory.closing ? [{ host, bubble }] : [];
	});
}

function set(element: Element, name: string, value: string | null): void {
	if (value === null) {
		if (element.hasAttribute(name)) {
			element.removeAttribute(name);
		}
	} else if (element.getAttribute(name) !== value) {
		element.setAttribute(name, value);
	}
}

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

function raise(bubble: HTMLElement, on: boolean): void {
	set(bubble, 'hidden', on ? null : '');
	if (!bubble.hasAttribute('popover') || typeof bubble.showPopover !== 'function') {
		return;
	}
	const open = bubble.matches(':popover-open');
	if (on && !open && bubble.isConnected) {
		bubble.showPopover();
	} else if (!on && open) {
		bubble.hidePopover();
	}
}

function mark(trigger: HTMLElement | null, bubble: HTMLElement | null, open: boolean): void {
	if (!trigger) {
		return;
	}
	set(trigger, 'aria-expanded', String(open));
	set(trigger, 'aria-controls', open && bubble?.id ? bubble.id : null);
	if (trigger.classList.contains(OPEN) !== open) {
		trigger.classList.toggle(OPEN, open);
	}
}

/** Places the bubble of `host` at its trigger. */
function place(page: Page, host: HTMLElement, bubble: HTMLElement): void {
	const trigger = triggerOf(page, host);
	if (!trigger) {
		return;
	}
	const root = page.document.documentElement;
	const viewport = { width: root.clientWidth || page.view.innerWidth, height: root.clientHeight || page.view.innerHeight };
	const placed = placeBubble(trigger.getBoundingClientRect(), bubble.offsetWidth, bubble.offsetHeight, viewport,
		host.getAttribute(PLACEMENT) ?? 'bottom-center');
	set(bubble, 'data-side', placed.side);
	set(bubble, 'data-align', placed.align);
	set(bubble, 'data-cramped', placed.cramped ? '' : null);
	style(bubble, X, `${Math.round(placed.x)}px`);
	style(bubble, Y, `${Math.round(placed.y)}px`);
	style(bubble, ARROW, `${Math.round(placed.arrow)}px`);
}

function placeAll(page: Page): void {
	for (const { host, bubble } of shown(page)) {
		place(page, host, bubble);
	}
	page.observer.takeRecords();
}

function follow(page: Page): void {
	page.view.cancelAnimationFrame(page.frame);
	page.frame = page.view.requestAnimationFrame(() => placeAll(page));
}

/** Watches the size of the bubbles shown, which places them again. */
function watchSizes(page: Page): void {
	page.resizer?.disconnect();
	page.resizer = null;
	const bubbles = shown(page).map(({ bubble }) => bubble);
	if (bubbles.length > 0 && typeof page.view.ResizeObserver === 'function') {
		page.resizer = new page.view.ResizeObserver(() => follow(page));
		bubbles.forEach((bubble) => page.resizer?.observe(bubble));
	}
}

function focusInside(bubble: HTMLElement): void {
	const body = bubble.querySelector<HTMLElement>(`:scope > .${BODY}`);
	const first = body?.querySelector<HTMLElement>('[autofocus]') ?? bubble;
	first.focus({ preventScroll: true });
}

/** The user closes the popover `host`: it hides at once, gives the focus back to its trigger, and sends `close`. */
function requestClose(page: Page, host: HTMLElement, refocus: boolean): void {
	const memory = page.memories.get(keyOf(host));
	const bubble = bubbleOf(host);
	if (!memory || memory.closing || !bubble) {
		return;
	}
	const hadFocus = bubble.contains(page.document.activeElement);
	memory.closing = true;
	raise(bubble, false);
	const trigger = triggerOf(page, host);
	mark(trigger, bubble, false);
	page.observer.takeRecords();
	watchSizes(page);
	if ((refocus || hadFocus) && trigger) {
		trigger.focus({ preventScroll: true });
	}
	const opening = host.getAttribute(HOST) ?? '';
	if (page.adapter.takes(host, CLOSE) && COUNT.test(opening)) {
		page.adapter.fire(host, CLOSE, { [OPENING]: opening });
	}
}

/** Brings what the page shows of `host` in line with what its server wrote and what the user did. */
function sync(page: Page, host: HTMLElement): void {
	const key = keyOf(host);
	const memory = page.memories.get(key);
	const bubble = bubbleOf(host);
	const trigger = triggerOf(page, host);
	if (!bubble) {
		if (memory) {
			page.memories.delete(key);
			const active = page.document.activeElement;
			mark(trigger, null, false);
			if (trigger && !memory.closing && (!active || active === page.document.body || !active.isConnected)) {
				trigger.focus({ preventScroll: true });
			}
		}
		return;
	}
	const widest = host.getAttribute(MAX_WIDTH) ?? '';
	style(bubble, WIDEST, LENGTH.test(widest) ? widest : '');
	const opened = host.getAttribute(HOST) ?? '';
	if (memory && memory.opened === opened) {
		if (!memory.closing && !trigger) {
			requestClose(page, host, false);
			return;
		}
		raise(bubble, !memory.closing);
		mark(trigger, bubble, !memory.closing);
		if (!memory.closing && trigger) {
			place(page, host, bubble);
			const active = page.document.activeElement;
			if (!active || active === page.document.body) {
				focusInside(bubble);
			}
		}
		return;
	}
	if (!trigger) {
		raise(bubble, false);
		return;
	}
	for (const other of hosts(page)) {
		if (other !== host) {
			requestClose(page, other, false);
		}
	}
	page.memories.set(key, { opened, closing: false });
	raise(bubble, true);
	mark(trigger, bubble, true);
	place(page, host, bubble);
	focusInside(bubble);
}

function syncAll(page: Page): void {
	const present = new Set(hosts(page).map(keyOf));
	for (const [key, memory] of page.memories) {
		if (!present.has(key) && !memory.closing) {
			page.memories.delete(key);
		}
	}
	for (const host of hosts(page)) {
		sync(page, host);
	}
	// what it changed is its own
	page.observer.takeRecords();
	watchSizes(page);
}

function hostOf(page: Page, node: EventTarget | null): HTMLElement | null {
	if (!(node instanceof Node)) {
		return null;
	}
	return shown(page).find(({ host, bubble }) => bubble.contains(node) || !!triggerOf(page, host)?.contains(node))
		?.host ?? null;
}

function onPointerDown(page: Page, event: PointerEvent): void {
	for (const { host } of shown(page)) {
		if (hostOf(page, event.target) !== host) {
			requestClose(page, host, false);
		}
	}
}

function onClick(page: Page, event: MouseEvent): void {
	const target = event.target;
	if (!(target instanceof Element)) {
		return;
	}
	const cross = target.closest(`.${CROSS}`);
	for (const { host, bubble } of shown(page)) {
		if (cross && cross.closest(`.${BUBBLE}`) === bubble) {
			event.preventDefault();
			requestClose(page, host, true);
			return;
		}
		// a click on the trigger closes its popover and goes no further: it does not open it again
		if (triggerOf(page, host)?.contains(target)) {
			event.preventDefault();
			event.stopPropagation();
			requestClose(page, host, true);
			return;
		}
	}
}

function onKey(page: Page, event: KeyboardEvent): void {
	if (event.key !== 'Escape' || event.defaultPrevented) {
		return;
	}
	const host = hostOf(page, event.target);
	if (host) {
		event.preventDefault();
		requestClose(page, host, true);
	}
}

/**
 * Starts the popovers of the document, those in it and those its updates bring, talking to the server through the
 * adapter; a document started already is not started again.
 *
 * @returns stops them
 */
export function startPopovers(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const view = (document.defaultView ?? window) as Window & typeof globalThis;
	let queued = false;
	const page: Page = {
		adapter,
		document,
		view,
		memories: new Map(),
		frame: 0,
		resizer: null,
		observer: new view.MutationObserver((records) => {
			const ours = records.some(({ type, target }) =>
				type === 'childList' || (target instanceof view.Element && target.closest(`[${HOST}]`)));
			if (ours && !queued) {
				queued = true;
				queueMicrotask(() => {
					queued = false;
					if (started.get(document) === stop) {
						syncAll(page);
					}
				});
			}
		})
	};
	const listening = new AbortController();
	const signal = listening.signal;
	document.addEventListener('pointerdown', (event) => onPointerDown(page, event), { capture: true, signal });
	document.addEventListener('click', (event) => onClick(page, event), { capture: true, signal });
	document.addEventListener('keydown', (event) => onKey(page, event), { signal });
	view.addEventListener('scroll', () => follow(page), { capture: true, passive: true, signal });
	view.addEventListener('resize', () => follow(page), { signal });
	page.observer.observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ATTRIBUTES });
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			listening.abort();
			page.observer.disconnect();
			page.resizer?.disconnect();
			view.cancelAnimationFrame(page.frame);
			page.memories.clear();
		}
	};
	started.set(document, stop);
	syncAll(page);
	return stop;
}
