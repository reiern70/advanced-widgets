/// <reference types="vite/client" />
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Adapter, type Call, type CallPhase, type Fields, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startTabs as exported } from '../src/index.js';
import { MARGIN, SELECT, startTabs } from '../src/tabs.js';
import tabs from '../contract/tabs.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/tabs/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = tabs as Contract;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/tabs/${name}`];
}

/** An adapter that takes the selects or not, and records what is sent and its listeners. */
function fake() {
	const sent: Array<{ element: Element; event: string; fields: Fields | undefined }> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const stopped: string[] = [];
	const server = {
		takes: true,
		fires: true,
		sent,
		added,
		removing,
		stopped,
		adapter: undefined as unknown as Adapter,
		/** Tells the listeners of a call's moments. */
		moment(call: Call, phase: CallPhase): void {
			calls.forEach((listener) => listener(call, phase));
		}
	};
	server.adapter = {
		...noServer,
		takes: vi.fn((element: Element, event: string) => server.takes && event === SELECT && element.hasAttribute('data-antilia-tabs')),
		fire: vi.fn((element: Element, event: string, fields?: Fields) => {
			sent.push({ element, event, fields });
			return server.fires;
		}),
		onCall: vi.fn((listener: (call: Call, phase: CallPhase) => void) => {
			calls.push(listener);
			return () => stopped.push('call');
		}),
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			added.push(listener);
			return () => stopped.push('added');
		}),
		onNodeRemoving: vi.fn((listener: (element: Element) => void) => {
			removing.push(listener);
			return () => stopped.push('removing');
		})
	};
	return server;
}

let server: ReturnType<typeof fake>;
let stop: Unsubscribe | undefined;

/** Puts the markup into the page and starts the tabs with the fake adapter. */
function page(html: string): void {
	document.body.innerHTML = html;
	stop = startTabs(server.adapter);
}

/** The page as the contract's states see it: without the custom properties the module sets through the CSSOM. */
function markup(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
	return body.innerHTML.trim();
}

/** The link of the tab of the key. */
function link(key: string, root: ParentNode = document): HTMLAnchorElement {
	return root.querySelector<HTMLAnchorElement>(`.antilia-tab[data-tab="${key}"] > a`)!;
}

/** The entry of the menu of the tab of the key. */
function entry(key: string): HTMLAnchorElement {
	return document.querySelector<HTMLAnchorElement>(`.antilia-menu-submenu-link[data-tab="${key}"]`)!;
}

/** The key of the tab chosen. */
function chosen(root: ParentNode = document): string | null {
	return root.querySelector('.antilia-tab > a[aria-selected="true"]')?.parentElement?.getAttribute('data-tab') ?? null;
}

/** The panels shown, by their tabs. */
function shownPanels(): string[] {
	return Array.from(document.querySelectorAll('.antilia-tabs-panel:not([hidden])')).map((panel) => panel.getAttribute('data-tab')!);
}

/** The button of the menu of all tabs, and the menu. */
function menu(): { button: HTMLButtonElement; list: HTMLElement } {
	return {
		button: document.querySelector<HTMLButtonElement>('.antilia-tabs-overflow-button')!,
		list: document.querySelector<HTMLElement>('.antilia-tabs-overflow .antilia-menu-submenu')!
	};
}

/** Clicks the element: with the pointer, detail 1, or with the keyboard, detail 0. */
function click(element: Element, init: MouseEventInit = {}): MouseEvent {
	const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Presses the key in the element. */
function press(element: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
	element.dispatchEvent(event);
	return event;
}

/** A call of the select, as an adapter tells of it. */
function select(root: Element, tab: string): Call {
	return Object.freeze({ element: root, event: SELECT, fields: Object.freeze({ tab }) });
}

/** Makes the list of tabs overflow, or not, as a browser would measure it. */
function overflow(list: Element, overflows: boolean): void {
	for (const [name, value] of [['scrollWidth', overflows ? 500 : 200], ['clientWidth', 200],
		['scrollHeight', overflows ? 500 : 200], ['clientHeight', 200]] as const) {
		Object.defineProperty(list, name, { value, configurable: true });
	}
}

/** A box of the window. */
function box(left: number, top: number, width: number, height: number): DOMRect {
	return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

beforeEach(() => {
	server = fake();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	document.body.innerHTML = '';
});

describe('the tabs a server writes', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startTabs);
	});

	it('stay as the server wrote them while they fit: the contract\'s chosen and lazy states', () => {
		for (const [name, state] of [['settings.html', 'chosen'], ['billing.html', 'chosen'], ['reports.html', 'lazy']]) {
			stop?.();
			page(fixture(name));
			expect(markup()).toBe(fixture(name).trim());
			expect(checkFixture(CONTRACT, state, markup()), name).toEqual([]);
		}
	});

	it('show a tab clicked at once, with its entry current, and send its select', () => {
		page(fixture('settings.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;

		const event = click(link('billing'));
		expect(event.defaultPrevented).toBe(true);
		expect(chosen()).toBe('billing');
		expect(shownPanels()).toEqual(['billing']);
		expect(document.activeElement).toBe(link('billing'));
		expect(link('billing').tabIndex).toBe(0);
		expect(link('profile').tabIndex).toBe(-1);
		expect(entry('billing').classList.contains('antilia-menu-current')).toBe(true);
		expect(entry('profile').hasAttribute('aria-current')).toBe(false);
		expect(checkFixture(CONTRACT, 'chosen', markup())).toEqual([]);
		expect(server.sent).toEqual([{ element: root, event: SELECT, fields: { tab: 'billing', from: 'profile' } }]);
	});

	it('mark a lazy tab\'s panel busy until the server brings it: the contract\'s loading state', () => {
		page(fixture('reports.html'));

		click(link('stock'));
		expect(checkFixture(CONTRACT, 'loading', markup())).toEqual([]);
		expect(markup()).toBe(fixture('loading.html').trim());
	});

	it('send nothing for the tab shown, and bring it into view', () => {
		page(fixture('settings.html'));

		click(link('profile'));
		expect(server.sent).toEqual([]);
		expect(chosen()).toBe('profile');
	});

	it('keep their links where the server takes no select, or for a click that opens another page', () => {
		server.takes = false;
		page(fixture('settings.html'));
		expect(click(link('billing')).defaultPrevented).toBe(false);

		server.takes = true;
		for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
			expect(click(link('billing'), init).defaultPrevented).toBe(false);
		}
		link('billing').addEventListener('click', (event) => event.preventDefault(), { once: true });
		click(link('billing'));
		expect(server.sent).toEqual([]);
		expect(chosen()).toBe('profile');
	});

	it('leave a tab of tabs inside a panel to those tabs, and an entry of no tab alone', () => {
		page(fixture('settings.html'));
		document.getElementById('tabs-billing')!.innerHTML = fixture('reports.html');
		entry('billing').setAttribute('data-tab', 'nowhere');

		click(link('stock', document.getElementById('tabs-billing')!));
		expect(server.sent.map(({ fields }) => fields)).toEqual([{ tab: 'stock', from: 'sales' }]);
		expect(chosen()).toBe('profile');
		click(document.querySelector('.antilia-menu-submenu-link[data-tab="nowhere"]')!);
		expect(server.sent).toHaveLength(1);
	});
});

describe('a select the server refuses', () => {
	it('chooses the tab shown before again, and the focus goes back to it', () => {
		page(fixture('settings.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;
		click(link('billing'));
		const call = select(root, 'billing');

		server.moment(call, 'start');
		server.moment(call, 'done');
		expect(chosen()).toBe('profile');
		expect(shownPanels()).toEqual(['profile']);
		expect(document.activeElement).toBe(link('profile'));
	});

	it('is not undone when the server took it', () => {
		page(fixture('settings.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;
		click(link('billing'));
		const call = select(root, 'billing');

		server.moment(call, 'start');
		server.moment(call, 'success');
		server.moment(call, 'done');
		expect(chosen()).toBe('billing');
	});

	it('goes back to the server\'s last tab once no select is on its way, its panel no longer busy', () => {
		page(fixture('reports.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;
		click(link('stock'));
		click(link('staff'));
		const [first, second] = [select(root, 'stock'), select(root, 'staff')];

		server.moment(first, 'success');
		server.moment(first, 'done');
		expect(chosen()).toBe('staff');
		server.moment(second, 'done');
		expect(chosen()).toBe('stock');
		expect(document.querySelectorAll('[aria-busy]')).toHaveLength(0);
		expect(document.activeElement).toBe(link('stock'));
	});

	it('goes back at once when the adapter cannot send it, the focus left where it is when it was elsewhere', () => {
		server.fires = false;
		page(`${fixture('settings.html')}<input id="other">`);
		const other = document.getElementById('other')!;

		link('billing').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		expect(chosen()).toBe('profile');
		link('billing').focus();
		other.focus();
		press(link('profile'), 'End');
		expect(chosen()).toBe('profile');
	});

	it('is told of other calls, and of selects of other elements, which change nothing', () => {
		page(fixture('settings.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;
		click(link('billing'));

		server.moment({ element: root, event: 'click', fields: {} }, 'done');
		server.moment({ element: document.body, event: SELECT, fields: {} }, 'done');
		server.moment(select(document.querySelector('.antilia-tabs-panels')!, 'x'), 'done');
		server.moment(select(root, 'billing'), 'start');
		expect(chosen()).toBe('billing');
		server.moment({ element: root, event: SELECT, fields: {} }, 'success');
		server.moment(select(root, 'billing'), 'done');
		expect(chosen()).toBe(null);

		document.body.innerHTML = fixture('reports.html');
		server.moment(select(document.querySelector('[data-antilia-tabs]')!, 'stock'), 'done');
		expect(chosen()).toBe('sales');
	});
});

describe('the keys of the tabs', () => {
	it('move along the tabs, round, and to the first and the last, choosing the tab', () => {
		page(fixture('reports.html').replace('aria-orientation="vertical"', 'aria-orientation="horizontal"'));

		for (const [key, expected] of [['ArrowRight', 'stock'], ['ArrowRight', 'staff'], ['ArrowRight', 'sales'],
			['ArrowLeft', 'staff'], ['Home', 'sales'], ['End', 'staff']]) {
			press(document.activeElement === document.body ? link('sales') : document.activeElement!, key);
			expect(chosen(), key).toBe(expected);
			expect(document.activeElement).toBe(link(expected));
		}
		expect(server.sent.map(({ fields }) => fields?.tab)).toEqual(['stock', 'staff', 'sales', 'staff', 'sales', 'staff']);
	});

	it('go down and up the tabs down the side, and the other way where the text goes from the right', () => {
		page(fixture('reports.html'));
		press(link('sales'), 'ArrowDown');
		expect(chosen()).toBe('stock');
		press(link('stock'), 'ArrowUp');
		expect(chosen()).toBe('sales');
		press(link('sales'), 'ArrowRight');
		expect(chosen()).toBe('sales');

		stop!();
		page(fixture('settings.html'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
		press(link('profile'), 'ArrowLeft');
		expect(chosen()).toBe('billing');
		press(link('billing'), 'ArrowRight');
		expect(chosen()).toBe('profile');
	});

	it('only move the focus where the server takes no select', () => {
		server.takes = false;
		page(fixture('settings.html'));

		press(link('profile'), 'ArrowRight');
		expect(document.activeElement).toBe(link('billing'));
		expect(chosen()).toBe('profile');
		expect(server.sent).toEqual([]);
	});

	it('leave other keys, keys with a modifier, keys taken, and elements that are no tab alone', () => {
		page(fixture('settings.html'));

		for (const [target, key, init] of [[link('profile'), 'Enter', {}], [link('profile'), 'ArrowRight', { altKey: true }],
			[link('profile'), 'ArrowRight', { ctrlKey: true }], [link('profile'), 'ArrowRight', { metaKey: true }],
			[document.querySelector('.antilia-tabs-panel')!, 'ArrowRight', {}], [document.body, 'ArrowRight', {}]] as const) {
			expect(press(target, key, init).defaultPrevented).toBe(false);
		}
		link('profile').addEventListener('keydown', (event) => event.preventDefault(), { once: true });
		press(link('profile'), 'ArrowRight');
		const tabOfNoList = document.createElement('a');
		tabOfNoList.className = 'antilia-tab-button';
		tabOfNoList.setAttribute('role', 'tab');
		document.getElementById('tabs-profile')!.append(tabOfNoList);
		press(tabOfNoList, 'ArrowRight');
		link('billing').removeAttribute('role');
		press(link('billing'), 'ArrowRight');
		expect(chosen()).toBe('profile');
		expect(server.sent).toEqual([]);
	});
});

describe('the menu of all tabs', () => {
	/** Starts the settings, whose tabs overflow their list. */
	function overflowing(): void {
		document.body.innerHTML = fixture('settings.html');
		overflow(document.querySelector('.antilia-tabs-list')!, true);
		stop = startTabs(server.adapter);
	}

	it('shows its button while the tabs overflow their list: the contract\'s overflowing state', () => {
		overflowing();
		expect(checkFixture(CONTRACT, 'overflowing', markup())).toEqual([]);
		expect(markup()).toBe(fixture('overflowing.html').trim());
	});

	it('opens under its button, the focus staying there, and closes again: the contract\'s menu-open state', () => {
		overflowing();
		const { button, list } = menu();
		vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(box(100, 10, 20, 20));
		Object.defineProperty(list, 'offsetWidth', { value: 150 });
		Object.defineProperty(list, 'offsetHeight', { value: 80 });
		button.focus();

		expect(click(button).defaultPrevented).toBe(true);
		expect(checkFixture(CONTRACT, 'menu-open', markup())).toEqual([]);
		expect(markup()).toBe(fixture('menu-open.html').trim());
		expect(document.activeElement).toBe(button);
		expect([list.style.getPropertyValue('--antilia-menu-x'), list.style.getPropertyValue('--antilia-menu-y'),
			list.style.getPropertyValue('--antilia-menu-max-height')]).toEqual(['100px', '30px', `${768 - 30 - MARGIN}px`]);

		click(button);
		expect(checkFixture(CONTRACT, 'overflowing', markup())).toEqual([]);
		expect(document.activeElement).toBe(button);
	});

	it('opens above its button where it fits better, and ends under the button\'s end at the window\'s edge', () => {
		overflowing();
		const { button, list } = menu();
		vi.spyOn(button, 'getBoundingClientRect').mockReturnValue(box(950, 700, 20, 20));
		Object.defineProperty(list, 'offsetWidth', { value: 150 });
		Object.defineProperty(list, 'offsetHeight', { value: 300 });

		click(button);
		expect([list.style.getPropertyValue('--antilia-menu-x'), list.style.getPropertyValue('--antilia-menu-y'),
			list.style.getPropertyValue('--antilia-menu-max-height')]).toEqual(['820px', '400px', `${700 - MARGIN}px`]);
	});

	it('takes the focus to the current entry when the keyboard opens it, and the arrows to the first or the last', () => {
		overflowing();
		const { button } = menu();

		click(button, { detail: 0 });
		expect(document.activeElement).toBe(entry('profile'));
		press(entry('profile'), 'Escape');
		expect(document.activeElement).toBe(button);
		press(button, 'ArrowUp');
		expect(document.activeElement).toBe(entry('billing'));
		press(button, 'Escape');
		expect(button.getAttribute('aria-expanded')).toBe('false');
		press(button, 'ArrowDown');
		expect(document.activeElement).toBe(entry('profile'));
		press(button, 'Enter');
		expect(button.getAttribute('aria-expanded')).toBe('true');

		entry('profile').removeAttribute('aria-current');
		click(button);
		click(button, { detail: 0 });
		expect(document.activeElement).toBe(entry('profile'));
	});

	it('moves between its entries, round, and closes with Escape, which goes no further, and with Tab', () => {
		overflowing();
		const { button, list } = menu();
		const outside = vi.fn();
		window.addEventListener('keydown', outside);
		click(button, { detail: 0 });

		for (const [key, expected] of [['ArrowDown', 'billing'], ['ArrowDown', 'profile'], ['ArrowUp', 'billing'],
			['Home', 'profile'], ['End', 'billing']]) {
			press(document.activeElement!, key);
			expect(document.activeElement, key).toBe(entry(expected));
		}
		press(entry('billing'), 'x');
		expect(list.hidden).toBe(false);
		press(entry('billing'), 'Escape');
		expect(outside).toHaveBeenCalledTimes(6);
		window.removeEventListener('keydown', outside);
		expect(list.hidden).toBe(true);

		click(button, { detail: 0 });
		press(entry('profile'), 'Tab');
		expect(list.hidden).toBe(true);
		expect(document.activeElement).toBe(entry('profile'));
	});

	it('chooses the tab of an entry clicked, or of the entry Space presses, and closes', () => {
		overflowing();
		const { button, list } = menu();

		click(button, { detail: 0 });
		press(entry('billing'), ' ');
		expect(list.hidden).toBe(true);
		expect(chosen()).toBe('billing');
		expect(document.activeElement).toBe(link('billing'));

		click(button);
		click(entry('profile'));
		expect(chosen()).toBe('profile');
		expect(server.sent.map(({ fields }) => fields?.tab)).toEqual(['billing', 'profile']);
	});

	it('closes on a click outside it, a scroll of the page or a resize, not on a scroll inside it', () => {
		overflowing();
		const { button, list } = menu();

		click(button);
		click(document.body);
		expect(list.hidden).toBe(true);
		click(button);
		list.dispatchEvent(new Event('scroll'));
		expect(list.hidden).toBe(false);
		document.dispatchEvent(new Event('scroll'));
		expect(list.hidden).toBe(true);
		window.dispatchEvent(new Event('scroll'));
		click(button);
		window.dispatchEvent(new Event('resize'));
		expect(list.hidden).toBe(true);
		expect(button.getAttribute('aria-expanded')).toBe('false');
	});

	it('is one open at a time, and goes with the tabs an update takes out', () => {
		document.body.innerHTML = `<div id="a">${fixture('settings.html')}</div><div id="b">${fixture('reports.html')}</div>`;
		stop = startTabs(server.adapter);
		const [first, second] = Array.from(document.querySelectorAll<HTMLButtonElement>('.antilia-tabs-overflow-button'));
		const [firstMenu, secondMenu] = Array.from(document.querySelectorAll<HTMLElement>('.antilia-tabs-overflow .antilia-menu-submenu'));

		click(first);
		click(second);
		expect([firstMenu.hidden, secondMenu.hidden]).toEqual([true, false]);
		press(second, 'ArrowDown');
		press(first, 'ArrowDown');
		expect([firstMenu.hidden, secondMenu.hidden]).toEqual([false, true]);

		server.removing.forEach((listener) => listener(document.getElementById('a')!));
		document.getElementById('a')!.remove();
		click(document.body);
		expect(firstMenu.hidden).toBe(false);
	});

	it('is let alone by a tabs without one', () => {
		page(fixture('settings.html').replace(/<div class="antilia-tabs-overflow[\s\S]*?<\/ul><\/li><\/ul><\/div>/, ''));

		click(link('billing'));
		press(link('billing'), 'ArrowDown');
		expect(chosen()).toBe('billing');
		expect(document.querySelector('.antilia-tabs-overflow')).toBeNull();
	});
});

describe('the overflow of the tabs', () => {
	/** A ResizeObserver that tells when asked. */
	class Sizes {
		static last: Sizes;
		observed = new Set<Element>();
		disconnected = false;

		constructor(readonly told: ResizeObserverCallback) {
			Sizes.last = this;
		}

		observe(element: Element): void {
			this.observed.add(element);
		}

		unobserve(element: Element): void {
			this.observed.delete(element);
		}

		disconnect(): void {
			this.disconnected = true;
		}

		/** Tells that the elements changed size. */
		tell(...elements: Element[]): void {
			this.told(elements.map((target) => ({ target }) as ResizeObserverEntry), this as unknown as ResizeObserver);
		}
	}

	beforeEach(() => {
		vi.stubGlobal('ResizeObserver', Sizes);
	});

	it('is measured again at the next frame, once, when the list or a tab changes size', () => {
		const frames: FrameRequestCallback[] = [];
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
		page(fixture('reports.html'));
		const list = document.querySelector('.antilia-tabs-list')!;
		const container = document.querySelector<HTMLElement>('.antilia-tabs-overflow')!;
		expect(Sizes.last.observed).toEqual(new Set([list, ...list.children]));

		overflow(list, true);
		Sizes.last.tell(list, list.firstElementChild!, document.createElement('p'));
		expect(frames).toHaveLength(1);
		expect(container.hidden).toBe(true);
		frames.shift()!(0);
		expect(container.hidden).toBe(false);

		click(menu().button);
		overflow(list, false);
		Sizes.last.tell(list);
		frames.shift()!(0);
		expect(container.hidden).toBe(true);
		expect(menu().list.hidden).toBe(true);
	});

	it('is no longer watched for the tabs an update takes out, nor once stopped', () => {
		page(fixture('settings.html'));
		const sizes = Sizes.last;

		server.removing.forEach((listener) => listener(document.querySelector('.antilia-tabs-panels')!));
		expect(sizes.observed.size).toBe(4);
		server.removing.forEach((listener) => listener(document.querySelector('[data-antilia-tabs]')!));
		expect(sizes.observed.size).toBe(0);
		stop!();
		expect(sizes.disconnected).toBe(true);
	});

	it('of tabs taken out of the page is not measured', () => {
		const frames: FrameRequestCallback[] = [];
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
		page(fixture('settings.html'));
		const root = document.querySelector('[data-antilia-tabs]')!;
		const container = document.querySelector<HTMLElement>('.antilia-tabs-overflow')!;
		overflow(document.querySelector('.antilia-tabs-list')!, true);

		Sizes.last.tell(document.querySelector('.antilia-tabs-list')!);
		root.remove();
		frames.shift()!(0);
		expect(container.hidden).toBe(true);
	});
});

describe('the tab brought into view', () => {
	/** Gives the list and the tabs their boxes. */
	function boxes(list: DOMRect, tabs: Record<string, DOMRect>, end?: DOMRect): HTMLElement {
		const element = document.querySelector<HTMLElement>('.antilia-tabs-list')!;
		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(list);
		for (const [key, rect] of Object.entries(tabs)) {
			vi.spyOn(document.querySelector(`.antilia-tab[data-tab="${key}"]`)!, 'getBoundingClientRect').mockReturnValue(rect);
		}
		const container = document.querySelector<HTMLElement>('.antilia-tabs-overflow')!;
		if (end) {
			container.hidden = false;
			vi.spyOn(container, 'getBoundingClientRect').mockReturnValue(end);
		}
		return element;
	}

	it('scrolls the list along, clear of the menu\'s button at its end', () => {
		page(fixture('settings.html'));
		const list = boxes(box(0, 0, 300, 40), { profile: box(-50, 0, 100, 40), billing: box(250, 0, 100, 40) },
			box(270, 0, 30, 40));

		list.scrollLeft = 100;
		click(link('profile'));
		expect(list.scrollLeft).toBe(50);
		press(link('profile'), 'ArrowRight');
		expect(list.scrollLeft).toBe(50 + 80);
	});

	it('scrolls the list down the side, and the other way where the text goes from the right', () => {
		page(fixture('reports.html'));
		let list = boxes(box(0, 0, 100, 200), { sales: box(0, -30, 100, 40), stock: box(0, 180, 100, 40), staff: box(0, 50, 100, 40) });
		list.scrollTop = 100;
		click(link('sales'));
		expect(list.scrollTop).toBe(70);
		click(link('stock'));
		expect(list.scrollTop).toBe(90);
		click(link('staff'));
		expect(list.scrollTop).toBe(90);

		stop!();
		page(fixture('settings.html'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
		list = boxes(box(0, 0, 300, 40), { profile: box(280, 0, 100, 40), billing: box(-40, 0, 100, 40) }, box(0, 0, 30, 40));
		click(link('profile'));
		expect(list.scrollLeft).toBe(80);
		click(link('billing'));
		expect(list.scrollLeft).toBe(10);
	});
});

describe('starting the tabs', () => {
	it('starts those an update brings, and those around what it brings', () => {
		page('<main></main>');
		const main = document.querySelector('main')!;
		main.innerHTML = fixture('settings.html');
		overflow(main.querySelector('.antilia-tabs-list')!, true);
		server.added.forEach((listener) => listener(main));
		expect(main.querySelector<HTMLElement>('.antilia-tabs-overflow')!.hidden).toBe(false);

		overflow(main.querySelector('.antilia-tabs-list')!, false);
		server.added.forEach((listener) => listener(main.querySelector('.antilia-tabs-panel')!));
		expect(main.querySelector<HTMLElement>('.antilia-tabs-overflow')!.hidden).toBe(true);

		main.innerHTML = '<div data-antilia-tabs=""></div>';
		server.added.forEach((listener) => listener(main));
	});

	it('starts a document once, and stops once', () => {
		document.body.innerHTML = fixture('settings.html');
		const first = startTabs(server.adapter);
		expect(startTabs(server.adapter)).toBe(first);
		expect(server.adapter.onCall).toHaveBeenCalledTimes(1);

		first();
		first();
		expect(server.stopped).toEqual(['call', 'added', 'removing']);
		expect(click(link('billing')).defaultPrevented).toBe(false);

		stop = startTabs(server.adapter);
		expect(stop).not.toBe(first);
		expect(click(link('billing')).defaultPrevented).toBe(true);
	});

	it('listens to the document it is given', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('settings.html');
		const stopOther = startTabs(server.adapter, other);

		click(link('billing', other));
		expect(chosen(other)).toBe('billing');
		stopOther();
	});
});
