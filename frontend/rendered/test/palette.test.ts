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

import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Adapter, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startPalettes as exported } from '../src/index.js';
import { insertAt, moveBy, paletteMatchers, startPalettes } from '../src/palette.js';
import palette from '../contract/palette.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/palette/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = palette as unknown as Contract;

let stop: Unsubscribe | undefined;

/** Puts the fixture into a form in the page and starts the palettes. */
function page(name: string, adapter: Adapter = noServer): HTMLElement {
	document.body.innerHTML = `<form>${FIXTURES[`../contract/palette/${name}`]}</form>`;
	stop = startPalettes(adapter);
	return document.querySelector<HTMLElement>('[data-antilia-palette]')!;
}

function select(): HTMLSelectElement {
	return document.querySelector('select')!;
}

/** @returns the values the select posts, in their order */
function posted(): string[] {
	return Array.from(select().selectedOptions, (option) => option.value);
}

/** @returns the texts of a list's items */
function texts(side: 'available' | 'selected'): string[] {
	return Array.from(document.querySelectorAll(`.antilia-palette-${side} li`), (item) =>
		item.querySelector('.antilia-palette-text')!.textContent!);
}

function item(side: 'available' | 'selected', text: string): HTMLElement {
	return Array.from(document.querySelectorAll<HTMLElement>(`.antilia-palette-${side} li`))
		.find((each) => each.querySelector('.antilia-palette-text')!.textContent === text)!;
}

function list(side: 'available' | 'selected'): HTMLElement {
	return document.querySelector<HTMLElement>(`.antilia-palette-${side} ul`)!;
}

function button(name: string): HTMLButtonElement {
	return document.querySelector<HTMLButtonElement>(`button.antilia-palette-${name}`)!;
}

function click(element: Element, init: MouseEventInit = {}): void {
	element.dispatchEvent(new MouseEvent('click', { bubbles: true, ...init }));
}

function key(element: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Sends a pointer's event, of pointer 1 unless told otherwise. */
function pointer(type: string, at: EventTarget, clientX: number, clientY: number, init: MouseEventInit = {}): Event {
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY, ...init });
	Object.defineProperty(event, 'pointerId', { value: 1 });
	at.dispatchEvent(event);
	return event;
}

/** Lays the palette out: the available side at the left, the chosen at the right, each item 10 pixels high. */
function place(): void {
	const rect = (left: number, top: number, width: number, height: number): DOMRect =>
		({ left, top, width, height, right: left + width, bottom: top + height, x: left, y: top, toJSON: () => ({}) });
	for (const [side, left] of [['available', 0], ['selected', 200]] as const) {
		const box = document.querySelector<HTMLElement>(`.antilia-palette-${side}`)!;
		box.getBoundingClientRect = () => rect(left, 0, 150, 100);
		Array.from(list(side).children).forEach((each, index) => {
			(each as HTMLElement).getBoundingClientRect = () => rect(left, index * 10, 150, 10);
		});
	}
}

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
});

describe('the palettes', () => {
	it('are started from the package, once for a document, their selects out of the keyboard\'s way', () => {
		expect(exported).toBe(startPalettes);
		page('any-order.html');
		expect(startPalettes(noServer)).toBe(stop);
		expect(select().tabIndex).toBe(-1);
	});

	it('ready those an update of the page puts in', () => {
		let added: ((element: Element) => void) | undefined;
		const adapter: Adapter = { ...noServer, onNodeAdded: (listener) => {
			added = listener;
			return () => undefined;
		} };
		page('empty.html', adapter);
		const root = document.querySelector('[data-antilia-palette]')!;
		const fresh = root.cloneNode(true) as HTMLElement;
		fresh.querySelector('select')!.removeAttribute('tabindex');
		root.replaceWith(fresh);
		added!(fresh);
		expect(fresh.querySelector('select')!.tabIndex).toBe(-1);
		added!(document.body);
	});

	it('highlight an item clicked, toggle one with ctrl and take a range with shift', () => {
		page('any-order.html');
		click(item('available', 'Red'));
		expect(item('available', 'Red').getAttribute('aria-selected')).toBe('true');
		expect(item('available', 'Red').classList.contains('antilia-palette-active')).toBe(true);
		expect(list('available').getAttribute('aria-activedescendant')).toBe(item('available', 'Red').id);
		expect(button('add').disabled).toBe(false);
		click(item('available', 'Yellow'), { shiftKey: true });
		expect(Array.from(list('available').querySelectorAll('[aria-selected="true"]'), (each) => each.textContent))
			.toEqual(['Red', 'Blue <&>', 'Yellow']);
		click(item('available', 'Blue <&>'), { ctrlKey: true });
		expect(item('available', 'Blue <&>').getAttribute('aria-selected')).toBe('false');
		click(item('available', 'Blue <&>'), { metaKey: true });
		expect(item('available', 'Blue <&>').getAttribute('aria-selected')).toBe('true');
	});

	it('move the highlighted ones by the buttons, and tell the form', () => {
		const root = page('any-order.html');
		const changed = vi.fn();
		root.addEventListener('change', changed);
		click(item('available', 'Red'));
		click(button('add'));
		expect(posted()).toEqual(['red', 'green']);
		expect(texts('selected')).toEqual(['Red', 'Green']);
		expect(item('selected', 'Red').getAttribute('aria-selected')).toBe('true');
		expect(changed).toHaveBeenCalledOnce();
		click(button('remove'));
		expect(posted()).toEqual(['green']);
		click(button('add-all'));
		expect(posted()).toEqual(['red', 'green', 'blue', 'yellow']);
		expect(texts('available')).toEqual(['Black']);
		expect(button('add-all').disabled).toBe(true);
		click(button('remove-all'));
		expect(posted()).toEqual([]);
		expect(document.querySelector('.antilia-palette-selected .antilia-palette-empty')!.hasAttribute('hidden')).toBe(false);
		click(button('remove-all'));
		expect(changed).toHaveBeenCalledTimes(4);
	});

	it('move one double clicked, but not a disabled one', () => {
		page('any-order.html');
		item('selected', 'Green').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(posted()).toEqual([]);
		item('available', 'Black').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(posted()).toEqual([]);
		expect(item('available', 'Black').getAttribute('aria-disabled')).toBe('true');
		expect(item('available', 'Black').hasAttribute('draggable')).toBe(false);
		list('available').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
	});

	it('are worked by the keyboard', () => {
		page('any-order.html');
		const available = list('available');
		key(available, 'ArrowDown');
		expect(item('available', 'Red').getAttribute('aria-selected')).toBe('true');
		key(available, 'ArrowDown', { shiftKey: true });
		expect(item('available', 'Blue <&>').getAttribute('aria-selected')).toBe('true');
		expect(item('available', 'Red').getAttribute('aria-selected')).toBe('true');
		key(available, ' ');
		expect(item('available', 'Blue <&>').getAttribute('aria-selected')).toBe('false');
		key(available, 'End');
		expect(item('available', 'Black').getAttribute('aria-selected')).toBe('true');
		key(available, 'Home');
		key(available, 'ArrowUp');
		expect(item('available', 'Red').getAttribute('aria-selected')).toBe('true');
		expect(key(available, 'ArrowLeft').defaultPrevented).toBe(false);
		key(available, 'ArrowRight');
		expect(posted()).toEqual(['red', 'green']);
		key(list('selected'), 'Enter');
		expect(posted()).toEqual(['green']);
		key(available, 'a', { ctrlKey: true });
		expect(list('available').querySelectorAll('[aria-selected="false"]')).toHaveLength(0);
		expect(key(available, 'a').defaultPrevented).toBe(false);
		expect(key(available, 'x').defaultPrevented).toBe(false);
		key(available, 'Enter');
		expect(posted()).toEqual(['red', 'green', 'blue', 'yellow']);
		key(list('selected'), 'ArrowLeft');
		expect(posted()).toEqual(['green']);
	});

	it('keep the order of the chosen ones, which the select posts, moved up and down', () => {
		page('ordered.html');
		expect(posted()).toEqual(['yellow', 'red']);
		click(item('available', 'Green'));
		click(button('add'));
		expect(posted()).toEqual(['yellow', 'red', 'green']);
		expect(Array.from(select().options, (option) => option.value).slice(0, 3)).toEqual(['yellow', 'red', 'green']);
		expect(item('selected', 'Green').querySelector('.antilia-palette-number')!.textContent).toBe('3.');
		expect(button('down').disabled).toBe(true);
		click(button('up'));
		expect(posted()).toEqual(['yellow', 'green', 'red']);
		key(list('selected'), 'ArrowUp', { altKey: true });
		expect(posted()).toEqual(['green', 'yellow', 'red']);
		expect(button('up').disabled).toBe(true);
		click(button('down'));
		expect(posted()).toEqual(['yellow', 'green', 'red']);
		expect(checkFixture(CONTRACT, 'ordered', document.querySelector('form')!.innerHTML.replace(/ tabindex="-1"/, '')))
			.toEqual([]);
	});

	it('do not reorder a palette whose order does not matter', () => {
		page('any-order.html');
		click(button('add-all'));
		click(item('selected', 'Yellow'));
		key(list('selected'), 'ArrowUp', { altKey: true });
		expect(posted()).toEqual(['red', 'green', 'blue', 'yellow']);
		expect(document.querySelector('button.antilia-palette-up')).toBeNull();
	});

	it('filter the available ones, underlining what matched', () => {
		page('filtered.html');
		const filter = document.querySelector<HTMLInputElement>('input.antilia-palette-filter')!;
		filter.value = 's g';
		filter.dispatchEvent(new Event('input', { bubbles: true }));
		expect(texts('available')).toEqual(['South Georgia']);
		expect(Array.from(item('available', 'South Georgia').querySelectorAll('.antilia-palette-match'), (each) =>
			each.textContent)).toEqual(['S', 'G']);
		filter.value = 'zz';
		filter.dispatchEvent(new Event('input', { bubbles: true }));
		expect(texts('available')).toEqual([]);
		expect(document.querySelector('.antilia-palette-available .antilia-palette-empty')!.hasAttribute('hidden')).toBe(false);
		filter.value = '';
		filter.dispatchEvent(new Event('input', { bubbles: true }));
		expect(texts('available')).toHaveLength(9);
	});

	it('match as named, anywhere for a name they do not know', () => {
		expect(paletteMatchers.start('Spain', 'sp')).toEqual([[0, 2]]);
		expect(paletteMatchers.start('Spain', 'ai')).toBeNull();
		expect(paletteMatchers.anywhere('Spain', 'AI')).toEqual([[2, 4]]);
		expect(paletteMatchers.anywhere('Spain', 'x')).toBeNull();
		expect(paletteMatchers.end('Spain', 'in')).toEqual([[3, 5]]);
		expect(paletteMatchers.end('Spain', 'sp')).toBeNull();
		expect(paletteMatchers.words('South Georgia', 'geo')).toEqual([[6, 9]]);
		expect(paletteMatchers.words('South Georgia', 'g s')).toBeNull();
		const root = page('filtered.html');
		root.setAttribute('data-match', 'toString');
		const filter = document.querySelector<HTMLInputElement>('input.antilia-palette-filter')!;
		filter.value = 'ana';
		filter.dispatchEvent(new Event('input', { bubbles: true }));
		expect(texts('available')).toEqual(['Panama']);
		paletteMatchers.initials = (label, text) => (label.startsWith(text) ? [[0, text.length], [99, 100], [1, 0]] : null);
		root.setAttribute('data-match', 'initials');
		filter.value = 'Po';
		filter.dispatchEvent(new Event('input', { bubbles: true }));
		delete paletteMatchers.initials;
		expect(texts('available')).toEqual(['Portugal', 'Poland']);
	});

	it('draw a page of items at a time, the next as a list is scrolled to its end', () => {
		page('paged.html');
		expect(texts('available')).toHaveLength(4);
		list('available').dispatchEvent(new Event('scroll'));
		expect(texts('available')).toHaveLength(8);
		list('available').dispatchEvent(new Event('scroll'));
		list('available').dispatchEvent(new Event('scroll'));
		expect(texts('available')).toHaveLength(9);
		key(list('available'), 'End');
		click(button('add'));
		expect(texts('available')).toHaveLength(8);
	});

	it('take nothing from the user while disabled', () => {
		page('disabled.html');
		click(item('available', 'Red'));
		click(button('add-all'));
		key(list('available'), 'Enter');
		expect(item('available', 'Red').getAttribute('aria-selected')).toBe('false');
		expect(posted()).toEqual(['green']);
	});

	it('draw the select again as its form is reset', async () => {
		vi.useFakeTimers();
		try {
			page('any-order.html');
			click(button('add-all'));
			document.querySelector('form')!.reset();
			vi.runAllTimers();
			expect(texts('selected')).toEqual(['Green']);
			document.dispatchEvent(new Event('reset'));
		} finally {
			vi.useRealTimers();
		}
	});

	it('move the dragged ones to the other list, or to their place among the chosen ones', async () => {
		const root = page('ordered.html');
		place();
		pointer('pointerdown', item('available', 'Green'), 50, 15);
		pointer('pointermove', document, 51, 16);
		expect(root.classList.contains('antilia-palette-dragging')).toBe(false);
		pointer('pointermove', document, 260, 2);
		expect(root.classList.contains('antilia-palette-dragging')).toBe(true);
		const ghost = root.querySelector<HTMLElement>('.antilia-palette-ghost')!;
		expect(ghost.textContent).toBe('Green');
		expect(ghost.style.transform).toBe('translate(272px, 10px)');
		expect(list('selected').firstElementChild!.classList.contains('antilia-palette-marker')).toBe(true);
		expect(list('selected').closest('.antilia-palette-side')!.classList.contains('antilia-palette-over')).toBe(true);
		pointer('pointerup', document, 260, 2);
		expect(posted()).toEqual(['green', 'yellow', 'red']);
		expect(root.classList.contains('antilia-palette-dragging')).toBe(false);
		expect(root.querySelector('.antilia-palette-ghost, .antilia-palette-marker')).toBeNull();
		click(item('selected', 'Yellow'));
		expect(item('selected', 'Yellow').getAttribute('aria-selected')).toBe('false');

		place();
		pointer('pointerdown', item('selected', 'Green'), 260, 5);
		pointer('pointermove', document, 260, 95);
		pointer('pointerup', document, 260, 95);
		expect(posted()).toEqual(['yellow', 'red', 'green']);

		await new Promise((resolve) => setTimeout(resolve));
		place();
		click(item('selected', 'Yellow'));
		click(item('selected', 'Red'), { ctrlKey: true });
		pointer('pointerdown', item('selected', 'Red'), 260, 15);
		pointer('pointermove', document, 50, 50);
		expect(root.querySelector('.antilia-palette-ghost')!.textContent).toBe('Yellow, Red');
		pointer('pointerup', document, 50, 50);
		expect(posted()).toEqual(['green']);
	});

	it('leave the items where they are for a drag that does not start, ends nowhere or is cancelled', () => {
		const root = page('ordered.html');
		place();
		pointer('pointerdown', item('available', 'Black'), 50, 45);
		expect(pointer('pointermove', document, 260, 5).defaultPrevented).toBe(false);
		pointer('pointerdown', list('available'), 50, 45);
		pointer('pointerdown', item('available', 'Green'), 50, 15, { button: 2 });
		pointer('pointermove', document, 260, 5);
		pointer('pointerdown', item('available', 'Green'), 50, 15);
		pointer('pointerup', document, 50, 15);
		expect(posted()).toEqual(['yellow', 'red']);
		pointer('pointerdown', item('available', 'Green'), 50, 15);
		pointer('pointermove', document, 50, 900);
		pointer('pointerup', document, 50, 900);
		expect(posted()).toEqual(['yellow', 'red']);
		pointer('pointerdown', item('available', 'Green'), 50, 15);
		pointer('pointermove', document, 260, 5);
		pointer('pointercancel', document, 260, 5);
		pointer('pointerup', document, 260, 5);
		expect(posted()).toEqual(['yellow', 'red']);
		expect(root.classList.contains('antilia-palette-dragging')).toBe(false);
	});

	it('do not drop into the same list of a palette whose order does not matter', () => {
		page('any-order.html');
		place();
		pointer('pointerdown', item('selected', 'Green'), 260, 5);
		pointer('pointermove', document, 260, 15);
		expect(list('selected').closest('.antilia-palette-side')!.classList.contains('antilia-palette-over')).toBe(false);
		expect(list('selected').querySelector('.antilia-palette-marker')).toBeNull();
		pointer('pointerup', document, 260, 15);
		expect(posted()).toEqual(['green']);
	});
});

describe('the order of the chosen ones', () => {
	it('moves the moved ones a place, those at an end staying', () => {
		expect(moveBy(['a', 'b', 'c'], new Set(['b', 'c']), false)).toEqual(['b', 'c', 'a']);
		expect(moveBy(['a', 'b', 'c'], new Set(['a']), false)).toEqual(['a', 'b', 'c']);
		expect(moveBy(['a', 'b', 'c'], new Set(['a']), true)).toEqual(['b', 'a', 'c']);
	});

	it('puts the moved ones in at an index of the others', () => {
		expect(insertAt(['a', 'b', 'c'], ['c'], 0)).toEqual(['c', 'a', 'b']);
		expect(insertAt(['a', 'b'], ['x'], 9)).toEqual(['a', 'b', 'x']);
		expect(insertAt(['a', 'b'], ['x'], -1)).toEqual(['x', 'a', 'b']);
	});
});
