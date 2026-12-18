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

import { type Adapter, type Call, type CallPhase, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startDropdowns } from '../src/dropdown.js';
import { startDropdowns as exported } from '../src/index.js';
import { installBrowser } from './browser.js';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/dropdown/*.html',
	{ query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = import.meta.glob<Contract>('../contract/dropdown.json', { import: 'default', eager: true })[
	'../contract/dropdown.json'];

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/dropdown/${name}`];
}

/** @returns the markup as the page serializes it */
function serialized(html: string): string {
	const template = document.createElement('template');
	template.innerHTML = html;
	return template.innerHTML;
}

/** @returns the page's markup without the places the module gives the lists through the CSSOM */
function unplaced(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	for (const element of body.querySelectorAll('.antilia-dropdown-menu, .antilia-dropdown-list')) {
		element.removeAttribute('style');
	}
	return body.innerHTML;
}

/** @returns what in the page breaks the contract's state */
function check(state: string): string[] {
	return checkFixture(CONTRACT, state, unplaced());
}

/** An adapter that records its listeners. */
function fake() {
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const stops = vi.fn();
	const adapter: Adapter = {
		...noServer,
		onNodeAdded: (listener) => {
			added.push(listener);
			return stops;
		},
		onNodeRemoving: (listener) => {
			removing.push(listener);
			return stops;
		},
		onCall: (listener) => {
			calls.push(listener);
			return stops;
		}
	};
	/** Tells the module of a moment of the call. */
	const call = (made: Call, phase: CallPhase) => calls.forEach((each) => each(made, phase));
	return { adapter, added, removing, call, stops };
}

let uninstall: () => void;
let stop: Unsubscribe | undefined;

/** Puts the fixture into the page and starts the drop-downs with the adapter. */
function page(name: string, adapter: Adapter = noServer): void {
	document.body.innerHTML = fixture(name);
	stop = startDropdowns(adapter);
}

/** The part of the page's drop-down. */
function part<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
	return root.querySelector<T>(selector)!;
}

const host = (): HTMLElement => part('[data-antilia-dropdown]');
const select = (): HTMLSelectElement => part<HTMLSelectElement>('select.antilia-dropdown-native');
const toggle = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-dropdown-toggle');
const menu = (): HTMLElement => part('.antilia-dropdown-menu');
const list = (): HTMLElement => part('.antilia-dropdown-list');
const filter = (): HTMLInputElement => part<HTMLInputElement>('.antilia-dropdown-filter');
const option = (index: number): HTMLElement => part(`[role="option"][data-index="${index}"]`);
const active = (): string | null => part('.antilia-dropdown-active')?.textContent ?? null;

/** Presses the key on the element. */
function key(element: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Types the text into the filter, as the user does. */
function type(text: string): void {
	filter().value = text;
	filter().dispatchEvent(new Event('input', { bubbles: true }));
}

/** Records the input and change events of the <select>. */
function events(): string[] {
	const heard: string[] = [];
	for (const name of ['input', 'change']) {
		select().addEventListener(name, (event) => heard.push(`${event.type}:${(event.target as HTMLSelectElement).value}`));
	}
	return heard;
}

/** Lets the updates' observers run. */
async function observed(): Promise<void> {
	await Promise.resolve();
	await Promise.resolve();
}

beforeEach(() => {
	uninstall = installBrowser();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	uninstall();
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the drop-downs, as they start', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startDropdowns);
	});

	it('keep the <select> out of sight and of the keyboard, and are otherwise as the server wrote them', () => {
		page('closed.html');

		expect(select().getAttribute('tabindex')).toBe('-1');
		expect(select().getAttribute('aria-hidden')).toBe('true');
		select().removeAttribute('tabindex');
		select().removeAttribute('aria-hidden');
		expect(document.body.innerHTML).toBe(serialized(fixture('closed.html')));
	});

	it('keep each state the server writes', () => {
		for (const [name, state] of [['closed.html', 'closed'], ['closed-groups.html', 'closed'],
			['placeholder.html', 'placeholder'], ['placeholder-none-text.html', 'placeholder'], ['several.html', 'several'],
			['several-disabled-option.html', 'several'],
			['disabled.html', 'disabled']]) {
			page(name);
			expect(check(state), name).toEqual([]);
			stop!();
		}
	});

	it('give the button and the list the name of a <label> with an id, by its id', () => {
		document.body.innerHTML = `<label id="sauce-label" for="sauce-control">Sauce</label>${fixture('closed.html')}`;
		stop = startDropdowns(noServer);

		expect(toggle().getAttribute('aria-labelledby')).toBe('sauce-label');
		expect(list().getAttribute('aria-labelledby')).toBe('sauce-label');
	});

	it('give them the text of a <label> around them, without the drop-down\'s', () => {
		document.body.innerHTML = `<label> Your  sauce ${fixture('closed.html')}</label>`;
		stop = startDropdowns(noServer);

		expect(toggle().getAttribute('aria-label')).toBe('Your sauce');
		expect(list().getAttribute('aria-label')).toBe('Your sauce');
	});

	it('start a document once, and stop it once', () => {
		const { adapter, stops } = fake();
		document.body.innerHTML = fixture('closed.html');
		const first = startDropdowns(adapter);
		expect(startDropdowns(adapter)).toBe(first);

		first();
		first();
		expect(stops).toHaveBeenCalledTimes(3);
		toggle().click();
		expect(menu().hidden).toBe(true);

		stop = startDropdowns(adapter);
		expect(stop).not.toBe(first);
		toggle().click();
		expect(menu().hidden).toBe(false);
	});

	it('start the document they are given', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('closed.html');
		const stopOther = startDropdowns(noServer, other);

		expect(other.querySelector('select')!.getAttribute('aria-hidden')).toBe('true');
		other.querySelector<HTMLButtonElement>('.antilia-dropdown-toggle')!.click();
		expect(other.querySelector<HTMLElement>('.antilia-dropdown-menu')!.hidden).toBe(false);
		stopOther();
	});
});

describe('the pointer', () => {
	it('opens the list by the button, at the chosen option, as the contract\'s open state', () => {
		page('closed.html');

		toggle().click();

		expect(unplaced()).toBe(serialized(fixture('open.html')));
		expect(check('open')).toEqual([]);
		expect(menu().matches(':popover-open')).toBe(true);
		expect(document.activeElement).toBe(list());
		expect(menu().style.getPropertyValue('min-width')).toBe('0px');
		expect(menu().style.getPropertyValue('left')).toBe('8px');
		expect(menu().style.getPropertyValue('top')).toBe('4px');
	});

	it('closes it by the button, the focus on the button, and takes the list\'s place away', () => {
		page('closed.html');
		toggle().click();

		toggle().click();

		expect(check('closed')).toEqual([]);
		expect(menu().matches(':popover-open')).toBe(false);
		expect(menu().hasAttribute('style')).toBe(false);
		expect(document.activeElement).toBe(toggle());
	});

	it('chooses an option: the <select> takes it and tells it, the button shows it, the list closes', () => {
		page('closed.html');
		const heard = events();
		toggle().click();

		option(2).click();

		expect(select().value).toBe('Cream "fresca"');
		expect(heard).toEqual(['input:Cream "fresca"', 'change:Cream "fresca"']);
		expect(part('.antilia-dropdown-toggle > .antilia-dropdown-value').textContent).toBe('Cream "fresca"');
		expect(toggle().title).toBe('Cream "fresca"');
		expect(option(2).getAttribute('aria-selected')).toBe('true');
		expect(option(1).getAttribute('aria-selected')).toBe('false');
		expect(check('closed')).toEqual([]);
		expect(document.activeElement).toBe(toggle());
	});

	it('shows the placeholder for the option of no choice, whatever its text, and its text in the list', () => {
		page('placeholder-none-text.html');
		const placeholder = '.antilia-dropdown-toggle > .antilia-dropdown-placeholder';
		expect(part(placeholder).textContent).toBe('Choose One');
		expect(toggle().hasAttribute('title')).toBe(false);
		expect(check('placeholder')).toEqual([]);

		toggle().click();
		option(2).click();
		expect(select().value).toBe('S');
		expect(part('.antilia-dropdown-toggle > .antilia-dropdown-value').textContent).toBe('S');
		expect(toggle().title).toBe('S');

		toggle().click();
		option(0).click();
		expect(select().value).toBe('');
		expect(part(placeholder).textContent).toBe('Choose One');
		expect(toggle().hasAttribute('title')).toBe(false);
		expect(option(0).textContent).toBe('Choose One');
		expect(check('placeholder')).toEqual([]);
	});

	it('tells nothing when the option chosen is the chosen one, nor for an option of a closed list', () => {
		page('closed.html');
		const heard = events();
		option(2).click();
		toggle().click();
		option(1).click();

		expect(heard).toEqual([]);
		expect(menu().hidden).toBe(true);
	});

	it('makes the option it rests on the active one, of those it can choose', () => {
		page('closed.html');
		select().options[0].disabled = true;
		toggle().click();

		option(2).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(active()).toBe('Cream "fresca"');
		option(0).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(active()).toBe('Cream "fresca"');
		option(2).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(list().getAttribute('aria-activedescendant')).toBe('sauce-control-option-2');
	});

	it('keeps the focus in the list while an option is pressed, not in the filter', () => {
		page('placeholder.html');
		toggle().click();

		const pressed = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		option(3).dispatchEvent(pressed);
		const typing = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		filter().dispatchEvent(typing);
		const outside = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		document.body.dispatchEvent(outside);

		expect(pressed.defaultPrevented).toBe(true);
		expect(typing.defaultPrevented).toBe(false);
		expect(outside.defaultPrevented).toBe(false);
	});

	it('closes the list by a press outside the drop-down, not inside it', () => {
		page('closed.html');
		document.body.insertAdjacentHTML('beforeend', '<p>Outside</p>');
		toggle().click();

		option(0).dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(menu().hidden).toBe(false);
		part('p').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(menu().hidden).toBe(true);
		expect(document.activeElement).not.toBe(toggle());
	});

	it('opens one list at a time', () => {
		document.body.innerHTML = fixture('closed.html') + fixture('placeholder.html');
		stop = startDropdowns(noServer);
		const [sauce, size] = Array.from(document.querySelectorAll<HTMLButtonElement>('.antilia-dropdown-toggle'));

		sauce.click();
		size.click();

		expect(document.querySelectorAll('.antilia-dropdown-open')).toHaveLength(1);
		expect(size.getAttribute('aria-expanded')).toBe('true');
		expect(sauce.getAttribute('aria-expanded')).toBe('false');
	});

	it('does nothing on a disabled drop-down', () => {
		page('disabled.html');

		toggle().click();
		key(toggle(), 'ArrowDown');

		expect(check('disabled')).toEqual([]);
		expect(menu().hidden).toBe(true);
	});

	it('keeps a <label>\'s click from the <select>, and gives the button the focus the <label> gives it', () => {
		document.body.innerHTML = `<label for="sauce-control">Sauce</label>${fixture('closed.html')}`;
		stop = startDropdowns(noServer);

		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		select().dispatchEvent(click);
		select().focus();

		expect(click.defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(toggle());
	});
});

describe('the keys', () => {
	it('open the list by ArrowDown or ArrowUp on the button, at the chosen option', () => {
		page('closed.html');

		expect(key(toggle(), 'ArrowDown').defaultPrevented).toBe(true);
		expect(active()).toBe('Pesto');
		key(list(), 'Escape');
		key(toggle(), 'ArrowUp');
		expect(active()).toBe('Pesto');
	});

	it('open it at the first option by ArrowDown, at the last by ArrowUp, when none is chosen', () => {
		page('closed.html');
		select().selectedIndex = -1;

		key(toggle(), 'ArrowDown');
		expect(active()).toBe('Tomato & <basil>');
		key(list(), 'Escape');
		key(toggle(), 'ArrowUp');
		expect(active()).toBe('Cream "fresca"');
	});

	it('move the active option by the arrows, the pages, Home and End, within the list', () => {
		page('placeholder.html');
		key(toggle(), 'ArrowDown');
		filter().blur();
		list().focus();

		key(list(), 'ArrowDown');
		expect(active()).toBe('XS');
		key(list(), 'PageDown');
		expect(active()).toBe('XXXL');
		key(list(), 'ArrowDown');
		expect(active()).toBe('XXXL');
		key(list(), 'PageUp');
		expect(active()).toBe('');
		key(list(), 'ArrowUp');
		expect(active()).toBe('');
		key(list(), 'End');
		expect(active()).toBe('XXXL');
		key(list(), 'Home');
		expect(active()).toBe('');
	});

	it('choose the active option by Enter or Space, which close the list', () => {
		page('closed.html');
		const heard = events();
		key(toggle(), 'ArrowDown');

		key(list(), 'ArrowDown');
		key(list(), 'Enter');
		expect(select().value).toBe('Cream "fresca"');
		expect(menu().hidden).toBe(true);
		key(toggle(), 'ArrowDown');
		key(list(), 'Home');
		key(list(), ' ');
		expect(select().selectedIndex).toBe(0);
		expect(heard).toEqual(['input:Cream "fresca"', 'change:Cream "fresca"', 'input:Tomato & <basil>',
			'change:Tomato & <basil>']);
	});

	it('close the list by Escape and Alt+ArrowUp, the focus on the button, and by Tab, the focus going on', () => {
		page('closed.html');

		key(toggle(), 'ArrowDown');
		key(list(), 'Escape');
		expect(menu().hidden).toBe(true);
		expect(document.activeElement).toBe(toggle());
		key(toggle(), 'ArrowDown');
		key(list(), 'ArrowUp', { altKey: true });
		expect(menu().hidden).toBe(true);
		expect(active()).toBeNull();
		key(toggle(), 'ArrowDown');
		const tab = key(list(), 'Tab');
		expect(tab.defaultPrevented).toBe(false);
		expect(menu().hidden).toBe(true);
		expect(document.activeElement).toBe(toggle());
	});

	it('search the options by what is typed, as it is typed, on the button and in the list', () => {
		vi.useFakeTimers();
		page('closed.html');

		key(toggle(), 'c');
		expect(menu().hidden).toBe(false);
		expect(active()).toBe('Cream "fresca"');
		vi.advanceTimersByTime(700);
		key(list(), 'p');
		expect(active()).toBe('Pesto');
		key(list(), 'e');
		expect(active()).toBe('Pesto');
		vi.advanceTimersByTime(700);
		key(list(), 'x');
		expect(active()).toBe('Pesto');
	});

	it('go round the options that start with a letter typed again and again', () => {
		vi.useFakeTimers();
		document.body.innerHTML = fixture('closed-groups.html');
		stop = startDropdowns(noServer);

		key(toggle(), 'w');
		expect(active()).toBe('Water');
		key(list(), 'w');
		expect(active()).toBe('White wine');
		key(list(), 'w');
		expect(active()).toBe('Water');
		vi.advanceTimersByTime(700);
		key(list(), 'r');
		key(list(), 'e');
		expect(active()).toBe('Red wine');
	});

	it('open the list at its first option by a letter on a button whose list has no match', () => {
		page('closed.html');

		key(toggle(), 'z');
		expect(menu().hidden).toBe(false);
		expect(active()).toBe('Pesto');
	});

	it('type a letter on the button into the filter of a long list: the contract\'s filtered state', () => {
		page('placeholder.html');

		key(toggle(), 'x');

		expect(filter().value).toBe('x');
		expect(document.activeElement).toBe(filter());
		expect(unplaced()).toBe(serialized(fixture('filtered.html')));
		expect(check('filtered')).toEqual([]);
	});

	it('leave keys that are no letters, and shortcuts, to the browser', () => {
		page('closed.html');

		for (const [name, init] of [['Shift', {}], ['c', { ctrlKey: true }], ['c', { metaKey: true }],
			['c', { altKey: true }], [' ', {}], ['Backspace', {}]] as Array<[string, KeyboardEventInit]>) {
			expect(key(toggle(), name, init).defaultPrevented, name).toBe(false);
		}
		key(toggle(), 'ArrowDown');
		expect(key(list(), 'F2').defaultPrevented).toBe(false);
		expect(menu().hidden).toBe(false);
	});

	it('leave keys already taken, or that compose a character, alone', () => {
		page('closed.html');
		toggle().addEventListener('keydown', (event) => event.preventDefault(), { once: true });

		key(toggle(), 'ArrowDown');
		key(toggle(), 'ArrowDown', { isComposing: true });
		key(document.body, 'ArrowDown');

		expect(menu().hidden).toBe(true);
	});
});

describe('the filter', () => {
	it('shows the options whose text holds what is typed, without case or accents, the first active', () => {
		page('placeholder.html');
		toggle().click();
		expect(document.activeElement).toBe(filter());

		type('X');

		expect(unplaced()).toBe(serialized(fixture('filtered.html')));
		expect(filter().getAttribute('aria-activedescendant')).toBe('size-control-option-1');
		expect(list().hasAttribute('aria-activedescendant')).toBe(false);
	});

	it('says so when nothing matches, with no active option: the contract\'s no-match state', () => {
		page('placeholder.html');
		toggle().click();

		type('zz');

		expect(unplaced()).toBe(serialized(fixture('no-match.html')));
		expect(check('no-match')).toEqual([]);
		key(filter(), 'Enter');
		expect(select().value).toBe('');
		expect(menu().hidden).toBe(false);
	});

	it('hides the groups of no shown option', () => {
		document.body.innerHTML = fixture('closed-groups.html');
		part('.antilia-dropdown-menu').insertAdjacentHTML('afterbegin', '<input class="antilia-dropdown-filter" ' +
			'type="search" role="combobox" aria-controls="drink-control-list">');
		stop = startDropdowns(noServer);
		toggle().click();

		type('wine');

		const groups = Array.from(document.querySelectorAll<HTMLElement>('.antilia-dropdown-group'));
		expect(groups.map((group) => group.hidden)).toEqual([true, false]);
		expect(active()).toBe('Red wine');
		type('');
		expect(groups.map((group) => group.hidden)).toEqual([false, false]);
	});

	it('keeps its own events from the document, where they would be the drop-down\'s, and its keys from the list', () => {
		page('placeholder.html');
		toggle().click();
		const heard = vi.fn();
		document.body.addEventListener('input', heard);
		document.body.addEventListener('change', heard);

		type('m');
		filter().dispatchEvent(new Event('change', { bubbles: true }));
		const home = key(filter(), 'Home');
		const space = key(filter(), ' ');
		const letter = key(filter(), 'q');

		expect(heard).not.toHaveBeenCalled();
		expect([home.defaultPrevented, space.defaultPrevented, letter.defaultPrevented]).toEqual([false, false, false]);
		expect(active()).toBe('M');
	});

	it('is empty again as the list opens again', () => {
		page('placeholder.html');
		toggle().click();
		type('x');
		key(filter(), 'Escape');

		toggle().click();

		expect(filter().value).toBe('');
		expect(document.querySelectorAll('[role="option"][hidden]')).toHaveLength(0);
	});
});

describe('a drop-down of several', () => {
	it('shows its chosen options as chips, three and one of the others: the contract\'s several state', () => {
		page('several.html');

		expect(check('several')).toEqual([]);
		expect(Array.from(document.querySelectorAll('.antilia-chip-text'), (chip) => chip.textContent))
			.toEqual(['Ham', 'Olives', 'Pineapple', '+2 more']);
	});

	it('takes or leaves out an option as it is chosen, and keeps its list open', () => {
		page('several.html');
		const heard = events();
		toggle().click();

		option(4).click();
		expect(menu().hidden).toBe(false);
		expect(active()).toBe('Basil');
		expect(document.querySelector('.antilia-chip-more .antilia-chip-text')!.textContent).toBe('+3 more');
		option(0).click();
		option(1).click();
		option(2).click();

		expect(Array.from(select().selectedOptions, (each) => each.value)).toEqual(['Onion', 'Basil', 'Chili "hot"']);
		expect(Array.from(document.querySelectorAll('.antilia-chip-text'), (chip) => chip.textContent))
			.toEqual(['Onion', 'Basil', 'Chili "hot"']);
		expect(part('.antilia-chip-remove').getAttribute('aria-label')).toBe('Remove Onion');
		expect(part('.antilia-chip-remove').getAttribute('title')).toBe('Remove Onion');
		expect(heard).toHaveLength(8);
		expect(check('several')).not.toEqual([]);
	});

	it('leaves out the choice of a chip\'s x, without opening the list', () => {
		page('several.html');
		const heard = events();

		part('.antilia-chip[data-index="1"] .antilia-chip-remove').click();

		expect(Array.from(select().selectedOptions, (each) => each.value))
			.toEqual(['Ham', 'Pineapple', 'Onion', 'Chili "hot"']);
		expect(heard).toEqual(['input:Ham', 'change:Ham']);
		expect(menu().hidden).toBe(true);
	});

	it('leaves out its last choice by Backspace or Delete on the button, and shows the placeholder without any', () => {
		page('several.html');

		key(toggle(), 'Backspace');
		expect(Array.from(select().selectedOptions, (each) => each.value)).toEqual(['Ham', 'Olives', 'Pineapple', 'Onion']);
		for (let i = 0; i < 4; i++) {
			key(toggle(), 'Delete');
		}
		expect(select().selectedOptions).toHaveLength(0);
		expect(part('.antilia-dropdown-toggle > .antilia-dropdown-placeholder').textContent).toBe('Choose…');
		expect(toggle().hasAttribute('title')).toBe(false);
		expect(key(toggle(), 'Backspace').defaultPrevented).toBe(false);
	});

	it('keeps a chosen option that is disabled, whose chip has no x', () => {
		page('several-disabled-option.html');
		const heard = events();
		const values = () => Array.from(select().selectedOptions, (each) => each.value);
		const removable = () => Array.from(document.querySelectorAll('.antilia-dropdown-toggle .antilia-chip-remove'),
			(x) => x.getAttribute('aria-label'));

		part('.antilia-chip[data-index="0"] .antilia-chip-remove').click();
		expect(values()).toEqual(['Olives', 'Pineapple', 'Onion', 'Chili "hot"']);
		expect(removable()).toEqual(['Remove Pineapple', 'Remove Onion']);

		key(toggle(), 'Backspace');
		expect(values()).toEqual(['Olives', 'Pineapple', 'Chili "hot"']);
		key(toggle(), 'Delete');
		expect(values()).toEqual(['Olives', 'Chili "hot"']);
		expect(removable()).toEqual([]);
		expect(heard).toHaveLength(6);

		expect(key(toggle(), 'Backspace').defaultPrevented).toBe(false);
		expect(values()).toEqual(['Olives', 'Chili "hot"']);
		expect(heard).toHaveLength(6);
	});

	it('takes the x off the chip of an option disabled since, or by its group, and leaves it in', () => {
		page('several.html');
		const heard = events();
		const x = part('.antilia-chip[data-index="1"] .antilia-chip-remove');
		option(1).setAttribute('aria-disabled', 'true');

		x.click();
		expect(select().options[1].selected).toBe(true);
		expect(heard).toEqual([]);

		part('.antilia-chip[data-index="0"] .antilia-chip-remove').click();
		expect(document.querySelector('.antilia-chip[data-index="1"]')).not.toBeNull();
		expect(document.querySelector('.antilia-chip[data-index="1"] .antilia-chip-remove')).toBeNull();
	});

	it('leaves nothing out of a disabled one, nor a choice not chosen', () => {
		page('several.html');
		const heard = events();

		select().options[0].selected = false;
		part('.antilia-chip[data-index="0"] .antilia-chip-remove').click();
		toggle().disabled = true;
		part('.antilia-chip[data-index="1"] .antilia-chip-remove').click();

		expect(heard).toEqual([]);
	});
});

describe('the focus and the form', () => {
	it('closes the list as the focus leaves the drop-down', () => {
		page('closed.html');
		document.body.insertAdjacentHTML('beforeend', '<input id="other">');
		toggle().click();

		part('#other').focus();

		expect(menu().hidden).toBe(true);
	});

	it('shows again what the <select>s of a reset form choose', () => {
		vi.useFakeTimers();
		document.body.innerHTML = `<form>${fixture('closed.html')}</form>`;
		stop = startDropdowns(noServer);
		toggle().click();
		option(2).click();

		part<HTMLFormElement>('form').reset();
		document.dispatchEvent(new Event('reset'));
		expect(toggle().title).toBe('Cream "fresca"');
		vi.runAllTimers();

		expect(select().value).toBe('Pesto');
		expect(toggle().title).toBe('Pesto');
	});
});

describe('the server', () => {
	/** A change of the drop-down's <select>. */
	const change = (): Call => ({ element: select(), event: 'change', fields: {} });

	it('took a change: the drop-down keeps it', () => {
		const { adapter, call } = fake();
		page('closed.html', adapter);
		toggle().click();
		option(2).click();

		const made = change();
		call(made, 'start');
		call(made, 'success');
		call(made, 'done');

		expect(select().value).toBe('Cream "fresca"');
	});

	it('refused a change: the drop-down shows what it last took, once no other change is on its way', () => {
		const { adapter, call } = fake();
		page('closed.html', adapter);
		toggle().click();
		option(2).click();
		const first = change();
		call(first, 'start');
		toggle().click();
		option(0).click();
		const second = change();
		call(second, 'start');

		call(first, 'done');
		expect(select().selectedIndex).toBe(0);
		call(second, 'success');
		call(second, 'done');
		expect(select().selectedIndex).toBe(0);

		toggle().click();
		option(2).click();
		const refused = change();
		call(refused, 'start');
		call(refused, 'done');
		expect(select().value).toBe('Tomato & <basil>');
		expect(toggle().title).toBe('Tomato & <basil>');
	});

	it('hears of the changes of its drop-downs only', () => {
		const { adapter, call } = fake();
		page('closed.html', adapter);
		document.body.insertAdjacentHTML('beforeend', '<input id="other">');

		call({ element: part('#other'), event: 'change', fields: {} }, 'start');
		call({ element: select(), event: 'click', fields: {} }, 'start');
		const other = document.implementation.createHTMLDocument('other');
		call({ element: other.body, event: 'change', fields: {} }, 'start');
		call({ element: select(), event: 'change', fields: {} }, 'success');
		call({ element: select(), event: 'change', fields: {} }, 'done');
		const made = { element: host(), event: 'change', fields: {} };
		call(made, 'start');
		call(made, 'done');

		expect(select().value).toBe('Pesto');
	});

	it('wrote other chosen options: they are those it took', async () => {
		const { adapter, call } = fake();
		page('closed.html', adapter);

		select().options[1].removeAttribute('selected');
		select().options[2].setAttribute('selected', '');
		await observed();
		const made = change();
		toggle().click();
		option(0).click();
		call(made, 'start');
		call(made, 'done');

		expect(select().value).toBe('Cream "fresca"');
		expect(toggle().title).toBe('Cream "fresca"');
	});

	it('keeps the list open, its active option and its filter through an update that writes it again', async () => {
		const { adapter, added, removing } = fake();
		page('placeholder.html', adapter);
		toggle().click();
		type('x');
		key(filter(), 'ArrowDown');

		const old = host();
		removing.forEach((each) => each(old));
		old.outerHTML = fixture('placeholder.html');
		added.forEach((each) => each(host()));
		await observed();

		expect(host()).not.toBe(old);
		expect(host().classList.contains('antilia-dropdown-open')).toBe(true);
		expect(document.querySelectorAll('[role="option"][hidden]')).toHaveLength(4);
		expect(filter().value).toBe('x');
		expect(active()).toBe('XL');
		toggle().click();
		expect(menu().hidden).toBe(true);
	});

	it('forgets a drop-down an update takes out of the page', async () => {
		const { adapter, added, removing } = fake();
		document.body.innerHTML = `<div id="part">${fixture('closed.html')}</div>`;
		stop = startDropdowns(adapter);
		toggle().click();

		removing.forEach((each) => each(part('#part')));
		part('#part').innerHTML = '';
		await observed();
		part('#part').innerHTML = fixture('closed.html');
		added.forEach((each) => each(part('#part')));

		expect(check('closed')).toEqual([]);
		removing.forEach((each) => each(document.createElement('p')));
		added.forEach((each) => each(part('.antilia-dropdown-value')));
		const other = document.implementation.createHTMLDocument('other');
		removing.forEach((each) => each(other.body));
		added.forEach((each) => each(other.body));
	});

	it('restores what an update of the drop-down took away', async () => {
		page('closed.html');
		toggle().click();

		host().classList.remove('antilia-dropdown-open');
		toggle().setAttribute('aria-expanded', 'false');
		await observed();

		expect(check('open')).toEqual([]);
	});

	it('closes the list an update disables', async () => {
		page('closed.html');
		toggle().click();

		toggle().disabled = true;
		await observed();

		expect(menu().hidden).toBe(true);
		toggle().disabled = false;
		toggle().click();
		expect(menu().hidden).toBe(false);
	});
});

describe('the list\'s place', () => {
	/** Gives the element the box. */
	function box(element: Element, rect: Partial<DOMRect>): void {
		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0,
			width: 0, height: 0, toJSON: () => undefined, ...rect } as DOMRect);
	}

	it('is under the button, as wide, inside the window', () => {
		page('closed.html');
		box(toggle(), { top: 100, bottom: 130, left: 1000, width: 200 });
		box(menu(), { height: 120, width: 200 });

		toggle().click();

		expect(menu().style.getPropertyValue('min-width')).toBe('200px');
		expect(menu().style.getPropertyValue('top')).toBe('134px');
		expect(menu().style.getPropertyValue('left')).toBe(`${window.innerWidth - 8 - 200}px`);
	});

	it('is above it where there is more room, the list shorter where neither has enough', () => {
		page('closed.html');
		box(toggle(), { top: 600, bottom: 630, left: 20, width: 100 });
		box(menu(), { height: 900, width: 100 });
		vi.spyOn(list(), 'clientHeight', 'get').mockReturnValue(880);

		toggle().click();

		expect(list().style.getPropertyValue('max-height')).toBe(`${880 - (900 - (600 - 4 - 8))}px`);
		expect(menu().style.getPropertyValue('left')).toBe('20px');
		expect(menu().style.getPropertyValue('top')).toBe(`${600 - 4 - 900}px`);
	});

	it('follows the page as it scrolls or the window as it changes, while the list is open', () => {
		page('closed.html');
		box(toggle(), { top: 100, bottom: 130, left: 20, width: 100 });
		toggle().click();
		box(toggle(), { top: 50, bottom: 80, left: 20, width: 100 });

		window.dispatchEvent(new Event('scroll'));
		expect(menu().style.getPropertyValue('top')).toBe('84px');
		box(toggle(), { top: 10, bottom: 40, left: 20, width: 100 });
		window.dispatchEvent(new Event('resize'));
		expect(menu().style.getPropertyValue('top')).toBe('44px');
		key(list(), 'Escape');
		window.dispatchEvent(new Event('scroll'));
		expect(menu().hasAttribute('style')).toBe(false);
	});
});
