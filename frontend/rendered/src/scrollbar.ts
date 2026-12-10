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
 * The scroll bars of the elements whose markup a server writes (contract/scrollbar.json), as those of ScrollbarBehavior:
 * the native bars of an element are hidden and slim bars of its own, a rail with a thumb in the colors of the theme, are
 * drawn over its edges, on a strip in its background. The element keeps scrolling natively, with the wheel, the keys,
 * touch and assistive technology; the thumb can be dragged and a click on the track pages towards the click.
 *
 * The elements given bars are those of `data-antilia-scrollbar` (the axes: x, y, both, or empty for those along which
 * their CSS lets them scroll, and `data-antilia-scrollbar-header`, the selector of a header at their top the vertical
 * bar runs below), the first element of a `div.antilia-scrollbar` the server writes (the lists of the drop-downs, the
 * auto-completes and the palettes, a dialog's body in one) and the bodies of a height of the data tables, both of which
 * scroll vertically. An element not in a `div.antilia-scrollbar` is put into one, which holds the bars; the module
 * writes no markup but those elements, and sets the thumbs' sizes and places and the strip's custom properties through
 * the CSSOM. What an update that morphs the markup takes of them, the host's class, the tracks, the strip's
 * properties, is put back, and after each call the hosts it brought get their bars. An answer scrolls an element with
 * `antilia-scrollbar({ id, to, top, left, element, smooth })`.
 */

import type { Adapter, Unsubscribe } from './adapter.js';

/** The attribute of an element given scroll bars: x, y, both, or empty for the axes its CSS scrolls along. */
export const SCROLLBAR = 'data-antilia-scrollbar';

/** The attribute of the CSS selector, relative to the element, of a header staying at its top. */
export const HEADER = 'data-antilia-scrollbar-header';

/** The function an answer calls to scroll an element: `antilia-scrollbar({ id, to, top, left, element, smooth })`. */
export const SCROLL_CALL = 'antilia-scrollbar';

/** The class of the wrapper holding an element and its bars. */
export const WRAPPER = 'antilia-scrollbar';

/** The elements given scroll bars. */
export const HOSTS = `[${SCROLLBAR}], .${WRAPPER} > :first-child, .ant-data-table-body`;

const HOST = 'antilia-scrollbar-host';

const TRACK = 'antilia-scrollbar-track';

const RAIL = 'antilia-scrollbar-rail';

const THUMB = 'antilia-scrollbar-thumb';

const AXES = ['x', 'y', 'both'];

/** The shortest thumb, in pixels. */
const MIN_THUMB = 24;

/** The longest selector a server or an answer gives. */
const MOST_SELECTOR = 500;

/** The custom properties laying the bars inside the border of the element, on its background. */
const FRAME = ['background', 'inset-top', 'inset-right', 'inset-bottom', 'inset-left', 'radius-top-right',
	'radius-bottom-right', 'radius-bottom-left'].map((name) => `--antilia-scrollbar-${name}`);

/** Where an answer scrolls an element to. */
interface Position {
	top?: number;
	left?: number;
}

/** A bar along an axis. */
interface Bar {
	vertical: boolean;
	track: HTMLElement;
	rail: HTMLElement;
	thumb: HTMLElement;
	range?: { length: number; thumb: number; scroll: number };
}

/** The bars of the elements of a document. */
interface Page {
	document: Document;
	bars: Map<HTMLElement, Bars>;
}

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

function scrolls(overflow: string): boolean {
	return overflow === 'auto' || overflow === 'scroll';
}

function transparent(color: string): boolean {
	return !color || color === 'transparent' || /^rgba\(.*,\s*0\)$/.test(color);
}

/** @returns the size of a radius of the inner edge of a border, as CSS */
function innerRadius(radius: string, border: string): string {
	const value = parseFloat(radius) - parseFloat(border);
	return `${value > 0 ? value : 0}px`;
}

/** @returns the element of the selector in `within`, none for a selector too long or that is none */
function query(within: Element, selector: string | null): HTMLElement | null {
	if (!selector || selector.length > MOST_SELECTOR) {
		return null;
	}
	try {
		return within.querySelector<HTMLElement>(selector);
	} catch {
		return null;
	}
}

/** The scroll bars of an element. */
class Bars {
	readonly host: HTMLElement;

	readonly wrapper: HTMLElement;

	readonly bars: Bar[] = [];

	private readonly page: Page;

	private readonly listening = new AbortController();

	private readonly resizing: ResizeObserver | null;

	private readonly mutating: MutationObserver | null;

	constructor(page: Page, host: HTMLElement) {
		this.page = page;
		this.host = host;
		const document = page.document;
		const view = document.defaultView;
		let wrapper = host.parentElement;
		if (!wrapper?.classList.contains(WRAPPER)) {
			wrapper = document.createElement('div');
			wrapper.className = WRAPPER;
			host.before(wrapper);
			wrapper.append(host);
		}
		wrapper.querySelectorAll(`:scope > .${TRACK}`).forEach((track) => track.remove());
		this.wrapper = wrapper;
		host.classList.add(HOST);
		const axis = host.getAttribute(SCROLLBAR) ?? 'y';
		const auto = !AXES.includes(axis);
		const style = view?.getComputedStyle(host);
		if (axis === 'y' || axis === 'both' || (auto && scrolls(style?.overflowY ?? ''))) {
			this.bars.push(this.bar(true));
		}
		if (axis === 'x' || axis === 'both' || (auto && scrolls(style?.overflowX ?? ''))) {
			this.bars.push(this.bar(false));
		}
		wrapper.classList.toggle(`${WRAPPER}--both`, this.bars.length === 2);
		host.addEventListener('scroll', () => this.update(), { passive: true, signal: this.listening.signal });
		this.resizing = typeof view?.ResizeObserver === 'function' ? new view.ResizeObserver(() => this.update()) : null;
		this.mutating = typeof view?.MutationObserver === 'function'
			? new view.MutationObserver(() => {
				this.observeSizes();
				this.update();
			})
			: null;
		this.observeSizes();
		this.mutating?.observe(host, { childList: true, attributes: true, attributeFilter: ['class'] });
		this.mutating?.observe(wrapper, { childList: true, attributes: true, attributeFilter: ['class', 'style'] });
		page.bars.set(host, this);
		this.update();
	}

	/** Watches the size of the element and of its children, whose sizes make the size of what it scrolls. */
	private observeSizes(): void {
		const observer = this.resizing;
		if (observer) {
			observer.disconnect();
			observer.observe(this.host);
			Array.from(this.host.children).forEach((child) => observer.observe(child));
		}
	}

	private bar(vertical: boolean): Bar {
		const document = this.page.document;
		const track = document.createElement('div');
		track.className = `${TRACK} ${TRACK}--${vertical ? 'y' : 'x'}`;
		track.setAttribute('aria-hidden', 'true');
		const rail = document.createElement('div');
		rail.className = RAIL;
		const thumb = document.createElement('div');
		thumb.className = THUMB;
		rail.append(thumb);
		track.append(rail);
		this.wrapper.append(track);
		const bar: Bar = { vertical, track, rail, thumb };
		track.addEventListener('pointerdown', (event) => this.pressed(bar, event), { signal: this.listening.signal });
		return bar;
	}

	/**
	 * Puts back what an update took of the bars, sizes and places the thumbs for the scroll position, and hides the bar
	 * of an axis along which nothing scrolls; the bars of a host out of the page, or out of their wrapper, are taken.
	 */
	update(): void {
		const host = this.host;
		const wrapper = this.wrapper;
		if (!host.isConnected || host.parentElement !== wrapper) {
			this.destroy();
			if (host.isConnected) {
				barsOf(this.page, host);
			}
			return;
		}
		this.repair(host, HOST);
		this.repair(wrapper, WRAPPER);
		if (wrapper.classList.contains(`${WRAPPER}--both`) !== (this.bars.length === 2)) {
			wrapper.classList.toggle(`${WRAPPER}--both`);
		}
		this.bars.filter(({ track }) => track.parentElement !== wrapper).forEach(({ track }) => wrapper.append(track));
		this.fitFrame();
		for (const bar of this.bars) {
			const client = bar.vertical ? host.clientHeight : host.clientWidth;
			const size = bar.vertical ? host.scrollHeight : host.scrollWidth;
			const position = bar.vertical ? host.scrollTop : host.scrollLeft;
			const overflows = size - client > 1;
			bar.track.hidden = !overflows;
			if (!overflows) {
				bar.range = undefined;
				continue;
			}
			const length = bar.vertical ? bar.rail.clientHeight : bar.rail.clientWidth;
			const thumb = Math.min(length, Math.max(MIN_THUMB, (length * client) / size));
			const offset = ((length - thumb) * position) / (size - client);
			bar.range = { length, thumb, scroll: size - client };
			bar.thumb.style.setProperty(bar.vertical ? 'height' : 'width', `${thumb}px`);
			bar.thumb.style.setProperty('transform', `translate${bar.vertical ? 'Y' : 'X'}(${offset}px)`);
		}
	}

	/** Gives an element back a class an update took, leaving it untouched while it has it. */
	private repair(element: Element, name: string): void {
		if (!element.classList.contains(name)) {
			element.classList.add(name);
		}
	}

	/**
	 * Lays the bars inside the border of the element, with its rounded corners, on its background, so that the content
	 * scrolling below them does not show through; the vertical bar starts below the header, if any.
	 */
	private fitFrame(): void {
		const view = this.page.document.defaultView;
		if (!view) {
			return;
		}
		const style = view.getComputedStyle(this.host);
		const header = this.headerHeight();
		const values = [
			this.background(view),
			header ? `${(parseFloat(style.borderTopWidth) || 0) + header}px` : style.borderTopWidth || '0px',
			style.borderRightWidth || '0px',
			style.borderBottomWidth || '0px',
			style.borderLeftWidth || '0px',
			header ? '0px' : innerRadius(style.borderTopRightRadius, style.borderRightWidth),
			innerRadius(style.borderBottomRightRadius, style.borderRightWidth),
			innerRadius(style.borderBottomLeftRadius, style.borderLeftWidth)
		];
		FRAME.forEach((name, index) => {
			if (this.wrapper.style.getPropertyValue(name) !== values[index]) {
				this.wrapper.style.setProperty(name, values[index]);
			}
		});
	}

	/** @returns the color the element is painted on: its own background color or else that of the nearest ancestor */
	private background(view: Window): string {
		for (let current: Element | null = this.host; current; current = current.parentElement) {
			const color = view.getComputedStyle(current).backgroundColor;
			if (!transparent(color)) {
				return color;
			}
		}
		return 'transparent';
	}

	/** @returns the height of the header staying at the top of the element, 0 if it has none */
	private headerHeight(): number {
		return query(this.host, this.host.getAttribute(HEADER))?.offsetHeight ?? 0;
	}

	/** Scrolls the element to a position, an axis left out staying where it is. */
	scrollTo(position: Position, smooth: boolean): void {
		const host = this.host;
		if (smooth && typeof host.scrollTo === 'function') {
			host.scrollTo({ ...position, behavior: 'smooth' });
			return;
		}
		if (position.top !== undefined) {
			host.scrollTop = position.top;
		}
		if (position.left !== undefined) {
			host.scrollLeft = position.left;
		}
		this.update();
	}

	/** Scrolls the element so that one inside it starts at its top, and horizontally into view. */
	scrollToElement(found: Element, smooth: boolean): void {
		const host = this.host;
		const box = host.getBoundingClientRect();
		const rect = found.getBoundingClientRect();
		const position: Position = { top: host.scrollTop + rect.top - box.top - host.clientTop - this.headerHeight() };
		const left = rect.left - box.left - host.clientLeft;
		if (left < 0 || left + rect.width > host.clientWidth) {
			position.left = host.scrollLeft + left;
		}
		this.scrollTo(position, smooth);
	}

	/** Starts dragging the thumb, or pages towards a press on the track. */
	private pressed(bar: Bar, event: PointerEvent): void {
		if (event.button !== 0 || !bar.range) {
			return;
		}
		event.preventDefault();
		const host = this.host;
		const vertical = bar.vertical;
		if (event.target !== bar.thumb) {
			const rect = bar.thumb.getBoundingClientRect();
			const before = vertical ? event.clientY < rect.top : event.clientX < rect.left;
			const page = (vertical ? host.clientHeight - this.headerHeight() : host.clientWidth) * 0.9;
			const by = before ? -page : page;
			host.scrollBy({ top: vertical ? by : 0, left: vertical ? 0 : by, behavior: 'smooth' });
			return;
		}
		const start = vertical ? event.clientY : event.clientX;
		const from = vertical ? host.scrollTop : host.scrollLeft;
		const ratio = bar.range.scroll / Math.max(1, bar.range.length - bar.range.thumb);
		const thumb = bar.thumb;
		const dragging = `${WRAPPER}--dragging`;
		const drag = new AbortController();
		thumb.setPointerCapture?.(event.pointerId);
		this.wrapper.classList.add(dragging);
		thumb.addEventListener('pointermove', (moved) => {
			const at = from + ((vertical ? moved.clientY : moved.clientX) - start) * ratio;
			if (vertical) {
				host.scrollTop = at;
			} else {
				host.scrollLeft = at;
			}
		}, { signal: drag.signal });
		const end = (): void => {
			drag.abort();
			this.wrapper.classList.remove(dragging);
		};
		thumb.addEventListener('pointerup', end, { signal: drag.signal });
		thumb.addEventListener('pointercancel', end, { signal: drag.signal });
		this.listening.signal.addEventListener('abort', end, { signal: drag.signal });
	}

	/** Removes the bars, giving the element its native scroll bars back; the element stays in the wrapper. */
	destroy(): void {
		if (this.page.bars.get(this.host) !== this) {
			return;
		}
		this.page.bars.delete(this.host);
		this.listening.abort();
		this.resizing?.disconnect();
		this.mutating?.disconnect();
		this.bars.forEach((bar) => bar.track.remove());
		this.wrapper.classList.remove(`${WRAPPER}--both`, `${WRAPPER}--dragging`);
		FRAME.forEach((name) => this.wrapper.style.removeProperty(name));
		this.host.classList.remove(HOST);
	}
}

/** @returns the bars of a host, given now if it has none yet; none for an element no host or drawn by another script */
function barsOf(page: Page, element: Element): Bars | undefined {
	const own = page.bars.get(element as HTMLElement);
	if (own || !(element instanceof HTMLElement) || !element.matches(HOSTS) || element.classList.contains(HOST) ||
		element.classList.contains(TRACK)) {
		return own;
	}
	return new Bars(page, element);
}

/** Gives the hosts in `root`, and `root` if it is one, their bars. */
function added(page: Page, root: ParentNode): void {
	if (root instanceof Element) {
		barsOf(page, root);
	}
	root.querySelectorAll(HOSTS).forEach((host) => barsOf(page, host));
}

/** Takes the bars of the hosts an update takes out of the page. */
function removing(page: Page, element: Element): void {
	for (const [host, bars] of page.bars) {
		if (element.contains(host)) {
			bars.destroy();
		}
	}
}

/** Scrolls the host of the call's `id` as it asks, if it is in the page. */
function scrollSent(page: Page, sent: unknown): void {
	if (typeof sent !== 'object' || sent === null) {
		return;
	}
	const { id, to, top, left, element, smooth } = sent as Record<string, unknown>;
	const host = typeof id === 'string' && id.length <= MOST_SELECTOR ? page.document.getElementById(id) : null;
	const bars = host ? barsOf(page, host) : undefined;
	if (!bars) {
		return;
	}
	const smoothly = smooth === true;
	if (to === 'top') {
		bars.scrollTo({ top: 0 }, smoothly);
	} else if (to === 'bottom') {
		bars.scrollTo({ top: bars.host.scrollHeight - bars.host.clientHeight }, smoothly);
	} else if (typeof element === 'string') {
		const found = query(bars.host, element);
		if (found && found !== bars.host) {
			bars.scrollToElement(found, smoothly);
		}
	} else {
		const position: Position = {};
		if (typeof top === 'number' && Number.isFinite(top)) {
			position.top = top;
		}
		if (typeof left === 'number' && Number.isFinite(left)) {
			position.left = left;
		}
		bars.scrollTo(position, smoothly);
	}
}

/**
 * Gives the hosts of the document their scroll bars, those an update of the page brings too, takes the bars of those
 * it takes out, and scrolls the hosts the server's answers ask to; once for a document.
 *
 * @param adapter the server's, which tells of the elements an update puts into the page and calls SCROLL_CALL
 * @param document the document
 * @returns stops them, taking all the bars
 */
export function startScrollbars(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const page: Page = { document, bars: new Map() };
	const unsubscribe = [
		adapter.register(SCROLL_CALL, (sent) => scrollSent(page, sent)),
		adapter.onNodeAdded((element) => added(page, element)),
		adapter.onNodeRemoving((element) => removing(page, element)),
		adapter.onCall((_call, phase) => {
			if (phase === 'done') {
				added(page, document);
			}
		})
	];
	added(page, document);
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			unsubscribe.forEach((each) => each());
			[...page.bars.values()].forEach((bars) => bars.destroy());
		}
	};
	started.set(document, stop);
	return stop;
}
