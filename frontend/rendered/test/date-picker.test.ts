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
import { startDatePickers } from '../src/date-picker.js';
import { startDatePickers as exported } from '../src/index.js';
import { installBrowser } from './browser.js';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/date-picker/*.html',
	{ query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = import.meta.glob<Contract>('../contract/date-picker.json', { import: 'default', eager: true })[
	'../contract/date-picker.json'];

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/date-picker/${name}`];
}

/** @returns the markup as the page serializes it */
function serialized(html: string): string {
	const template = document.createElement('template');
	template.innerHTML = html;
	return template.innerHTML;
}

/** @returns the page's markup without the places the module gives the calendars through the CSSOM */
function unplaced(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	for (const element of body.querySelectorAll('.antilia-datepicker-popup')) {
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

/** Puts the fixture into the page and starts the date pickers with the adapter. */
function page(name: string, adapter: Adapter = noServer): void {
	document.body.innerHTML = fixture(name);
	stop = startDatePickers(adapter);
}

/** The part of the page's first date picker, or of `root`. */
function part<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
	return root.querySelector<T>(selector)!;
}

const host = (): HTMLElement => part('[data-antilia-datepicker]');
const native = (): HTMLInputElement => part<HTMLInputElement>('input.antilia-datepicker-native');
const text = (): HTMLInputElement => part<HTMLInputElement>('input.antilia-datepicker-text');
const toggle = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-toggle');
const popup = (): HTMLElement => part('.antilia-datepicker-popup');
const title = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-title');
const previous = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-previous');
const next = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-next');
const body = (): HTMLElement => part('.antilia-datepicker-body');
const day = (iso: string): HTMLButtonElement => part<HTMLButtonElement>(`.antilia-datepicker-day[data-value="${iso}"]`);
const month = (number: number): HTMLButtonElement =>
	part<HTMLButtonElement>(`.antilia-datepicker-month[data-value="${number}"]`);
const year = (number: number): HTMLButtonElement =>
	part<HTMLButtonElement>(`.antilia-datepicker-year[data-value="${number}"]`);
const today = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-today');
const clear = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-clear');
const close = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-close');
const hour = (): HTMLInputElement => part<HTMLInputElement>('.antilia-datepicker-hour');
const minute = (): HTMLInputElement => part<HTMLInputElement>('.antilia-datepicker-minute');
const period = (): HTMLButtonElement => part<HTMLButtonElement>('.antilia-datepicker-period');
const isOpen = (): boolean => host().classList.contains('antilia-datepicker-open');

/** The date, month or year that has the focus, by its value. */
const focused = (): string | null => document.activeElement?.getAttribute('data-value') ?? null;

/** Presses the key on the element. */
function key(element: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Types the text into the box and leaves it, as the user does. */
function type(value: string, field: HTMLInputElement = text()): void {
	field.value = value;
	field.dispatchEvent(new Event('input', { bubbles: true }));
	field.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Records the input and change events of the <input>. */
function events(): string[] {
	const heard: string[] = [];
	for (const name of ['input', 'change']) {
		native().addEventListener(name, (event) => heard.push(`${event.type}:${(event.target as HTMLInputElement).value}`));
	}
	return heard;
}

/** Lets the updates' observers and the module's microtasks run. */
async function observed(): Promise<void> {
	for (let at = 0; at < 4; at += 1) {
		await Promise.resolve();
	}
}

/** Sets the user's clock. */
function clock(year: number, month: number, day: number, hours = 10, minutes = 8): void {
	vi.setSystemTime(new Date(year, month - 1, day, hours, minutes));
}

beforeEach(() => {
	uninstall = installBrowser();
	vi.useFakeTimers({ toFake: ['Date'] });
	clock(2027, 1, 12);
});

afterEach(() => {
	stop?.();
	stop = undefined;
	uninstall();
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the date pickers, as they start', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startDatePickers);
	});

	it('keep the <input> out of sight and of the keyboard, and are otherwise as the server wrote them', () => {
		page('chosen.html');

		expect(native().getAttribute('tabindex')).toBe('-1');
		expect(native().getAttribute('aria-hidden')).toBe('true');
		native().removeAttribute('tabindex');
		native().removeAttribute('aria-hidden');
		expect(document.body.innerHTML).toBe(serialized(fixture('chosen.html')));
	});

	it('keep each state the server writes', () => {
		for (const [name, state] of [['empty.html', 'empty'], ['chosen.html', 'chosen'], ['time.html', 'time'],
			['time-24.html', 'time-24'], ['disabled.html', 'disabled'], ['refused.html', 'refused'],
			['no-script.html', 'no-script']]) {
			page(name);
			expect(check(state), name).toEqual([]);
			stop!();
		}
	});

	it('give the box and the calendar the name of a <label> with an id, by its id', () => {
		document.body.innerHTML = `<label id="arrival-label" for="arrival-control">Arrival</label>${fixture('chosen.html')}`;
		stop = startDatePickers(noServer);

		expect(text().getAttribute('aria-labelledby')).toBe('arrival-label');
		expect(popup().getAttribute('aria-labelledby')).toBe('arrival-label');
	});

	it('give them the text of a <label> around them, without the date picker\'s', () => {
		document.body.innerHTML = `<label> Your  arrival ${fixture('chosen.html')}</label>`;
		stop = startDatePickers(noServer);

		expect(text().getAttribute('aria-label')).toBe('Your arrival');
		expect(popup().getAttribute('aria-label')).toBe('Your arrival');
	});

	it('start a document once, and stop it once', () => {
		const { adapter, stops } = fake();
		document.body.innerHTML = fixture('chosen.html');
		const first = startDatePickers(adapter);
		expect(startDatePickers(adapter)).toBe(first);

		first();
		first();
		expect(stops).toHaveBeenCalledTimes(3);
		toggle().click();
		expect(popup().hidden).toBe(true);

		stop = startDatePickers(adapter);
		expect(stop).not.toBe(first);
		toggle().click();
		expect(popup().hidden).toBe(false);
	});

	it('start the document they are given', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('chosen.html');
		const stopOther = startDatePickers(noServer, other);

		expect(other.querySelector('input')!.getAttribute('aria-hidden')).toBe('true');
		other.querySelector<HTMLButtonElement>('.antilia-datepicker-toggle')!.click();
		expect(other.querySelector<HTMLElement>('.antilia-datepicker-popup')!.hidden).toBe(false);
		stopOther();
	});

	it('leave a date picker alone that lacks its parts', () => {
		document.body.innerHTML = '<div class="antilia-datepicker" data-antilia-datepicker=""><input></div>';
		stop = startDatePickers(noServer);

		key(part('input'), 'ArrowDown', { altKey: true });
		part('input').click();
		expect(document.body.innerHTML).toBe('<div class="antilia-datepicker" data-antilia-datepicker=""><input></div>');
	});
});

describe('the calendar', () => {
	it('opens by the button on the day chosen, today marked: the contract\'s open state', () => {
		page('chosen.html');
		toggle().click();

		expect(unplaced()).toBe(serialized(fixture('open.html')));
		expect(check('open')).toEqual([]);
		expect(focused()).toBe('2027-01-05');
		expect(popup().matches(':popover-open')).toBe(true);
	});

	it('shows the months of the year by its title, then twelve years: the contract\'s months and years states', () => {
		page('chosen.html');
		toggle().click();

		title().click();
		expect(unplaced()).toBe(serialized(fixture('months.html')));
		expect(check('months')).toEqual([]);
		expect(focused()).toBe('1');

		title().click();
		expect(unplaced()).toBe(serialized(fixture('years.html')));
		expect(check('years')).toEqual([]);
		expect(focused()).toBe('2027');
	});

	it('opens on today without a date, and on the first or last day it offers out of its range', () => {
		page('empty.html');
		toggle().click();
		expect(focused()).toBe('2027-01-12');
		expect(title().textContent).toBe('January 2027');
		stop!();

		clock(2028, 2, 1);
		document.body.innerHTML = fixture('chosen.html').replace('value="2027-01-05"', 'value=""');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(focused()).toBe('2027-12-31');
		expect(today().disabled).toBe(true);
		expect(part('[aria-current="date"]')).toBeNull();
		stop!();

		clock(2026, 6, 1);
		document.body.innerHTML = fixture('chosen.html').replace('value="2027-01-05"', 'value=""');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(focused()).toBe('2027-01-01');
	});

	it('turns by a month, a year and twelve years before or after, as it shows them', () => {
		page('chosen.html');
		toggle().click();

		next().click();
		expect(title().textContent).toBe('February 2027');
		previous().click();
		previous().click();
		expect(title().textContent).toBe('December 2026');
		expect(day('2026-12-31').getAttribute('aria-disabled')).toBe('true');
		title().click();
		expect(previous().getAttribute('aria-label')).toBe('Previous year');
		next().click();
		expect(title().textContent).toBe('2027');
		title().click();
		next().click();
		expect(title().textContent).toBe('2029 – 2040');
		expect(title().disabled).toBe(true);
		previous().click();
		expect(title().textContent).toBe('2017 – 2028');
	});

	it('chooses a day: the <input> takes it and tells it, the box shows it, the calendar closes', () => {
		page('chosen.html');
		const heard = events();
		toggle().click();

		day('2027-01-20').click();

		expect(native().value).toBe('2027-01-20');
		expect(heard).toEqual(['input:2027-01-20', 'change:2027-01-20']);
		expect(text().value).toBe('01/20/2027');
		expect(isOpen()).toBe(false);
		expect(popup().hidden).toBe(true);
		expect(document.activeElement).toBe(text());
		expect(toggle().getAttribute('aria-expanded')).toBe('false');
	});

	it('chooses no day out of its range, and tells nothing for the day chosen', () => {
		page('chosen.html');
		const heard = events();
		toggle().click();

		day('2026-12-31').click();
		expect(isOpen()).toBe(true);
		day('2027-01-05').click();

		expect(heard).toEqual([]);
		expect(isOpen()).toBe(false);
	});

	it('shows the days of the month or the months of the year it picks, none out of its range', () => {
		page('chosen.html');
		toggle().click();
		title().click();

		month(3).click();
		expect(title().textContent).toBe('March 2027');
		expect(focused()).toBe('2027-03-05');

		title().click();
		title().click();
		year(2020).click();
		expect(body().getAttribute('data-view')).toBe('years');
		year(2027).click();
		expect(body().getAttribute('data-view')).toBe('months');
		expect(title().textContent).toBe('2027');

		previous().click();
		expect(month(12).getAttribute('aria-disabled')).toBe('true');
		month(12).click();
		expect(body().getAttribute('data-view')).toBe('months');
	});

	it('keeps the day of a month picked within the range', () => {
		document.body.innerHTML = fixture('chosen.html').replace('data-max="2027-12-31"', 'data-max="2027-06-15"');
		stop = startDatePickers(noServer);
		toggle().click();
		key(document.activeElement!, 'ArrowDown');
		key(document.activeElement!, 'ArrowDown');
		title().click();

		month(6).click();

		expect(focused()).toBe('2027-06-15');
	});

	it('chooses today, empties the field, and closes by its buttons', () => {
		page('chosen.html');
		const heard = events();
		toggle().click();
		today().click();
		expect(native().value).toBe('2027-01-12');
		expect(isOpen()).toBe(false);

		toggle().click();
		clear().click();
		expect(native().value).toBe('');
		expect(text().value).toBe('');
		expect(isOpen()).toBe(false);
		expect(heard).toEqual(['input:2027-01-12', 'change:2027-01-12', 'input:', 'change:']);

		clock(2028, 1, 1);
		toggle().click();
		expect(today().disabled).toBe(true);
		today().click();
		expect(native().value).toBe('');
	});

	it('closes by the button, and by a press outside the date picker, not inside it', () => {
		page('chosen.html');
		toggle().click();
		toggle().click();
		expect(isOpen()).toBe(false);
		expect(document.activeElement).toBe(text());

		toggle().click();
		body().dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(isOpen()).toBe(true);
		document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
		expect(isOpen()).toBe(false);
	});

	it('keeps the line height of the field\'s text, in pixels, while open', () => {
		page('chosen.html');
		host().style.lineHeight = '21px';
		toggle().click();
		expect(popup().style.lineHeight).toBe('21px');
		toggle().click();
		expect(popup().style.lineHeight).toBe('');

		host().style.lineHeight = 'normal';
		toggle().click();
		expect(popup().style.lineHeight).toBe('');
	});

	it('opens one calendar at a time', () => {
		document.body.innerHTML = fixture('chosen.html') + fixture('empty.html');
		stop = startDatePickers(noServer);
		const [first, second] = Array.from(document.querySelectorAll<HTMLElement>('[data-antilia-datepicker]'));

		part<HTMLButtonElement>('.antilia-datepicker-toggle', first).click();
		part<HTMLButtonElement>('.antilia-datepicker-toggle', second).click();

		expect(first.classList.contains('antilia-datepicker-open')).toBe(false);
		expect(second.classList.contains('antilia-datepicker-open')).toBe(true);
	});

	it('does nothing on a disabled date picker', () => {
		page('disabled.html');
		toggle().disabled = false;
		toggle().click();
		key(text(), 'ArrowDown', { altKey: true });

		expect(isOpen()).toBe(false);
	});

	it('draws nothing without the template', () => {
		document.body.innerHTML = fixture('chosen.html').replace(/<template>.*<\/template>/, '');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(body().children).toHaveLength(0);
		expect(title().textContent).toBe('1 2027');
		title().click();
		expect(body().children).toHaveLength(0);
		title().click();
		expect(body().children).toHaveLength(0);
	});

	it('draws its days with the texts a date picker leaves out', () => {
		document.body.innerHTML = fixture('empty.html')
			.replace(/ data-(day-label|month-title|years-title|first-day|outside-class|previous-month)="[^"]*"/g, '')
			.replace(/<ol data-months-short="">.*?<\/ol>/, '');
		stop = startDatePickers(noServer);
		toggle().click();

		expect(day('2027-01-12').getAttribute('aria-label')).toBe('Tuesday 12 January 2027');
		expect(previous().getAttribute('aria-label')).toBe('');
		title().click();
		expect(month(2).textContent).toBe('2');
		title().click();
		expect(title().textContent).toBe('2017 – 2028');
	});

	it('writes the first letter of the month\'s title in upper case, as the language of the box does', () => {
		const spanish = (html: string, lang: string) => html
			.replace('data-month-title="{month} {year}"', 'data-month-title="{month} de {year}"')
			.replace('<li>January</li>', '<li>enero</li>')
			.replace('lang="en"', `lang="${lang}"`);
		document.body.innerHTML = spanish(fixture('chosen.html'), 'es');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(title().textContent).toBe('Enero de 2027');
		expect(day('2027-01-05').getAttribute('aria-label')).toBe('Tuesday, enero 5, 2027');
		title().click();
		expect(month(1).getAttribute('aria-label')).toBe('enero de 2027');
		stop();

		document.body.innerHTML = spanish(fixture('chosen.html'), 'tr').replace('<li>enero</li>', '<li>istanbul</li>');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(title().textContent).toBe('İstanbul de 2027');
		stop();

		document.body.innerHTML = spanish(fixture('chosen.html'), 'not a language');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(title().textContent).toBe('Enero de 2027');
	});
});

describe('the keys', () => {
	it('open the calendar by Alt+ArrowDown in the box, taking what was typed', () => {
		page('chosen.html');
		text().value = '2/3/2027';

		const event = key(text(), 'ArrowDown', { altKey: true });

		expect(event.defaultPrevented).toBe(true);
		expect(isOpen()).toBe(true);
		expect(native().value).toBe('2027-02-03');
		expect(focused()).toBe('2027-02-03');
	});

	it('move the day by the arrows, Home, End and the pages, with Shift by a year', () => {
		page('chosen.html');
		toggle().click();
		const moves: Array<[string, KeyboardEventInit, string]> = [
			['ArrowRight', {}, '2027-01-06'], ['ArrowLeft', {}, '2027-01-05'], ['ArrowDown', {}, '2027-01-12'],
			['ArrowUp', {}, '2027-01-05'], ['Home', {}, '2027-01-03'], ['End', {}, '2027-01-09'],
			['PageDown', {}, '2027-02-09'], ['PageUp', {}, '2027-01-09'], ['PageDown', { shiftKey: true }, '2028-01-09'],
			['PageUp', { shiftKey: true }, '2027-01-09']
		];
		for (const [name, init, expected] of moves) {
			const event = key(document.activeElement!, name, init);
			expect(event.defaultPrevented, name).toBe(true);
			expect(focused(), name).toBe(expected);
		}
		expect(key(document.activeElement!, 'x').defaultPrevented).toBe(false);
	});

	it('start the week on the date picker\'s first day', () => {
		page('time-24.html');
		toggle().click();

		expect(part('th').getAttribute('abbr')).toBe('Monday');
		key(document.activeElement!, 'Home');
		expect(focused()).toBe('2027-01-04');
		key(document.activeElement!, 'End');
		expect(focused()).toBe('2027-01-10');
	});

	it('choose the day by Enter or Space, none out of the range', () => {
		page('chosen.html');
		toggle().click();
		key(document.activeElement!, 'ArrowRight');
		key(document.activeElement!, 'Enter');
		expect(native().value).toBe('2027-01-06');

		toggle().click();
		key(document.activeElement!, 'ArrowRight');
		key(document.activeElement!, ' ');
		expect(native().value).toBe('2027-01-07');

		toggle().click();
		key(document.activeElement!, 'PageUp');
		expect(focused()).toBe('2026-12-07');
		key(document.activeElement!, 'Enter');
		expect(native().value).toBe('2027-01-07');
		expect(isOpen()).toBe(true);
	});

	it('move the month and the year, and pick them by Enter', () => {
		page('chosen.html');
		toggle().click();
		title().click();
		const months: Array<[string, string]> = [['ArrowRight', '2'], ['ArrowDown', '5'], ['ArrowLeft', '4'],
			['ArrowUp', '1'], ['End', '12'], ['Home', '1'], ['PageDown', '1'], ['PageUp', '1']];
		for (const [name, expected] of months) {
			expect(key(document.activeElement!, name).defaultPrevented, name).toBe(true);
			expect(focused(), name).toBe(expected);
		}
		key(document.activeElement!, 'ArrowRight');
		key(document.activeElement!, 'Enter');
		expect(title().textContent).toBe('February 2027');

		title().click();
		title().click();
		const years: Array<[string, string]> = [['ArrowRight', '2028'], ['Home', '2017'], ['End', '2028'],
			['PageUp', '2016'], ['PageDown', '2028'], ['ArrowUp', '2025']];
		for (const [name, expected] of years) {
			expect(key(document.activeElement!, name).defaultPrevented, name).toBe(true);
			expect(focused(), name).toBe(expected);
		}
		expect(key(document.activeElement!, 'x').defaultPrevented).toBe(false);
		key(document.activeElement!, 'ArrowDown');
		key(document.activeElement!, ' ');
		expect(body().getAttribute('data-view')).toBe('years');
		key(document.activeElement!, 'ArrowLeft');
		key(document.activeElement!, ' ');
		expect(body().getAttribute('data-view')).toBe('months');
		expect(title().textContent).toBe('2027');
	});

	it('close the calendar by Escape, the focus on the box, or in the box, the focus left there', () => {
		page('chosen.html');
		toggle().click();
		expect(key(document.activeElement!, 'Escape').defaultPrevented).toBe(true);
		expect(isOpen()).toBe(false);
		expect(document.activeElement).toBe(text());

		toggle().click();
		text().focus();
		toggle().click();
		toggle().click();
		expect(key(text(), 'Escape').defaultPrevented).toBe(true);
		expect(isOpen()).toBe(false);
		expect(key(text(), 'Escape').defaultPrevented).toBe(false);
	});

	it('go round the calendar\'s buttons by Tab and Shift+Tab', () => {
		page('chosen.html');
		toggle().click();
		vi.spyOn(HTMLElement.prototype, 'getClientRects').mockReturnValue([{}] as unknown as DOMRectList);

		key(document.activeElement!, 'Tab', { shiftKey: true });
		expect(document.activeElement).toBe(next());
		key(document.activeElement!, 'Tab');
		key(document.activeElement!, 'Tab');
		expect(document.activeElement).toBe(today());
		key(document.activeElement!, 'Tab');
		key(document.activeElement!, 'Tab');
		expect(document.activeElement).toBe(previous());
		key(document.activeElement!, 'Tab', { shiftKey: true });
		expect(document.activeElement).toBe(clear());
		expect(key(document.activeElement!, 'Tab', { ctrlKey: true }).defaultPrevented).toBe(false);

		vi.mocked(HTMLElement.prototype.getClientRects).mockReturnValue([] as unknown as DOMRectList);
		expect(key(document.activeElement!, 'Tab').defaultPrevented).toBe(false);
	});

	it('leave keys already taken, being composed, of a closed calendar, or of a disabled date picker alone', () => {
		page('chosen.html');
		toggle().click();
		const taken = new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true });
		taken.preventDefault();
		document.activeElement!.dispatchEvent(taken);
		expect(focused()).toBe('2027-01-05');
		key(document.activeElement!, 'ArrowRight', { isComposing: true });
		expect(focused()).toBe('2027-01-05');
		key(document.body, 'Escape');
		expect(isOpen()).toBe(true);

		key(document.activeElement!, 'Escape');
		expect(key(day('2027-01-05'), 'Escape').defaultPrevented).toBe(false);
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);
		text().disabled = true;
		expect(key(text(), 'ArrowDown', { altKey: true }).defaultPrevented).toBe(false);
	});
});

describe('what is typed', () => {
	it('is read as the pattern writes a date, and shown written', () => {
		page('chosen.html');
		const heard = events();

		type('1/7/27');

		expect(native().value).toBe('2027-01-07');
		expect(text().value).toBe('01/07/2027');
		expect(heard).toEqual(['input:2027-01-07', 'change:2027-01-07']);
	});

	it('keeps text that is no date in the box, shown invalid, and empties the field: the contract\'s unreadable state',
		() => {
			page('empty.html');
			const heard = events();
			type(' soon ');

			expect(native().value).toBe('');
			expect(text().value).toBe('soon');
			expect(check('unreadable')).toEqual([]);
			expect(unplaced()).toBe(serialized(fixture('unreadable.html')));
			expect(heard).toEqual([]);

			expect(key(text(), 'Enter').defaultPrevented).toBe(false);
			type('1/7/27');
			expect(native().value).toBe('2027-01-07');
			expect(host().classList.contains('antilia-datepicker-invalid')).toBe(false);
			expect(text().hasAttribute('aria-invalid')).toBe(false);
		});

	it('empties the field for text that is no date, or for nothing', () => {
		page('chosen.html');
		const heard = events();
		type('2/30/2027');
		expect(native().value).toBe('');
		expect(text().value).toBe('2/30/2027');
		expect(heard).toEqual(['input:', 'change:']);

		type('1/7/27');
		type('');
		expect(native().value).toBe('');
		expect(text().value).toBe('');
		expect(host().classList.contains('antilia-datepicker-invalid')).toBe(false);
	});

	it('keeps text that is no date through an update, and forgets it as the server writes another date', async () => {
		page('chosen.html');
		type('soon');
		host().setAttribute('data-step', '1');
		await observed();
		expect(text().value).toBe('soon');
		expect(text().getAttribute('aria-invalid')).toBe('true');

		native().defaultValue = '2027-01-09';
		text().defaultValue = '01/09/2027';
		await observed();
		expect(text().value).toBe('01/09/2027');
		expect(text().hasAttribute('aria-invalid')).toBe(false);
	});

	it('shows a date out of the range invalid: the contract\'s outside state', () => {
		page('chosen.html');
		type('12/31/2026');

		expect(native().value).toBe('2026-12-31');
		expect(check('outside')).toEqual([]);
		native().value = '2027-01-05';
		expect(unplaced()).toBe(serialized(fixture('outside.html')));

		type('1/8/2027');
		expect(host().classList.contains('antilia-datepicker-invalid')).toBe(false);
		expect(text().hasAttribute('aria-invalid')).toBe(false);
	});

	it('is read by Enter, which sends no form until the box shows the date', () => {
		page('chosen.html');
		text().value = '1/9/2027';

		expect(key(text(), 'Enter').defaultPrevented).toBe(true);
		expect(native().value).toBe('2027-01-09');
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);
	});

	it('is read with its time, of 12 hours or of 24', () => {
		page('time.html');
		const twelve: Array<[string, string]> = [['01/06/2027, 3:45 pm', '2027-01-06T15:45'],
			['1/6/27 12:10 a.m.', '2027-01-06T00:10'], ['1/6/27 12:10 PM', '2027-01-06T12:10'], ['1/6/27 3', '2027-01-06T03:00'],
			['1/6/27 13:00 pm', ''], ['1/6/27 3:00 xm', ''], ['1/6/27', '']];
		for (const [typed, expected] of twelve) {
			type(typed);
			expect(native().value, typed).toBe(expected);
		}
		type('1/6/27 3:45 pm');
		expect(text().value).toBe('01/06/2027, 03:45 PM');
		stop!();

		page('time-24.html');
		type('1/8/2027 18:30');
		expect(native().value).toBe('2027-01-08T18:30');
		expect(text().value).toBe('01/08/2027, 18:30');
		type('1/8/2027 25:30');
		expect(native().value).toBe('');
	});

	it('keeps its own events from the document, where they would be the date picker\'s', () => {
		page('time.html');
		const heard: string[] = [];
		for (const name of ['input', 'change']) {
			document.addEventListener(name, (event) => heard.push(`${event.type}:${(event.target as Element).className}`));
		}
		toggle().click();

		type('1/6/27 3:45 pm');
		hour().value = '4';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		const other = document.createElement('input');
		other.className = 'antilia-datepicker-text';
		document.body.append(other);
		type('x', other);

		expect(heard).toEqual(['input:antilia-datepicker-native', 'change:antilia-datepicker-native',
			'input:antilia-datepicker-native', 'change:antilia-datepicker-native', 'input:antilia-datepicker-text',
			'change:antilia-datepicker-text']);
	});

	it('is kept as typed through an update', async () => {
		page('chosen.html');
		text().value = '1/2';
		text().dispatchEvent(new Event('input', { bubbles: true }));

		host().setAttribute('data-max', '2027-06-30');
		await observed();

		expect(text().value).toBe('1/2');
	});

	it('shows the text the server writes for the same date, as in the pattern of another language', async () => {
		page('chosen.html');
		text().value = '1/2';
		text().dispatchEvent(new Event('input', { bubbles: true }));

		host().setAttribute('data-pattern', 'dd.MM.yyyy');
		text().defaultValue = '05.01.2027';
		await observed();

		expect(text().value).toBe('05.01.2027');
		expect(native().value).toBe('2027-01-05');
	});
});

describe('the clock', () => {
	it('shows the time of the date, with the calendar: the contract\'s time-open state', () => {
		page('time.html');
		toggle().click();

		expect(unplaced()).toBe(serialized(fixture('time-open.html')));
		expect(check('time-open')).toEqual([]);
		expect(hour().value).toBe('02');
		expect(minute().value).toBe('30');
	});

	it('keeps the calendar open as a day is chosen, the time kept, the focus on the hour', () => {
		page('time.html');
		toggle().click();

		day('2027-01-20').click();

		expect(native().value).toBe('2027-01-20T14:30');
		expect(isOpen()).toBe(true);
		expect(document.activeElement).toBe(hour());
		close().click();
		expect(isOpen()).toBe(false);
	});

	it('takes its hour, its minute and the afternoon or the morning', () => {
		page('time.html');
		toggle().click();

		hour().value = '4';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		expect(native().value).toBe('2027-01-05T16:30');
		period().click();
		expect(native().value).toBe('2027-01-05T04:30');
		expect(period().textContent).toBe('AM');
		minute().value = '45';
		expect(key(minute(), 'Enter').defaultPrevented).toBe(true);
		expect(native().value).toBe('2027-01-05T04:45');

		hour().value = '';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		expect(native().value).toBe('2027-01-05T04:45');
		hour().value = '1.5';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		expect(native().value).toBe('2027-01-05T10:15');
	});

	it('shows the time now, at the minutes\' step, without a date, and Now takes it', () => {
		document.body.innerHTML = fixture('time.html').replace(/value="2027-01-05T14:30"/, 'value=""');
		stop = startDatePickers(noServer);
		toggle().click();
		expect(hour().value).toBe('10');
		expect(minute().value).toBe('15');
		expect(period().textContent).toBe('AM');

		clock(2027, 1, 12, 23, 55);
		today().click();
		expect(native().value).toBe('2027-01-12T23:45');
		expect(isOpen()).toBe(false);
	});

	it('is of 24 hours where the language says so', () => {
		page('time-24.html');
		toggle().click();

		expect(hour().value).toBe('09');
		expect(minute().value).toBe('15');
		hour().value = '21';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		expect(native().value).toBe('2027-01-05T21:15');
		clear().click();
		toggle().click();
		hour().value = '7';
		hour().dispatchEvent(new Event('change', { bubbles: true }));
		expect(native().value).toBe('2027-01-12T07:08');
	});

	it('leaves the field the focus is in as it is redrawn', async () => {
		page('time.html');
		toggle().click();
		hour().focus();
		hour().value = '1';

		host().setAttribute('data-max', '2027-06-30');
		await observed();

		expect(hour().value).toBe('1');
	});
});

describe('the focus and the form', () => {
	it('gives the box the focus a <label> gives the <input>', () => {
		page('chosen.html');
		native().focus();
		expect(document.activeElement).toBe(text());

		stop!();
		page('disabled.html');
		native().disabled = false;
		native().focus();
		expect(document.activeElement).toBe(native());
	});

	it('closes the calendar as the focus leaves the date picker, not inside it', () => {
		document.body.innerHTML = `${fixture('chosen.html')}<input id="other">`;
		stop = startDatePickers(noServer);
		toggle().click();
		next().focus();
		expect(isOpen()).toBe(true);

		part<HTMLInputElement>('#other').focus();
		expect(isOpen()).toBe(false);
	});

	it('gives the focus back to the calendar\'s day an update took it from', async () => {
		page('chosen.html');
		toggle().click();
		(document.activeElement as HTMLElement).blur();

		host().setAttribute('data-max', '2027-06-30');
		await observed();

		expect(focused()).toBe('2027-01-05');
	});

	it('shows again the dates of a reset form', async () => {
		document.body.innerHTML = `<form>${fixture('chosen.html')}${fixture('time.html')}</form><form></form>`;
		stop = startDatePickers(noServer);
		type('1/9/27');
		toggle().click();

		part('form').dispatchEvent(new Event('reset', { bubbles: true }));
		part('form + form').dispatchEvent(new Event('reset', { bubbles: true }));
		document.body.dispatchEvent(new Event('reset', { bubbles: true }));
		await new Promise((resolve) => setTimeout(resolve, 5));

		expect(text().value).toBe('01/05/2027');
		expect(isOpen()).toBe(false);
	});
});

describe('the server', () => {
	/** A change of the date picker's <input>. */
	const change = (): Call => ({ element: native(), event: 'change', fields: {} });

	it('took a change: the date picker keeps it', () => {
		const { adapter, call } = fake();
		page('chosen.html', adapter);
		type('1/9/27');

		const made = change();
		call(made, 'start');
		call(made, 'success');
		call(made, 'done');

		expect(native().value).toBe('2027-01-09');
	});

	it('refused a change: the date picker shows what it last took, once no other change is on its way', () => {
		const { adapter, call } = fake();
		page('time.html', adapter);
		type('1/9/27 3:00 pm');
		const first = change();
		call(first, 'start');
		type('1/10/27 3:00 pm');
		const second = change();
		call(second, 'start');

		call(first, 'done');
		expect(native().value).toBe('2027-01-10T15:00');
		call(second, 'success');
		call(second, 'done');

		type('1/11/27 3:00 pm');
		const refused = change();
		call(refused, 'start');
		call(refused, 'done');
		expect(native().value).toBe('2027-01-10T15:00');
		expect(text().value).toBe('01/10/2027, 03:00 PM');
	});

	it('refused a change of a date it took as no date: the date picker shows it as it is', () => {
		const { adapter, call } = fake();
		document.body.innerHTML = fixture('empty.html').replace('value=""', 'value="10000-01-01"');
		stop = startDatePickers(adapter);
		type('1/9/27');
		const refused = change();
		call(refused, 'start');
		call(refused, 'done');

		expect(text().value).toBe('10000-01-01');
	});

	it('wrote another date: it is the one it took', async () => {
		const { adapter, call } = fake();
		page('chosen.html', adapter);

		native().setAttribute('value', '2027-02-02');
		native().value = '2027-02-02';
		text().setAttribute('value', '02/02/2027');
		await observed();
		expect(text().value).toBe('02/02/2027');
		type('1/9/27');
		const made = change();
		call(made, 'start');
		call(made, 'done');

		expect(native().value).toBe('2027-02-02');
	});

	it('wrote a refused date: the date picker shows it invalid until another is chosen', async () => {
		page('refused.html');
		expect(check('refused')).toEqual([]);
		type('1/9/27');
		expect(host().classList.contains('antilia-datepicker-invalid')).toBe(true);

		native().setAttribute('value', '2027-01-09');
		host().classList.remove('antilia-datepicker-invalid');
		await observed();
		expect(host().classList.contains('antilia-datepicker-invalid')).toBe(false);
	});

	it('keeps the calendar open, its view and its month through an update that writes it again', async () => {
		const { adapter, added, removing } = fake();
		page('chosen.html', adapter);
		toggle().click();
		next().click();
		title().click();

		const old = host();
		removing.forEach((each) => each(old));
		old.outerHTML = fixture('chosen.html');
		added.forEach((each) => each(host()));
		await observed();

		expect(host()).not.toBe(old);
		expect(isOpen()).toBe(true);
		expect(body().getAttribute('data-view')).toBe('months');
		expect(focused()).toBe('2');
		toggle().click();
		expect(popup().hidden).toBe(true);
	});

	it('forgets a date picker an update takes out of the page', async () => {
		const { adapter, added, removing } = fake();
		document.body.innerHTML = `<div id="part">${fixture('chosen.html')}</div>`;
		stop = startDatePickers(adapter);
		toggle().click();

		removing.forEach((each) => each(part('#part')));
		part('#part').innerHTML = '';
		await observed();
		part('#part').innerHTML = fixture('chosen.html');
		added.forEach((each) => each(part('#part')));

		expect(check('chosen')).toEqual([]);
	});

	it('restores what an update of the date picker took away', async () => {
		page('chosen.html');
		toggle().click();

		host().classList.remove('antilia-datepicker-open');
		toggle().setAttribute('aria-expanded', 'false');
		await observed();

		expect(check('open')).toEqual([]);
	});

	it('closes the calendar an update disables, or takes out of the page', async () => {
		page('chosen.html');
		toggle().click();

		text().disabled = true;
		await observed();
		expect(popup().hidden).toBe(true);
		text().disabled = false;
		toggle().click();
		expect(popup().hidden).toBe(false);

		const wrapper = host();
		wrapper.remove();
		wrapper.setAttribute('data-max', '2027-06-30');
		await observed();
		expect(wrapper.classList.contains('antilia-datepicker-open')).toBe(false);
	});
});

describe('the calendar\'s place', () => {
	/** Gives the element the box. */
	function box(element: Element, rect: Partial<DOMRect>): void {
		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0,
			width: 0, height: 0, toJSON: () => undefined, ...rect } as DOMRect);
	}

	it('is under the field, inside the window', () => {
		page('chosen.html');
		box(part('.antilia-datepicker-field'), { top: 100, bottom: 130, left: 1000, width: 200 });
		box(popup(), { height: 300, width: 280 });
		toggle().click();

		expect(popup().style.top).toBe('134px');
		expect(popup().style.left).toBe(`${window.innerWidth - 8 - 280}px`);
		expect(host().classList.contains('antilia-datepicker-up')).toBe(false);
	});

	it('is above it where there is more room: the contract\'s open-up state', () => {
		page('chosen.html');
		box(part('.antilia-datepicker-field'), { top: 700, bottom: 730, left: 20, width: 200 });
		box(popup(), { height: 300, width: 280 });
		toggle().click();

		expect(unplaced()).toBe(serialized(fixture('open-up.html')));
		expect(check('open-up')).toEqual([]);
		expect(popup().style.top).toBe('396px');
		toggle().click();
		expect(host().classList.contains('antilia-datepicker-up')).toBe(false);
		expect(popup().style.top).toBe('');
	});

	it('follows the page as it scrolls, while the calendar is open', () => {
		page('chosen.html');
		const field = part('.antilia-datepicker-field');
		box(field, { top: 100, bottom: 130, left: 20 });
		toggle().click();

		box(field, { top: 50, bottom: 80, left: 20 });
		window.dispatchEvent(new Event('scroll'));

		expect(popup().style.top).toBe('84px');
	});

	it('is on whole pixels', () => {
		page('chosen.html');
		box(part('.antilia-datepicker-field'), { top: 100.2, bottom: 130.7, left: 20.4, width: 200 });
		box(popup(), { height: 300, width: 280 });
		toggle().click();

		expect(popup().style.top).toBe('135px');
		expect(popup().style.left).toBe('20px');
	});
});
