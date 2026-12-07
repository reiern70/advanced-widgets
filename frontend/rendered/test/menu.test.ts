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

import { type Adapter, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startMenu as exported } from '../src/index.js';
import { AWAY, GRACE, MARGIN, REST, startMenu } from '../src/menu.js';
import menu from '../contract/menu.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/menu/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = menu as Contract;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/menu/${name}`].trim();
}

/** An adapter that records its listeners, and which of them were stopped. */
function fake() {
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const stopped: string[] = [];
	const adapter: Adapter = {
		...noServer,
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			added.push(listener);
			return () => stopped.push('added');
		}),
		onNodeRemoving: vi.fn((listener: (element: Element) => void) => {
			removing.push(listener);
			return () => stopped.push('removing');
		})
	};
	return { adapter, added, removing, stopped };
}

let server: ReturnType<typeof fake>;
let stop: Unsubscribe | undefined;

/** Puts the markup into the page and starts the menus with the fake adapter. */
function page(html: string): void {
	document.body.innerHTML = html;
	stop = startMenu(server.adapter);
}

/** The page as the contract's states see it: without the custom properties the module sets through the CSSOM. */
function markup(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
	return body.innerHTML.trim();
}

/** The item of the key. */
function item(key: string): HTMLElement {
	return document.querySelector<HTMLElement>(`[data-menu-item="${key}"]`)!;
}

/** The submenu of the item of the key. */
function submenu(key: string): HTMLElement {
	return document.getElementById(item(key).getAttribute('aria-controls')!)!;
}

/** Whether the submenu of the item of the key is open. */
function opened(key: string): boolean {
	return item(key).getAttribute('aria-expanded') === 'true' && !submenu(key).hidden;
}

/** The key of the item the focus is in. */
function focused(): string | null {
	return document.activeElement?.getAttribute('data-menu-item') ?? null;
}

/** The keys of the items of the bar that take the focus with Tab. */
function roving(): string[] {
	return Array.from(document.querySelectorAll('.antilia-menu-list > li > [role="menuitem"][tabindex="0"]'))
		.map((link) => link.getAttribute('data-menu-item')!);
}

/** Clicks the element: with the pointer, detail 1, or with the keyboard, detail 0. */
function click(element: Element, init: MouseEventInit = {}): MouseEvent {
	const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Presses the key in the element the focus is in. */
function press(key: string, init: KeyboardEventInit = {}, target: Element = document.activeElement!): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init });
	target.dispatchEvent(event);
	return event;
}

/** Moves the pointer onto or off the element, a mouse unless the init says otherwise. */
function pointer(type: 'pointerover' | 'pointerout', element: Element, init: PointerEventInit = {}): void {
	element.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerType: 'mouse', ...init }));
}

/** A box at the place, of the size. */
function box(left: number, top: number, width: number, height: number): DOMRect {
	return { left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) };
}

/** Gives the submenu of the key the size, landing where it is placed, and its item the box. */
function measured(key: string, size: [number, number], at: DOMRect): void {
	const list = submenu(key);
	Object.defineProperty(list, 'offsetWidth', { value: size[0], configurable: true });
	Object.defineProperty(list, 'offsetHeight', { value: size[1], configurable: true });
	vi.spyOn(list, 'getBoundingClientRect').mockImplementation(() => box(
		parseFloat(list.style.getPropertyValue('--antilia-menu-x')),
		parseFloat(list.style.getPropertyValue('--antilia-menu-y')), size[0], size[1]));
	vi.spyOn(item(key), 'getBoundingClientRect').mockReturnValue(at);
}

/** Where the submenu of the key is placed: its custom properties, in pixels. */
function placed(key: string): [number, number, number] {
	const style = submenu(key).style;
	return ['--antilia-menu-x', '--antilia-menu-y', '--antilia-menu-max-height']
		.map((name) => parseFloat(style.getPropertyValue(name))) as [number, number, number];
}

/** Lets the mutation observers see what changed. */
async function observed(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

/** A bar down the side, whose submenus pop up. */
function sideBar(): string {
	return fixture('bar.html')
		.replace('antilia-menu-horizontal', 'antilia-menu-vertical')
		.replace('aria-orientation="horizontal" aria-label="Notes"', 'aria-orientation="vertical" aria-label="Notes"');
}

beforeEach(() => {
	server = fake();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
	vi.useRealTimers();
	vi.restoreAllMocks();
});

describe('the menus\' module', () => {
	it('is the package\'s, starts once for a document, and stops', () => {
		expect(exported).toBe(startMenu);
		page(fixture('bar.html'));
		expect(startMenu(server.adapter)).toBe(stop);
		expect(server.adapter.onNodeAdded).toHaveBeenCalledTimes(1);

		stop!();
		stop!();
		expect(server.stopped).toEqual(['added', 'removing']);
		click(item('file'));
		expect(opened('file')).toBe(false);

		const again = startMenu(server.adapter);
		expect(again).not.toBe(stop);
		stop = again;
		click(item('file'));
		expect(opened('file')).toBe(true);
	});

	it('starts the menus of another document, with its window', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('bar.html');
		const stopOther = startMenu(server.adapter, other);
		click(other.querySelector('[data-menu-item="file"]')!);
		expect(other.querySelector('[data-menu-item="file"]')!.getAttribute('aria-expanded')).toBe('true');
		stopOther();
	});
});

describe('the states of the contract', () => {
	it('are those the server writes, which the module starts on as they are', () => {
		for (const [state, name] of [['closed', 'bar.html'], ['closed', 'bar-hover.html'], ['inline', 'inline.html'],
			['disabled', 'disabled.html']]) {
			page(fixture(name));
			expect(markup(), name).toBe(fixture(name));
			expect(checkFixture(CONTRACT, state, markup()), name).toEqual([]);
			stop!();
		}
	});

	it('are those a click leaves: a submenu that pops up, and one in it, open and closed', () => {
		page(fixture('bar.html'));
		item('file').focus();
		click(item('file'));
		expect(markup()).toBe(fixture('open.html'));
		expect(checkFixture(CONTRACT, 'open', markup())).toEqual([]);

		item('export').focus();
		click(item('export'));
		expect(markup()).toBe(fixture('nested.html'));
		expect(checkFixture(CONTRACT, 'open', markup())).toEqual([]);

		click(item('export'));
		expect(markup()).toBe(fixture('open.html'));
		click(item('file'));
		expect(opened('file')).toBe(false);
		expect(checkFixture(CONTRACT, 'closed', markup())).toEqual(['link-roving says "File" in closed, not "Home"']);
	});

	it('are those a click leaves in a menu whose submenus open in place', () => {
		page(fixture('inline.html'));
		click(item('basics'));
		expect(markup()).toBe(fixture('inline-closed.html'));
		expect(checkFixture(CONTRACT, 'inline-closed', markup())).toEqual([]);
		click(item('basics'));
		expect(markup()).toBe(fixture('inline.html'));
	});
});

describe('a click', () => {
	it('on an item chosen closes the submenus that pop up, and leaves the click to the client or the browser', () => {
		page(fixture('bar.html'));
		click(item('file'));
		click(item('export'));
		const chosen = click(item('pdf'));
		expect(chosen.defaultPrevented).toBe(false);
		expect(opened('file')).toBe(false);
		expect(opened('export')).toBe(false);
	});

	it('of the keys opens a submenu that pops up at its first item', () => {
		page(fixture('bar.html'));
		const event = click(item('file'), { detail: 0 });
		expect(event.defaultPrevented).toBe(true);
		expect(focused()).toBe('new');
	});

	it('on an item the user may not choose does nothing', () => {
		page(fixture('disabled.html'));
		expect(click(item('tags')).defaultPrevented).toBe(true);
		expect(item('tags').getAttribute('aria-expanded')).toBe('false');
		expect(click(item('archive')).defaultPrevented).toBe(true);
	});

	it('outside an item, or outside a menu, is left alone', () => {
		page(`${fixture('bar.html')}<button type="button">Other</button>`);
		click(item('file'));
		const outside = click(document.querySelector('button')!);
		expect(outside.defaultPrevented).toBe(false);
		click(document.querySelector('.antilia-menu-list')!);
		expect(opened('file')).toBe(true);
	});

	it('opens a submenu of another item of its list, closing the open one', () => {
		page(fixture('bar.html').replace('<li class="antilia-menu-item" role="none"><a class="antilia-menu-link" '
			+ 'id="menu-item-promote"', '<li class="antilia-menu-item" role="none"><a class="antilia-menu-link" '
			+ 'id="menu-item-more" data-menu-item="more" role="menuitem" tabindex="-1" aria-haspopup="menu" '
			+ 'aria-controls="menu-submenu-more" aria-expanded="false"><span class="antilia-menu-label">More</span></a>'
			+ '<ul class="antilia-menu-submenu" id="menu-submenu-more" role="menu" aria-labelledby="menu-item-more" '
			+ 'hidden=""></ul></li><li class="antilia-menu-item" role="none"><a class="antilia-menu-link" '
			+ 'id="menu-item-promote"'));
		click(item('file'));
		click(item('export'));
		click(item('more'));
		expect(opened('more')).toBe(true);
		expect(opened('file')).toBe(false);
		expect(opened('export')).toBe(false);
	});
});

describe('the keys of a bar along the top', () => {
	beforeEach(() => {
		page(fixture('bar.html'));
		item('home').focus();
	});

	it('move along the bar, round its ends, and to its ends', () => {
		for (const key of ['file', 'promote', 'help', 'home']) {
			expect(press('ArrowRight').defaultPrevented).toBe(true);
			expect(focused()).toBe(key);
		}
		press('ArrowLeft');
		expect(focused()).toBe('help');
		press('Home');
		expect(focused()).toBe('home');
		press('End');
		expect(focused()).toBe('help');
		expect(roving()).toEqual(['help']);
	});

	it('open a submenu at its first item, or at its last, and walk it round', () => {
		press('ArrowRight');
		press('ArrowDown');
		expect(opened('file')).toBe(true);
		expect(focused()).toBe('new');
		press('ArrowDown');
		press('ArrowDown');
		expect(focused()).toBe('export');
		press('ArrowDown');
		expect(focused()).toBe('new');
		press('ArrowUp');
		expect(focused()).toBe('export');
		press('Home');
		expect(focused()).toBe('new');
		press('End');
		expect(focused()).toBe('export');
		expect(roving()).toEqual(['file']);

		press('Escape');
		expect(opened('file')).toBe(false);
		expect(focused()).toBe('file');
		press('ArrowUp');
		expect(opened('file')).toBe(true);
		expect(focused()).toBe('export');
	});

	it('go into a submenu of a submenu and back out of it', () => {
		item('file').focus();
		press('ArrowDown');
		press('End');
		press('ArrowRight');
		expect(opened('export')).toBe(true);
		expect(focused()).toBe('pdf');
		press('ArrowLeft');
		expect(opened('export')).toBe(false);
		expect(opened('file')).toBe(true);
		expect(focused()).toBe('export');
		press('ArrowRight');
		press('Escape');
		expect(focused()).toBe('export');
		expect(opened('file')).toBe(true);
	});

	it('go from a submenu of the bar to the next item of the bar, or to the one before', () => {
		item('file').focus();
		press('ArrowDown');
		press('ArrowRight');
		expect(opened('file')).toBe(false);
		expect(focused()).toBe('promote');
		item('file').focus();
		press('ArrowDown');
		press('ArrowLeft');
		expect(focused()).toBe('home');
		expect(opened('file')).toBe(false);

		// To an item with a submenu, it opens.
		item('promote').focus();
		item('promote').setAttribute('aria-haspopup', 'menu');
		press('ArrowLeft');
		expect(focused()).toBe('file');
		item('file').focus();
		press('ArrowDown');
		item('save').focus();
		press('ArrowLeft');
		expect(focused()).toBe('home');
	});

	it('open the submenu of the item they move to while one of the bar is open, and close it on one without', () => {
		item('file').focus();
		press('ArrowDown');
		item('file').focus();
		press('ArrowRight');
		expect(focused()).toBe('promote');
		expect(opened('file')).toBe(false);
		press('ArrowLeft');
		expect(focused()).toBe('file');
		expect(opened('file')).toBe(false);

		click(item('file'));
		item('file').focus();
		press('ArrowLeft');
		expect(focused()).toBe('home');
		expect(opened('file')).toBe(false);
		click(item('file'));
		item('home').focus();
		press('ArrowRight');
		expect(focused()).toBe('file');
		expect(opened('file')).toBe(true);
	});

	it('go to the next item whose label starts with a letter, round to the start', () => {
		expect(press('h').defaultPrevented).toBe(true);
		expect(focused()).toBe('help');
		press('H');
		expect(focused()).toBe('home');
		expect(press('x').defaultPrevented).toBe(false);
		expect(press('Shift').defaultPrevented).toBe(false);
		expect(press(' ', {}, item('help')).defaultPrevented).toBe(true);
	});

	it('leave Escape alone on the bar with nothing open, and the keys with a modifier', () => {
		expect(press('Escape').defaultPrevented).toBe(false);
		expect(press('ArrowRight', { ctrlKey: true }).defaultPrevented).toBe(false);
		expect(press('ArrowRight', { altKey: true }).defaultPrevented).toBe(false);
		expect(press('ArrowRight', { metaKey: true }).defaultPrevented).toBe(false);
		expect(focused()).toBe('home');
	});

	it('leave a key another listener took, and one on what is in an item', () => {
		const label = item('file').querySelector('.antilia-menu-label')!;
		expect(press('ArrowDown', {}, label).defaultPrevented).toBe(false);
		expect(opened('file')).toBe(false);
		item('file').addEventListener('keydown', (event) => event.preventDefault(), { once: true });
		item('file').focus();
		press('ArrowDown');
		expect(opened('file')).toBe(false);
		const outside = document.createElement('button');
		document.body.append(outside);
		expect(press('ArrowDown', {}, outside).defaultPrevented).toBe(false);
	});

	it('close with Tab the submenus that pop up, the focus going back to the bar', () => {
		item('file').focus();
		press('ArrowDown');
		press('Tab');
		expect(opened('file')).toBe(false);
		expect(focused()).toBe('file');
		press('Tab');
		expect(focused()).toBe('file');
	});

	it('choose with Enter an item without an address, as with Space, and leave Enter to the browser on one with one', () => {
		const chosen = vi.fn();
		item('new').addEventListener('click', chosen);
		item('file').focus();
		press('ArrowDown');
		expect(press('Enter').defaultPrevented).toBe(true);
		expect(chosen).toHaveBeenCalledTimes(1);
		expect(opened('file')).toBe(false);
		item('home').focus();
		expect(press('Enter').defaultPrevented).toBe(false);
	});
});

describe('the keys of a bar down the side whose submenus pop up', () => {
	it('move along the bar with the arrows up and down, and into and out of a submenu across', () => {
		page(sideBar());
		item('home').focus();
		press('ArrowDown');
		expect(focused()).toBe('file');
		press('ArrowRight');
		expect(opened('file')).toBe(true);
		expect(focused()).toBe('new');
		expect(press('ArrowRight').defaultPrevented).toBe(true);
		expect(focused()).toBe('new');
		press('ArrowLeft');
		expect(opened('file')).toBe(false);
		expect(focused()).toBe('file');
		expect(press('ArrowLeft').defaultPrevented).toBe(true);
		expect(press('ArrowUp').defaultPrevented).toBe(true);
		expect(focused()).toBe('home');
	});
});

describe('the keys right to left', () => {
	it('turn round the arrows across', () => {
		page(fixture('bar.html'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl', paddingTop: '' } as CSSStyleDeclaration);
		item('home').focus();
		press('ArrowLeft');
		expect(focused()).toBe('file');
		press('ArrowRight');
		expect(focused()).toBe('home');
	});

	it('turn round the arrows of a tree', () => {
		page(fixture('inline.html'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl' } as CSSStyleDeclaration);
		item('basics').focus();
		press('ArrowRight');
		expect(opened('basics')).toBe(false);
		press('ArrowLeft');
		expect(opened('basics')).toBe(true);
	});
});

describe('the keys of a menu whose submenus open in place', () => {
	beforeEach(() => {
		page(fixture('inline.html'));
		item('guide').focus();
	});

	it('walk the items shown from top to bottom, to the ends, and by letter', () => {
		const order = ['basics', 'intro', 'setup', 'faq', 'about', 'about'];
		for (const key of order) {
			expect(press('ArrowDown').defaultPrevented).toBe(true);
			expect(focused()).toBe(key);
		}
		press('ArrowUp');
		expect(focused()).toBe('faq');
		press('Home');
		expect(focused()).toBe('guide');
		press('ArrowUp');
		expect(focused()).toBe('guide');
		press('End');
		expect(focused()).toBe('about');
		press('q');
		expect(focused()).toBe('faq');
		expect(press('z').defaultPrevented).toBe(false);
		expect(roving()).toEqual(['guide']);
	});

	it('close and open a submenu across, go into it, and back to its item', () => {
		item('intro').focus();
		press('ArrowLeft');
		expect(focused()).toBe('basics');
		press('ArrowLeft');
		expect(opened('basics')).toBe(false);
		press('ArrowDown');
		expect(focused()).toBe('faq');
		press('ArrowUp');
		press('ArrowRight');
		expect(opened('basics')).toBe(true);
		press('ArrowRight');
		expect(focused()).toBe('intro');
		expect(press('ArrowRight').defaultPrevented).toBe(true);
		item('about').focus();
		expect(press('ArrowLeft').defaultPrevented).toBe(true);
		expect(focused()).toBe('about');
		item('guide').focus();
		press('ArrowLeft');
		expect(opened('guide')).toBe(false);
		expect(press('Escape').defaultPrevented).toBe(false);
		press('ArrowRight');
		press('Tab');
		expect(opened('guide')).toBe(true);
	});

	it('leave closed a submenu the user may not open', () => {
		stop!();
		page(fixture('disabled.html'));
		item('tags').focus();
		press('ArrowRight');
		expect(item('tags').getAttribute('aria-expanded')).toBe('false');
	});
});

describe('the pointer', () => {
	beforeEach(() => {
		vi.useFakeTimers();
	});

	it('opens a submenu of the bar once it rests on its item, where the menu opens on hover', () => {
		page(fixture('bar-hover.html'));
		pointer('pointerover', item('file'));
		vi.advanceTimersByTime(REST - 1);
		expect(opened('file')).toBe(false);
		vi.advanceTimersByTime(1);
		expect(opened('file')).toBe(true);

		// A click soon after leaves it open; a later one closes it.
		click(item('file'));
		expect(opened('file')).toBe(true);
		pointer('pointerover', item('promote'));
		vi.advanceTimersByTime(0);
		expect(opened('file')).toBe(false);
		pointer('pointerover', item('file'));
		vi.advanceTimersByTime(REST);
		vi.advanceTimersByTime(GRACE + 1);
		click(item('file'));
		expect(opened('file')).toBe(false);
	});

	it('opens no submenu of the bar on its own, but at once while another is open', () => {
		page(fixture('bar.html'));
		pointer('pointerover', item('file'));
		vi.advanceTimersByTime(REST * 2);
		expect(opened('file')).toBe(false);
		click(item('file'));
		pointer('pointerover', item('home'));
		vi.advanceTimersByTime(0);
		expect(opened('file')).toBe(false);
	});

	it('opens a submenu in a submenu as it rests on its item, and closes it on another, the focus following', () => {
		page(fixture('bar.html'));
		click(item('file'), { detail: 0 });
		pointer('pointerover', item('export'));
		vi.advanceTimersByTime(REST);
		expect(opened('export')).toBe(true);
		expect(focused()).toBe('export');
		pointer('pointerover', item('export'));
		pointer('pointerover', item('save'));
		vi.advanceTimersByTime(REST);
		expect(opened('export')).toBe(false);
		expect(focused()).toBe('save');

		// Moving inside the item it is on changes nothing.
		pointer('pointerover', item('save'), { relatedTarget: item('save').querySelector('span') });
		pointer('pointerover', item('export'), { relatedTarget: item('export').querySelector('span') });
		vi.advanceTimersByTime(REST);
		expect(opened('export')).toBe(false);
	});

	it('closes the submenus of a menu that opens on hover a while after it leaves it', () => {
		page(`${fixture('bar-hover.html')}<p>Away</p>`);
		pointer('pointerover', item('file'));
		vi.advanceTimersByTime(REST);
		pointer('pointerout', item('file'), { relatedTarget: item('new') });
		vi.advanceTimersByTime(AWAY);
		expect(opened('file')).toBe(true);
		pointer('pointerout', item('new'), { relatedTarget: document.querySelector('p') });
		vi.advanceTimersByTime(AWAY - 1);
		expect(opened('file')).toBe(true);
		pointer('pointerover', item('new'));
		vi.advanceTimersByTime(AWAY);
		expect(opened('file')).toBe(true);
		pointer('pointerout', item('new'));
		vi.advanceTimersByTime(AWAY);
		expect(opened('file')).toBe(false);
	});

	it('leaves alone the submenus of a menu that does not open on hover as it leaves it', () => {
		page(fixture('bar.html'));
		click(item('file'));
		pointer('pointerout', item('file'));
		vi.advanceTimersByTime(AWAY);
		expect(opened('file')).toBe(true);
	});

	it('is not a mouse: a finger opens nothing as it passes, nor closes', () => {
		page(fixture('bar-hover.html'));
		pointer('pointerover', item('file'), { pointerType: 'touch' });
		vi.advanceTimersByTime(REST);
		expect(opened('file')).toBe(false);
		click(item('file'));
		pointer('pointerout', item('file'), { pointerType: 'touch' });
		vi.advanceTimersByTime(AWAY);
		expect(opened('file')).toBe(true);
	});

	it('opens nothing over a menu whose submenus open in place, nor outside an item', () => {
		page(fixture('inline.html'));
		pointer('pointerover', item('about'));
		pointer('pointerover', document.querySelector('.antilia-menu-list')!);
		vi.advanceTimersByTime(REST);
		expect(opened('guide')).toBe(true);
		pointer('pointerover', document.body);
	});

	it('does nothing for an item an update took out before it rested on it', () => {
		page(fixture('bar-hover.html'));
		pointer('pointerover', item('file'));
		const file = item('file');
		file.parentElement!.remove();
		vi.advanceTimersByTime(REST);
		expect(file.getAttribute('aria-expanded')).toBe('false');
	});

	it('closes a submenu that pops up as it presses outside the menu', () => {
		page(`${fixture('bar.html')}<p>Away</p>`);
		click(item('file'));
		document.querySelector('.antilia-menu-submenu')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(opened('file')).toBe(true);
		document.querySelector('p')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(opened('file')).toBe(false);
	});
});

describe('the focus', () => {
	it('leaving the menu closes its submenus that pop up, and moving inside it does not', () => {
		page(`${fixture('bar.html')}<button type="button">Other</button>`);
		click(item('file'), { detail: 0 });
		item('save').focus();
		expect(opened('file')).toBe(true);
		document.querySelector('button')!.focus();
		expect(opened('file')).toBe(false);
		expect(document.activeElement).toBe(document.querySelector('button'));
	});

	it('makes the item of the bar it comes to, or the one whose submenu it comes to, the one Tab goes to', () => {
		page(fixture('inline.html'));
		item('setup').focus();
		expect(roving()).toEqual(['guide']);
		item('about').focus();
		expect(roving()).toEqual(['about']);
		expect(item('guide').tabIndex).toBe(-1);
	});
});

describe('an update that writes a menu again', () => {
	it('opens again the submenus that pop up which the user opened, and keeps the item Tab goes to', async () => {
		page(fixture('bar.html'));
		item('file').focus();
		click(item('file'));
		click(item('export'));
		document.querySelector('nav')!.innerHTML = new DOMParser().parseFromString(fixture('bar.html'), 'text/html')
			.querySelector('nav')!.innerHTML;
		await observed();
		expect(markup()).toBe(fixture('nested.html'));
	});

	it('writes again what the user opened in the element itself, which the module watches', async () => {
		page(fixture('bar.html'));
		item('file').focus();
		click(item('file'));
		const nav = document.querySelector('nav')!;
		nav.innerHTML = new DOMParser().parseFromString(fixture('bar.html'), 'text/html').querySelector('nav')!.innerHTML;
		await observed();
		expect(markup()).toBe(fixture('open.html'));

		// Its own changes change nothing more.
		click(item('file'));
		await observed();
		expect(opened('file')).toBe(false);
	});

	it('forgets a submenu the server no longer writes, one it disables, and one inside a closed one', async () => {
		page(fixture('bar.html'));
		click(item('file'));
		click(item('export'));
		const nav = document.querySelector('nav')!;
		const written = new DOMParser().parseFromString(fixture('bar.html'), 'text/html').querySelector('nav')!;
		written.querySelector('[data-menu-item="file"]')!.setAttribute('aria-disabled', 'true');
		nav.innerHTML = written.innerHTML;
		await observed();
		expect(opened('file')).toBe(false);
		expect(opened('export')).toBe(false);

		item('file').removeAttribute('aria-disabled');
		await observed();
		click(item('file'));
		item('export').removeAttribute('aria-controls');
		submenu('file').querySelector('ul')!.remove();
		click(item('file'));
		click(item('file'));
		await observed();
		expect(opened('file')).toBe(true);
	});

	it('keeps closed a submenu in place the user closed, and open one the user opened', async () => {
		page(fixture('inline.html'));
		click(item('basics'));
		const nav = document.querySelector('nav')!;
		nav.innerHTML = new DOMParser().parseFromString(fixture('inline.html'), 'text/html').querySelector('nav')!.innerHTML;
		await observed();
		expect(markup()).toBe(fixture('inline-closed.html'));

		// One the server no longer writes is forgotten.
		nav.querySelector('#sections-submenu-basics')!.remove();
		await observed();
		nav.innerHTML = new DOMParser().parseFromString(fixture('inline.html'), 'text/html').querySelector('nav')!.innerHTML;
		await observed();
		expect(opened('basics')).toBe(true);
	});

	it('keeps the item Tab goes to only while the bar has it', async () => {
		page(fixture('bar.html'));
		item('promote').focus();
		const nav = document.querySelector('nav')!;
		const written = new DOMParser().parseFromString(fixture('bar.html'), 'text/html').querySelector('nav')!;
		nav.innerHTML = written.innerHTML;
		await observed();
		expect(roving()).toEqual(['promote']);
		written.querySelector('[data-menu-item="promote"]')!.parentElement!.remove();
		nav.innerHTML = written.innerHTML;
		await observed();
		expect(roving()).toEqual(['home']);
	});

	it('leaves alone a menu an update took out of the page', async () => {
		page(fixture('bar.html'));
		click(item('file'));
		const nav = document.querySelector('nav')!;
		server.removing.forEach((listener) => listener(document.body));
		server.removing.forEach((listener) => listener(nav));
		nav.querySelector('ul')!.innerHTML = '';
		await observed();
		expect(nav.querySelectorAll('[aria-expanded="true"]')).toHaveLength(0);
		nav.remove();
	});
});

describe('the menus an update brings', () => {
	it('start, those in the element and the one it is in, once', async () => {
		page('<div id="slot"></div>');
		const slot = document.getElementById('slot')!;
		slot.innerHTML = fixture('bar.html');
		server.added.forEach((listener) => listener(slot));
		server.added.forEach((listener) => listener(item('file')));
		click(item('file'));
		document.querySelector('nav')!.innerHTML = new DOMParser().parseFromString(fixture('bar.html'), 'text/html')
			.querySelector('nav')!.innerHTML;
		await observed();
		expect(opened('file')).toBe(true);
	});
});

describe('a submenu that pops up', () => {
	it('opens below its item on a bar along the top, inside the window, as high as the window at most', () => {
		page(fixture('bar.html'));
		measured('file', [150, 100], box(100, 10, 60, 20));
		click(item('file'));
		expect(placed('file')).toEqual([100, 30, 768 - 2 * MARGIN]);
	});

	it('ends under the end of its item where it does not fit after it, and opens above where it fits only there', () => {
		page(fixture('bar.html'));
		measured('file', [150, 100], box(950, 700, 60, 20));
		click(item('file'));
		expect(placed('file')).toEqual([1010 - 150, 600, 768 - 2 * MARGIN]);
	});

	it('right to left starts under the end of its item, and under its start where it does not fit', () => {
		page(fixture('bar.html'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl', paddingTop: '' } as CSSStyleDeclaration);
		measured('file', [150, 100], box(400, 10, 60, 20));
		click(item('file'));
		expect(placed('file')[0]).toBe(460 - 150);
		click(item('file'));
		measured('file', [150, 100], box(20, 10, 60, 20));
		click(item('file'));
		expect(placed('file')[0]).toBe(20);
	});

	it('in a submenu opens beside its item, after it, or before it where only that fits, its first item level', () => {
		page(fixture('bar.html'));
		click(item('file'));
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'ltr', paddingTop: '5px' } as CSSStyleDeclaration);
		measured('export', [150, 80], box(100, 60, 120, 20));
		click(item('export'));
		expect(placed('export')).toEqual([220, 55, 768 - 2 * MARGIN]);
		click(item('export'));
		measured('export', [150, 80], box(850, 60, 120, 20));
		click(item('export'));
		expect(placed('export')[0]).toBe(700);
	});

	it('right to left in a submenu opens before its item in the reading, on its left', () => {
		page(sideBar());
		vi.spyOn(window, 'getComputedStyle').mockReturnValue({ direction: 'rtl', paddingTop: 'none' } as CSSStyleDeclaration);
		measured('file', [150, 80], box(500, 60, 120, 20));
		click(item('file'));
		expect(placed('file')).toEqual([350, 60, 768 - 2 * MARGIN]);
		click(item('file'));
		measured('file', [150, 80], box(50, 60, 120, 20));
		click(item('file'));
		expect(placed('file')[0]).toBe(170);
	});

	it('stays inside the window, by its margin, even taller than it', () => {
		page(fixture('bar.html'));
		measured('file', [150, 2000], box(-50, -40, 60, 20));
		click(item('file'));
		expect(placed('file').slice(0, 2)).toEqual([MARGIN, MARGIN]);
	});

	it('inside an element that places it other than the window lands where it should all the same', () => {
		page(fixture('bar.html'));
		measured('file', [150, 100], box(100, 10, 60, 20));
		vi.spyOn(submenu('file'), 'getBoundingClientRect').mockImplementation(() => {
			const style = submenu('file').style;
			return box(parseFloat(style.getPropertyValue('--antilia-menu-x')) + 30,
				parseFloat(style.getPropertyValue('--antilia-menu-y')) + 20, 150, 100);
		});
		click(item('file'));
		expect(placed('file').slice(0, 2)).toEqual([70, 10]);
	});

	it('is placed again as the page scrolls or the window changes size, once a frame, but for its own scroll', () => {
		const frames: FrameRequestCallback[] = [];
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
		const cancelled = vi.spyOn(window, 'cancelAnimationFrame');
		page(fixture('bar.html'));
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(0);

		measured('file', [150, 100], box(100, 10, 60, 20));
		click(item('file'));
		vi.spyOn(item('file'), 'getBoundingClientRect').mockReturnValue(box(100, 50, 60, 20));
		window.dispatchEvent(new Event('scroll'));
		window.dispatchEvent(new Event('resize'));
		expect(frames).toHaveLength(2);
		expect(cancelled).toHaveBeenCalled();
		frames.at(-1)!(0);
		expect(placed('file')[1]).toBe(70);

		submenu('file').dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(2);

		// A menu taken out of the page is no longer followed.
		const nav = document.querySelector('nav')!;
		nav.remove();
		window.dispatchEvent(new Event('scroll'));
		frames.at(-1)!(0);
		window.dispatchEvent(new Event('scroll'));
		expect(frames).toHaveLength(3);
	});

	it('is followed no more once the last one closes', () => {
		const frames: FrameRequestCallback[] = [];
		vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => frames.push(callback));
		page(fixture('bar.html'));
		click(item('file'));
		click(item('file'));
		window.dispatchEvent(new Event('resize'));
		expect(frames).toHaveLength(0);
	});
});
