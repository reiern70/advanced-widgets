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

import { type Adapter, type Call, type CallPhase, type Fields, noServer, sameOrigin, type Unsubscribe, withQuery } from
	'../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { ANSWER_MOST, COUNT_MOST, EVENT, HEIGHT_PATTERN, measureColumns, POLL_PATTERN, ROWS_CALL, startDataTable,
	TEXT_MOST, TOP, VALUE_MOST, WIDTH_PATTERN } from '../src/data-table.js';
import { startDataTable as exported } from '../src/index.js';
import table from '../contract/data-table.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/data-table/*.html', { query: '?raw', import: 'default',
	eager: true });

/** The contract. */
const CONTRACT = table as unknown as Contract;

/** The fixtures whose layout the module sets the styles of. */
const LAID_OUT = ['overlaid.html', 'scrolled.html', 'proportioned.html', 'overlaid-server.html', 'scrolled-server.html',
	'proportioned-server.html'];

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/data-table/${name}`];
}

/** An adapter that takes the tables' event, records what it sends and calls its listeners when told. */
function fake() {
	const fired: Array<{ element: Element; event: string; fields: Fields | undefined }> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const functions = new Map<string, (args: unknown) => void>();
	const stopped: string[] = [];
	const server = {
		taking: true,
		firing: true,
		fired,
		calls,
		removing,
		functions,
		stopped,
		adapter: undefined as unknown as Adapter,
		/** Ends a call of the element, as the server's answer does once the page is updated. */
		done(element: Element, phase: CallPhase = 'done'): void {
			const call: Call = { element, event: EVENT, fields: {} };
			calls.forEach((listener) => listener(call, phase));
		},
		/** Calls the function the name registered, as an answer does. */
		call(sent: unknown, name = TOP): void {
			functions.get(name)?.(sent);
		}
	};
	server.adapter = {
		...noServer,
		takes: vi.fn((element: Element, event: string) => server.taking && event === EVENT && element.matches('table')),
		fire: vi.fn((element: Element, event: string, fields?: Fields) => {
			fired.push({ element, event, fields });
			return server.firing;
		}),
		register: vi.fn((name: string, fn: (args: unknown) => void) => {
			functions.set(name, fn);
			return () => {
				functions.delete(name);
				stopped.push(`register ${name}`);
			};
		}),
		onCall: vi.fn((listener: (call: Call, phase: CallPhase) => void) => {
			calls.push(listener);
			return () => stopped.push('call');
		}),
		onNodeRemoving: vi.fn((listener: (element: Element) => void) => {
			removing.push(listener);
			return () => stopped.push('removing');
		}),
		resourceUrl: (url: string, fields?: Fields) => {
			const own = sameOrigin(url, document);
			return own === null ? null : withQuery(own, fields);
		},
		headers: () => ({ 'X-Checked': 'yes' })
	};
	return server;
}

/** An IntersectionObserver that tells what the test says is in sight. */
class Observer {
	static last: Observer | null = null;
	readonly watched = new Set<Element>();
	disconnected = false;

	constructor(readonly callback: (entries: IntersectionObserverEntry[]) => void) {
		Observer.last = this;
	}

	observe(element: Element): void {
		this.watched.add(element);
	}

	unobserve(element: Element): void {
		this.watched.delete(element);
	}

	disconnect(): void {
		this.disconnected = true;
		this.watched.clear();
	}

	/** Tells that the element came into sight, or went out of it. */
	see(element: Element, isIntersecting = true): void {
		this.callback([{ target: element, isIntersecting } as unknown as IntersectionObserverEntry]);
	}
}

let server: ReturnType<typeof fake>;
let stop: Unsubscribe | undefined;

/** Puts the fixture into the page and starts the tables with the fake adapter. */
function page(html: string): void {
	document.body.innerHTML = html;
	stop = startDataTable(server.adapter);
}

/** @returns the element of the selector in the page */
function $<E extends Element = HTMLElement>(selector: string, root: ParentNode = document): E {
	const found = root.querySelector<E>(selector);
	expect(found, selector).not.toBeNull();
	return found!;
}

/** Clicks the element: whether the click's default was prevented, a link not followed. */
function click(element: Element): boolean {
	const event = new MouseEvent('click', { bubbles: true, cancelable: true });
	let prevented = false;
	// the page's last listener, which keeps a test's page from following a link it lets be followed
	const last = (clicked: Event) => {
		prevented = clicked.defaultPrevented;
		if (element.closest('a')) {
			clicked.preventDefault();
		}
	};
	window.addEventListener('click', last);
	element.dispatchEvent(event);
	window.removeEventListener('click', last);
	return element.ownerDocument === document ? prevented : event.defaultPrevented;
}

/** Checks or unchecks the checkbox, as the user does. */
function toggle(box: HTMLInputElement, checked: boolean): void {
	box.checked = checked;
	box.dispatchEvent(new Event('change', { bubbles: true }));
}

/** What the adapter sent, as the actions and their keys. */
function sent(): Array<Fields | undefined> {
	return server.fired.map(({ fields }) => fields);
}

/** Replaces the table with the markup, as an update of the page does, and ends its call. */
function update(html: string): HTMLElement {
	const old = $('table[data-antilia-table]');
	server.removing.forEach((listener) => listener(old));
	const holder = document.createElement('div');
	holder.innerHTML = html;
	const fresh = holder.firstElementChild as HTMLElement;
	old.replaceWith(fresh);
	server.done(fresh);
	return fresh;
}

beforeEach(() => {
	server = fake();
	Observer.last = null;
	vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)));
});

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
	vi.useRealTimers();
	delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
});

describe('the data tables', () => {
	it('are started by the package', () => {
		expect(exported).toBe(startDataTable);
	});

	it('write nothing into the markup the server wrote, whatever its state, but the styles of their layout', () => {
		for (const [state, { fixtures }] of Object.entries(CONTRACT.states)) {
			for (const name of fixtures.filter((each) => each !== 'refocused.html')) {
				page(fixture(name));
				const written = document.body.innerHTML;
				const kept = LAID_OUT.includes(name) ? written.replace(/ style="[^"]*"/g, '') : written;
				expect(kept, name).toBe(fixture(name));
				expect(checkFixture(CONTRACT, state, kept), name).toEqual([]);
				stop!();
			}
		}
	});

	it('send the actions of the links instead of following them', () => {
		page(fixture('paged.html'));

		const next = click($('a.next'));
		const sort = click($('.ant-data-table-sort-title'));

		expect(next).toBe(true);
		expect(sort).toBe(true);
		expect(server.fired.map(({ element, event }) => [element, event])).toEqual([
			[$('table'), 'action'],
			[$('table'), 'action']
		]);
		expect(sent()).toEqual([{ action: '_bails-next' }, { action: '_bails-sort:name' }]);
	});

	it('send the actions of the rows with their keys', () => {
		page(fixture('paged.html'));

		const greet = click($('tr[data-key="2"] button'));

		expect(greet).toBe(true);
		expect(sent()).toEqual([{ action: 'greet', key: '2' }]);
	});

	it('let the links be followed when the server takes no event on the table, or did not send it', () => {
		page(fixture('paged.html'));
		server.taking = false;

		expect(click($('a.next'))).toBe(false);
		expect(server.fired).toEqual([]);

		server.taking = true;
		server.firing = false;
		expect(click($('a.next'))).toBe(false);
		expect(sent()).toEqual([{ action: '_bails-next' }]);
	});

	it('send nothing for an action that is disabled, nor follow it', () => {
		page(fixture('paged.html'));
		const previous = click($('a.prev'));
		document.body.innerHTML = fixture('disabled.html');
		const busy = click($('tr[data-key="7"] button'));
		document.body.innerHTML = fixture('disabled-plain.html');
		const plain = click($('tr[data-key="11"] button'));

		expect([previous, busy, plain]).toEqual([true, true, true]);
		expect(server.fired).toEqual([]);
	});

	it('leave alone the clicks outside their actions, and the actions outside their tables', () => {
		page(`<p><button type="button" data-dt-action="greet">Greet</button></p>${fixture('paged.html')}`);

		expect(click($('p button'))).toBe(false);
		expect(click($('td.name'))).toBe(false);
		expect(click($('table'))).toBe(false);
		document.body.firstElementChild!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		document.dispatchEvent(new MouseEvent('click'));
		expect(server.fired).toEqual([]);
	});

	it('send the action a checkbox names as it is checked, and the other as it is unchecked', () => {
		page(fixture('paged.html'));
		const row = $<HTMLInputElement>('tr[data-key="3"] input');
		const all = $<HTMLInputElement>('input.ant-data-table-select-page');

		expect(click(row)).toBe(false);
		expect(row.checked).toBe(true);
		toggle(row, false);
		toggle(all, true);
		toggle(all, false);

		expect(sent()).toEqual([
			{ action: '_antilia-select', key: '3' },
			{ action: '_antilia-deselect', key: '3' },
			{ action: '_antilia-select-page' },
			{ action: '_antilia-deselect-page' }
		]);
	});

	it('send the same action both ways for a checkbox that names one, and none for other inputs', () => {
		page(fixture('paged.html'));
		const cell = $('tr[data-key="1"] td.name');
		cell.innerHTML = '<input type="checkbox" data-dt-action="star"><input type="text" data-dt-action="name">' +
			'<input type="checkbox">';
		const [star, text, plain] = Array.from(cell.querySelectorAll('input'));

		toggle(star, true);
		toggle(star, false);
		text.dispatchEvent(new Event('change', { bubbles: true }));
		toggle(plain, true);
		$('table').dispatchEvent(new Event('change', { bubbles: true }));

		expect(sent()).toEqual([
			{ action: 'star', key: '1' },
			{ action: 'star', key: '1' }
		]);
	});

	it('send no key for the actions of a table in a row of another', () => {
		page(fixture('paged.html'));
		const cell = $('tr[data-key="1"] td.name');
		cell.innerHTML = fixture('single.html').replace('id="people"', 'id="inner"');
		const inner = $('#inner');

		click($('a.next', inner));
		click($('tr[data-key="2"] button', inner));

		expect(server.fired.map(({ element }) => element)).toEqual([inner, inner]);
		expect(sent()).toEqual([{ action: '_bails-next' }, { action: 'greet', key: '2' }]);
	});

	it('show the checkbox of the page indeterminate while some of its rows are selected, after each update too', () => {
		page(fixture('selected-some.html'));
		const box = () => $<HTMLInputElement>('input.ant-data-table-select-page');

		expect(box().indeterminate).toBe(true);

		update(fixture('selected-all.html'));
		expect(box().checked).toBe(true);
		expect(box().indeterminate).toBe(false);

		document.querySelector('table')!.outerHTML = fixture('selected-some.html');
		expect(box().indeterminate).toBe(false);
		server.done(document.body, 'success');
		expect(box().indeterminate).toBe(false);
		server.done(document.body);
		expect(box().indeterminate).toBe(true);
	});
});

describe('an infinite table', () => {
	beforeEach(() => {
		(window as { IntersectionObserver?: unknown }).IntersectionObserver = Observer;
	});

	it('loads its next rows as its last row comes into sight, once until the answer', () => {
		page(fixture('infinite.html'));
		const more = $('tr.ant-data-table-more');
		const observer = Observer.last!;

		expect([...observer.watched]).toEqual([more]);
		observer.see(more, false);
		expect(server.fired).toEqual([]);

		observer.see(more);
		observer.see(more);
		expect(sent()).toEqual([{ action: '_antilia-more' }]);
		expect(server.fired[0].element).toBe($('table'));
	});

	it('watches its last row anew after the answer, which loads more while it is still in sight', () => {
		page(fixture('infinite.html'));
		const observer = Observer.last!;
		observer.see($('tr.ant-data-table-more'));

		const fresh = update(fixture('infinite.html'));
		const more = $('tr.ant-data-table-more', fresh);
		expect([...observer.watched]).toEqual([more]);
		observer.see(more);

		expect(sent()).toEqual([{ action: '_antilia-more' }, { action: '_antilia-more' }]);
	});

	it('stops watching the last row an update takes out, and has none once it shows all its rows', () => {
		page(fixture('infinite.html'));
		const observer = Observer.last!;
		const more = $('tr.ant-data-table-more');

		server.removing.forEach((listener) => listener(more));
		expect(observer.watched.size).toBe(0);
		observer.watched.add(more);
		server.removing.forEach((listener) => listener($('tbody')));
		expect(observer.watched.size).toBe(0);

		update(fixture('infinite-all.html'));
		expect(observer.watched.size).toBe(0);
	});

	it('sends nothing for a last row out of the page, outside a table, without its link, or the server did not take', () => {
		page(fixture('infinite.html'));
		const observer = Observer.last!;
		const more = $('tr.ant-data-table-more');
		const loose = document.createElement('div');
		loose.innerHTML = '<a data-dt-action="_antilia-more">More</a>';

		more.remove();
		observer.see(more);
		observer.see(loose);
		document.body.innerHTML = fixture('infinite.html');
		const fresh = $('tr.ant-data-table-more');
		fresh.querySelector('a')!.removeAttribute('data-dt-action');
		observer.see(fresh);
		expect(server.fired).toEqual([]);

		document.body.innerHTML = fixture('infinite.html');
		server.firing = false;
		observer.see($('tr.ant-data-table-more'));
		observer.see($('tr.ant-data-table-more'));
		expect(sent()).toEqual([{ action: '_antilia-more' }, { action: '_antilia-more' }]);
	});

	it('keeps its link to follow where the browser watches nothing', () => {
		delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
		page(fixture('infinite.html'));

		server.removing.forEach((listener) => listener($('tr.ant-data-table-more')));
		update(fixture('infinite.html'));
		expect(Observer.last).toBeNull();
		expect(server.fired).toEqual([]);
		expect(click($('tr.ant-data-table-more a'))).toBe(true);
		expect(sent()).toEqual([{ action: '_antilia-more' }]);
	});
});

describe('the focus', () => {
	it('goes back to the like of the element an update took away: same action, same row', () => {
		page(fixture('paged.html'));
		$('tr[data-key="2"] button').focus();

		const fresh = update(fixture('paged.html'));

		expect(document.activeElement).toBe($('tr[data-key="2"] button', fresh));
	});

	it('goes to an enabled element of the same action when the row is gone or its action disabled', () => {
		page(fixture('disabled.html'));
		$('tr[data-key="9"] button').focus();
		update(fixture('paged.html'));
		expect(document.activeElement).toBe($('tr[data-key="1"] button'));

		document.body.innerHTML = fixture('disabled.html');
		const greet = $('tr[data-key="8"] button');
		greet.focus();
		greet.setAttribute('aria-disabled', 'true');
		server.done(greet);
		expect(document.activeElement).toBe($('tr[data-key="9"] button'));
	});

	it('goes to the table when nothing of the same action is left, or the element had none', () => {
		page(fixture('paged.html'));
		$('tr[data-key="1"] button').focus();
		update(fixture('empty.html'));
		expect(document.activeElement).toBe($('table'));
		expect($('table').getAttribute('tabindex')).toBe('-1');

		document.body.innerHTML = fixture('paged.html');
		const cell = $('tr[data-key="1"] td.name');
		cell.tabIndex = 0;
		cell.focus();
		update(fixture('paged.html'));
		expect(document.activeElement).toBe($('table'));
		expect(document.body.innerHTML.trim()).toBe(fixture('refocused.html').trim());
		expect(checkFixture(CONTRACT, 'refocused', document.body.innerHTML)).toEqual([]);
	});

	it('keeps the tabindex a table has of its own', () => {
		page(fixture('paged.html'));
		$('tr[data-key="1"] button').focus();
		update(fixture('empty.html').replace('id="people"', 'id="people" tabindex="0"'));

		expect(document.activeElement).toBe($('table'));
		expect($('table').getAttribute('tabindex')).toBe('0');
	});

	it('stays where the user put it, and where the element still is', () => {
		page(`<button type="button" id="outside">Outside</button>${fixture('paged.html')}`);
		$('tr[data-key="1"] button').focus();
		server.done($('table'));
		expect(document.activeElement).toBe($('tr[data-key="1"] button'));

		$('tr[data-key="2"] button').focus();
		const old = $('table');
		$('#outside').addEventListener('focusin', (event) => event.stopPropagation());
		$('#outside').focus();
		old.remove();
		server.done(document.body);
		expect(document.activeElement).toBe($('#outside'));
	});

	it('is left alone for a table without an id, one gone, or an id that is no table\'s', () => {
		page(fixture('paged.html').replace(' id="people"', ''));
		$('tr[data-key="1"] button').focus();
		update(fixture('paged.html').replace(' id="people"', ''));
		expect(document.activeElement).toBe(document.body);

		document.body.innerHTML = fixture('paged.html');
		$('tr[data-key="1"] button').focus();
		document.body.innerHTML = '<p id="people">Gone</p>';
		server.done(document.body);
		expect(document.activeElement).toBe(document.body);

		document.body.innerHTML = fixture('paged.html');
		$('tr[data-key="1"] button').focus();
		$('a.next').focus();
		$('a.next').blur();
		document.body.innerHTML = '';
		server.done(document.body);
		expect(document.activeElement).toBe(document.body);
	});

	it('forgets an element outside the tables', () => {
		page(`<button type="button" id="outside">Outside</button>${fixture('paged.html')}`);
		$('tr[data-key="1"] button').focus();
		$('#outside').focus();
		$('#outside').remove();

		update(fixture('paged.html'));

		expect(document.activeElement).toBe(document.body);
	});
});

describe('the call antilia-table-top', () => {
	it('is registered by its name', () => {
		page(fixture('paged.html'));

		expect(TOP).toBe('antilia-table-top');
		expect(server.adapter.register).toHaveBeenCalledWith(TOP, expect.any(Function));
		expect(server.adapter.register).toHaveBeenCalledWith(ROWS_CALL, expect.any(Function));
		expect(CONTRACT.calls).toEqual([{ name: TOP, fields: ['id'] }, { name: ROWS_CALL, fields: ['id', 'answer', 'row'] }]);
		expect(CONTRACT.events).toEqual([{ name: EVENT, part: 'root', fields: ['action', 'key', 'value'] }]);
	});

	it('scrolls the table of the id back into sight when its top is above the window', () => {
		page(fixture('paged.html'));
		const scroll = vi.fn();
		const element = $('table');
		element.scrollIntoView = scroll;
		const top = vi.spyOn(element, 'getBoundingClientRect');

		top.mockReturnValue({ top: 20 } as DOMRect);
		server.call({ id: 'people' });
		expect(scroll).not.toHaveBeenCalled();

		top.mockReturnValue({ top: -300 } as DOMRect);
		server.call({ id: 'people' });
		expect(scroll).toHaveBeenCalledWith({ block: 'start' });
	});

	it('scrolls nothing for an argument without an id, or an id that is no table\'s', () => {
		page(`<p id="other">Other</p>${fixture('paged.html')}`);
		const scroll = vi.fn();
		for (const element of [$('table'), $('#other')]) {
			element.scrollIntoView = scroll;
			vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ top: -300 } as DOMRect);
		}

		for (const sent of ['people', null, undefined, 3, {}, { id: 3 }, { id: 'other' }, { id: 'missing' }, ['people']]) {
			server.call(sent);
		}

		expect(scroll).not.toHaveBeenCalled();
	});
});

/** Gives the element the box it lays out at, which the tests' browser does not. */
function box(element: Element, width: number, top = 0, height = 20): void {
	vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
		{ width, height, top, left: 0, right: width, bottom: top + height, x: 0, y: top, toJSON: () => ({}) } as DOMRect);
}

/** Gives the element its sizes, which the tests' browser does not lay out. */
function sized(element: Element, sizes: Partial<Record<'offsetWidth' | 'clientWidth' | 'offsetHeight' | 'clientHeight', number>>): void {
	for (const [name, value] of Object.entries(sizes)) {
		Object.defineProperty(element, name, { configurable: true, get: () => value });
	}
}

describe('the navigation', () => {
	it('sends the action of a page\'s number, and of the rows per page with the value chosen', () => {
		page(fixture('navigated.html'));
		const rows = $<HTMLSelectElement>('select[data-dt-action]');

		click($('.goto a[data-dt-action="_antilia-page:1"]'));
		click($('.goto a[aria-current="page"]'));
		expect(click(rows)).toBe(false);
		rows.value = '1';
		rows.dispatchEvent(new Event('change', { bubbles: true }));

		expect(sent()).toEqual([{ action: '_antilia-page:1' }, { action: '_antilia-rows-per-page', value: '1' }]);
	});

	it('sends the actions of the toolbar, the selection\'s clearing and the selection bar', () => {
		page(fixture('page-selected.html'));

		click($('.ant-data-table-actions button[data-dt-action="_antilia-toolbar:0"]'));
		click($('button.ant-data-table-selection-clear'));
		click($('tr.ant-data-table-selection-toolbar:not([hidden]) a'));

		expect(sent()).toEqual([
			{ action: '_antilia-toolbar:0' },
			{ action: '_antilia-clear-selection' },
			{ action: '_antilia-select-all' }
		]);
	});

	it('sends no value longer than the most, nor a disabled choice\'s, nor that of a <select> outside its tables', () => {
		page(`<select data-dt-action="outside"><option value="a">a</option></select>${fixture('navigated.html')}`);
		const rows = $<HTMLSelectElement>('table select[data-dt-action]');
		rows.add(new Option('long', 'x'.repeat(VALUE_MOST + 1)));
		rows.add(new Option('most', 'y'.repeat(VALUE_MOST)));

		rows.value = 'x'.repeat(VALUE_MOST + 1);
		rows.dispatchEvent(new Event('change', { bubbles: true }));
		rows.setAttribute('aria-disabled', 'true');
		rows.value = '1';
		rows.dispatchEvent(new Event('change', { bubbles: true }));
		$('body > select').dispatchEvent(new Event('change', { bubbles: true }));
		rows.removeAttribute('aria-disabled');
		rows.value = 'y'.repeat(VALUE_MOST);
		rows.dispatchEvent(new Event('change', { bubbles: true }));

		expect(sent()).toEqual([{ action: '_antilia-rows-per-page', value: 'y'.repeat(VALUE_MOST) }]);
	});
});

describe('the selection', () => {
	it('is shown at once: the row selected, the page\'s checkbox mixed, then checked', () => {
		page(fixture('navigated.html'));
		const all = $<HTMLInputElement>('input.ant-data-table-select-page');

		toggle($<HTMLInputElement>('tr[data-key="1"] input'), false);
		expect($('tr[data-key="1"]').classList.contains('selected')).toBe(false);
		expect([all.checked, all.indeterminate]).toEqual([false, true]);

		toggle($<HTMLInputElement>('tr[data-key="1"] input'), true);
		toggle($<HTMLInputElement>('tr[data-key="3"] input'), true);
		expect(Array.from(document.querySelectorAll('tr.selected')).map((row) => row.getAttribute('data-key')))
			.toEqual(['1', '2', '3']);
		expect([all.checked, all.indeterminate]).toEqual([true, false]);
		expect(sent()).toEqual([
			{ action: '_antilia-deselect', key: '1' },
			{ action: '_antilia-select', key: '1' },
			{ action: '_antilia-select', key: '3' }
		]);
	});

	it('of the page checks and unchecks every row of it, not those of a table in a cell', () => {
		page(fixture('navigated.html'));
		$('tr[data-key="2"] td:nth-child(2)').innerHTML = fixture('paged.html').replace('id="people"', 'id="inner"');
		const all = $<HTMLInputElement>('#people > thead input.ant-data-table-select-page');

		toggle(all, true);
		const inner = $<HTMLInputElement>('#inner tr[data-key="1"] input');
		expect(Array.from(document.querySelectorAll('#people tr[data-key].selected'))).toHaveLength(3);
		expect([inner.checked, inner.closest('tr')!.classList.contains('selected')]).toEqual([false, false]);

		toggle(all, false);
		expect(document.querySelectorAll('#people tr.selected')).toHaveLength(0);
		expect([all.checked, all.indeterminate]).toEqual([false, false]);
	});

	it('of one row at a time leaves the others unchecked, and shows the classes the table names', () => {
		page(fixture('navigated.html').replace('id="people"', 'id="people" data-dt-selection="one" ' +
			'data-dt-selected-class="selected table-active"'));

		toggle($<HTMLInputElement>('tr[data-key="3"] input'), true);

		expect(Array.from(document.querySelectorAll('tr[data-key]')).map((row) => row.className))
			.toEqual(['even', 'odd', 'even selected table-active']);
		expect(Array.from(document.querySelectorAll<HTMLInputElement>('tr[data-key] input')).map((each) => each.checked))
			.toEqual([false, false, true]);
	});
});

describe('the checkbox of the page', () => {
	it('follows the rows\' boxes after an update that replaced the rows alone', () => {
		page(fixture('paged.html'));
		const all = $<HTMLInputElement>('input.ant-data-table-select-page');
		const boxes = () => Array.from(document.querySelectorAll<HTMLInputElement>('tr[data-key] input'));

		boxes().forEach((box) => box.setAttribute('checked', ''));
		server.done($('table'));
		expect([all.checked, all.indeterminate]).toEqual([true, false]);

		boxes()[1].removeAttribute('checked');
		boxes()[1].checked = false;
		server.done($('table'));
		expect([all.checked, all.indeterminate]).toEqual([false, true]);

		boxes().forEach((box) => (box.checked = false));
		server.done($('table'));
		expect([all.checked, all.indeterminate]).toEqual([false, false]);
	});

	it('is left as the server wrote it in a table whose rows have no boxes', () => {
		page(fixture('paged.html'));
		const all = $<HTMLInputElement>('input.ant-data-table-select-page');
		document.querySelectorAll('tr[data-key] input').forEach((box) => box.remove());
		all.checked = true;

		server.done($('table'));
		expect(all.checked).toBe(true);
	});
});

describe('the column chooser', () => {
	it('ticks the columns, and sends those chosen as it applies them, then closes', () => {
		page(fixture('chooser-open.html'));
		const chooser = $<HTMLDetailsElement>('details');
		const apply = $<HTMLButtonElement>('button[data-dt-apply]');

		click($('[data-dt-column="1"] span'));
		click($('[data-dt-column="2"]'));
		expect(apply.disabled).toBe(false);
		expect(Array.from(document.querySelectorAll('[data-dt-column]')).map((each) => each.getAttribute('aria-pressed')))
			.toEqual(['false', 'true']);
		expect(server.fired).toEqual([]);

		expect(click(apply)).toBe(true);
		expect(sent()).toEqual([{ action: '_antilia-show-columns', value: '2' }]);
		expect(chooser.open).toBe(false);
	});

	it('cannot apply without a column chosen', () => {
		page(fixture('chooser-open.html'));

		click($('[data-dt-column="1"]'));

		expect($<HTMLButtonElement>('button[data-dt-apply]').disabled).toBe(true);
	});

	it('stays open while the server did not take the columns', () => {
		page(fixture('chooser-open.html'));
		server.firing = false;

		click($('button[data-dt-apply]'));

		expect($<HTMLDetailsElement>('details').open).toBe(true);
	});

	it('closes on Escape, giving its toggle the focus, and on a click outside it', () => {
		page(fixture('chooser-open.html'));
		const chooser = $<HTMLDetailsElement>('details');
		const column = $<HTMLButtonElement>('[data-dt-column="1"]');
		column.focus();

		column.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		expect([chooser.open, document.activeElement]).toEqual([false, $('summary')]);

		chooser.open = true;
		click(column);
		expect(chooser.open).toBe(true);
		click($('tr[data-key="1"] td:nth-child(2)'));
		expect(chooser.open).toBe(false);
		chooser.open = true;
		document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(chooser.open).toBe(false);
		expect(server.fired).toEqual([]);
	});
});

describe('the overlay', () => {
	it('sends its closing action on Escape, unless a field in it changed', () => {
		page(fixture('overlaid.html').replace('<div>Greet', '<div><input type="text" value="kept">'));
		const field = $<HTMLInputElement>('caption input');
		const escape = () => {
			const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
			field.dispatchEvent(event);
			return event.defaultPrevented;
		};

		expect(escape()).toBe(true);
		field.value = 'changed';
		expect(escape()).toBe(true);
		field.value = 'kept';
		field.setAttribute('data-dt-changed', '');
		escape();
		field.removeAttribute('data-dt-changed');
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

		expect(sent()).toEqual([{ action: '_antilia-close-overlay' }]);
	});

	it('counts as changed a box ticked and an option chosen, not a list as the server wrote it', () => {
		page(fixture('overlaid.html').replace('<div>Greet', '<div><input type="checkbox"><select><option>a</option>' +
			'<option>b</option></select><select><option>c</option><option selected="">d</option></select>' +
			'<select multiple=""><option>e</option></select>'));
		const shown = $('.ant-data-table-overlay-window');
		const escape = () => shown.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		const [first, second] = Array.from(document.querySelectorAll('caption select')) as HTMLSelectElement[];
		const tick = $<HTMLInputElement>('caption input');

		escape();
		tick.checked = true;
		escape();
		tick.checked = false;
		first.value = 'b';
		escape();
		first.value = 'a';
		second.value = 'c';
		escape();

		expect(sent()).toEqual([{ action: '_antilia-close-overlay' }]);
	});

	it('sends nothing on Escape while it is hidden, or out of its table', () => {
		page(`<p><input></p>${fixture('navigated.html')}`);

		$('caption .ant-data-table-overlay-window').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		$('p input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

		expect(server.fired).toEqual([]);
	});

	it('shows its window where the table is in sight, and leaves that over the page to its style sheet', () => {
		document.body.innerHTML = fixture('overlaid.html');
		box($('table'), 800, -300);
		sized($('table'), { offsetHeight: 1000 });
		sized($('.ant-data-table-overlay-window'), { offsetHeight: 200 });
		stop = startDataTable(server.adapter);
		expect($('.ant-data-table-overlay-window').style.top).toBe('316px');

		update(fixture('overlaid-page.html'));
		expect($('.ant-data-table-overlay-window').style.top).toBe('');
	});

	it('keeps its window in the table, low as it is', () => {
		document.body.innerHTML = fixture('overlaid.html');
		box($('table'), 800, -900);
		sized($('table'), { offsetHeight: 1000 });
		sized($('.ant-data-table-overlay-window'), { offsetHeight: 200 });
		stop = startDataTable(server.adapter);

		expect($('.ant-data-table-overlay-window').style.top).toBe('784px');
	});
});

/** A ResizeObserver that tells what the test says changed size. */
class Resizes {
	static last: Resizes | null = null;
	readonly watched = new Set<Element>();
	disconnected = 0;

	constructor(readonly callback: (entries: ResizeObserverEntry[]) => void) {
		Resizes.last = this;
	}

	observe(element: Element): void {
		this.watched.add(element);
	}

	unobserve(element: Element): void {
		this.watched.delete(element);
	}

	disconnect(): void {
		this.disconnected++;
		this.watched.clear();
	}

	/** Tells that the elements changed size. */
	resize(...elements: Element[]): void {
		this.callback(elements.map((target) => ({ target }) as unknown as ResizeObserverEntry));
	}
}

describe('a body of a height', () => {
	/** Puts the table of a body of the height in a page, with header cells of the widths, then starts it. */
	function scrolled(height = '320px', widths = [30, 200, 100, 80, 40]): void {
		document.body.innerHTML = fixture('scrolled.html').replace('320px', height);
		Array.from(document.querySelectorAll('tr.ant-data-table-headers > th')).forEach((cell, index) =>
			box(cell, widths[index]));
		sized($('.ant-data-table-body'), { offsetWidth: 450, clientWidth: 440 });
		stop = startDataTable(server.adapter);
	}

	/** @returns the widths of the columns of the table of the rows */
	function cols(): string[] {
		return Array.from(document.querySelectorAll<HTMLElement>('table.ant-data-table-rows col')).map((col) => col.style.width);
	}

	afterEach(() => {
		delete (window as { ResizeObserver?: unknown }).ResizeObserver;
		Resizes.last = null;
	});

	it('is as high as it says, its columns as wide as the header cells, the filler\'s less the scroll bar', () => {
		scrolled();
		const rows = $('table.ant-data-table-rows');

		expect($('.ant-data-table-body').style.height).toBe('320px');
		expect(cols()).toEqual(['30px', '200px', '100px', '80px', '30px']);
		// the browser's border spacing of tables, 2px, around and between the 5 columns
		expect([rows.style.width, rows.style.marginLeft, rows.style.borderSpacing]).toEqual(['452px', '-2px', '2px']);
		expect(rows.className).toBe('ant-data-table ant-data-table-rows');
	});

	it('takes no height that is not of the pattern, nor one in a script\'s CSS', () => {
		for (const height of ['320', '1e3px', '12345px', 'calc(100vh - 1px)', '10px;color:red', 'auto']) {
			scrolled(height);
			expect($('.ant-data-table-body').style.height, height).toBe('');
			stop!();
		}
	});

	it('takes a share of its parent\'s height when the parent has one of its own', () => {
		document.body.innerHTML = `<div id="parent">${fixture('scrolled.html').replace('320px', '50%')}</div>`;
		const parent = $('#parent');
		Object.defineProperty(parent, 'clientHeight', { configurable: true, get: () => 600 });
		stop = startDataTable(server.adapter);
		expect($('.ant-data-table-body').style.height).toBe('300px');
		expect($('table').getAttribute('style')).toBe('');
		stop!();

		Object.defineProperty(parent, 'clientHeight', {
			configurable: true,
			get: () => ($('table').style.display === 'none' ? 0 : 600)
		});
		stop = startDataTable(server.adapter);
		expect($('.ant-data-table-body').style.height).toBe('');
	});

	it('gives the table of the rows the classes scripts give the table', () => {
		scrolled();
		$('table').classList.add('antilia-resizable-columns');

		update($('table').outerHTML);

		expect($('table.ant-data-table-rows').className)
			.toBe('ant-data-table antilia-resizable-columns ant-data-table-rows');
	});

	it('is laid out anew as the table or a header cell changes size, until the module stops', () => {
		(window as { ResizeObserver?: unknown }).ResizeObserver = Resizes;
		scrolled();
		const observer = Resizes.last!;
		const headers = Array.from(document.querySelectorAll('tr.ant-data-table-headers > th'));
		expect(observer.watched).toEqual(new Set([$('table'), ...headers]));

		box(headers[1], 250);
		observer.resize(headers[1], headers[2]);
		expect(cols()).toEqual(['30px', '250px', '100px', '80px', '30px']);

		document.body.innerHTML = '';
		observer.resize(headers[1]);
		stop!();
		expect(observer.disconnected).toBeGreaterThan(0);
		expect(observer.watched.size).toBe(0);
	});

	it('fits the columns of its colgroup to its rows once, as wide as their content', () => {
		document.body.innerHTML = fixture('scrolled.html').replace('<thead>',
			'<colgroup class="ant-data-table-colgroup"><col><col><col><col><col></colgroup><thead>');
		const measured = [40, 120, 60, 50, 10];
		vi.spyOn(HTMLTableRowElement.prototype, 'insertCell');
		const original = HTMLElement.prototype.getBoundingClientRect;
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			const copies = this.closest('table.ant-data-table-rows > thead > tr');
			const index = copies ? Array.from(copies.children).indexOf(this) : -1;
			return index >= 0 ? ({ width: measured[index] } as DOMRect) : original.call(this);
		});
		stop = startDataTable(server.adapter);
		const table = $('table');

		expect(Array.from(document.querySelectorAll<HTMLElement>('colgroup.ant-data-table-colgroup col'))
			.map((col) => col.style.width)).toEqual(['40px', '120px', '60px', '50px', '10px']);
		expect([table.style.tableLayout, table.style.width]).toEqual(['fixed', '280px']);
		expect(document.querySelector('table.ant-data-table-rows > thead')).toBeNull();
		expect($('.ant-data-table-body').getAttribute('style')).toBe('height: 320px;');

		measured[0] = 400;
		server.done(table);
		expect(table.style.width).toBe('280px');
	});
});

describe('the measure of resizable columns', () => {
	/** Puts the table of a body of a height in a page, its header cells' copies as wide as `measured`. */
	function measuring(measured: number[]): HTMLTableCellElement[] {
		document.body.innerHTML = fixture('scrolled.html');
		const original = HTMLElement.prototype.getBoundingClientRect;
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			const copies = this.closest('table.ant-data-table-rows > thead > tr');
			const index = copies ? Array.from(copies.children).indexOf(this) : -1;
			return index >= 0 ? ({ width: measured[index] } as DOMRect) : original.call(this);
		});
		return Array.from(document.querySelectorAll<HTMLTableCellElement>('tr.ant-data-table-headers > th'));
	}

	it('takes the widths of the header cells\' copies above the rows, then takes the copies away', () => {
		const cells = measuring([40, 120, 60, 50, 10]);
		const rows = $('table.ant-data-table-rows');

		expect(measureColumns(cells.slice(1, 3))).toEqual([120, 60]);
		expect(measureColumns(cells, true)).toEqual([40, 120, 60, 50, 10]);
		expect(rows.querySelector('thead')).toBeNull();
		expect([rows.style.width, rows.style.tableLayout]).toEqual(['', '']);
	});

	it('gives a cell of another row its own width, and none for cells out of a table with a body of a height', () => {
		const cells = measuring([40, 120, 60, 50, 10]);
		const other = document.createElement('th');
		$('tr.ant-data-table-headers').after(document.createElement('tr'));
		$('tr.ant-data-table-headers + tr').appendChild(other);
		other.getBoundingClientRect = () => ({ width: 7 }) as DOMRect;

		expect(measureColumns([cells[0], other])).toEqual([40, 7]);
		expect(measureColumns([])).toEqual([]);
		document.body.innerHTML = fixture('paged.html');
		expect(measureColumns(Array.from(document.querySelectorAll('th')))).toEqual([]);
		expect(measureColumns([document.createElement('th')])).toEqual([]);
	});
});

describe('the columns of a colgroup', () => {
	it('are as wide as they say, in a table as wide as its parent', () => {
		page(fixture('proportioned.html'));
		const table = $('table');

		expect(Array.from(document.querySelectorAll<HTMLElement>('col')).map((col) => col.style.width))
			.toEqual(['10%', '40%', '25%', '25%']);
		expect([table.style.tableLayout, table.style.width]).toEqual(['fixed', '100%']);
	});

	it('take no width that is not of the pattern', () => {
		page(fixture('proportioned.html').replace('"40%"', '"40"').replace('"25%"', '"expression(1)"'));

		expect(Array.from(document.querySelectorAll<HTMLElement>('col')).map((col) => col.style.width))
			.toEqual(['10%', '', '', '25%']);
	});

	it('are left alone without widths nor a body of a height', () => {
		page(fixture('proportioned.html').replace(/ data-dt-width="[^"]*"/g, '').replace(' data-dt-fill=""', ''));

		expect($('table').getAttribute('style')).toBeNull();
	});

	it('fit the share of their content in a table as wide as its parent', () => {
		document.body.innerHTML = fixture('scrolled.html').replace('id="people"', 'id="people" data-dt-fill=""')
			.replace('<thead>', '<colgroup class="ant-data-table-colgroup"><col><col><col><col><col></colgroup><thead>');
		const original = HTMLElement.prototype.getBoundingClientRect;
		vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
			return this.closest('table.ant-data-table-rows > thead') ? ({ width: 50 } as DOMRect) : original.call(this);
		});
		stop = startDataTable(server.adapter);

		expect(Array.from(document.querySelectorAll<HTMLElement>('colgroup.ant-data-table-colgroup col'))
			.map((col) => col.style.width)).toEqual(['20%', '20%', '20%', '20%', '20%']);
		expect($('table').style.width).toBe('100%');
	});
});

describe('the patterns of the layout', () => {
	it('are the contract\'s', () => {
		const rule = (part: string, attribute: string) =>
			CONTRACT.parts.find(({ name }) => name === part)!.attributes![attribute].pattern;

		expect(rule('body', 'data-dt-body-height')).toBe(HEIGHT_PATTERN.source);
		expect(rule('column', 'data-dt-width')).toBe(WIDTH_PATTERN.source);
	});
});

describe('the module', () => {
	it('starts a document once', () => {
		page(fixture('paged.html'));

		expect(startDataTable(server.adapter)).toBe(stop);
		click($('a.next'));

		expect(server.fired).toHaveLength(1);
		expect(server.adapter.register).toHaveBeenCalledTimes(2);
	});

	it('stops listening, calling and watching, once', () => {
		(window as { IntersectionObserver?: unknown }).IntersectionObserver = Observer;
		page(fixture('infinite.html'));
		const observer = Observer.last!;

		stop!();
		stop!();
		click($('a.ant-data-table-sort'));
		toggle($<HTMLInputElement>('tr[data-key="1"] input'), true);

		expect(server.fired).toEqual([]);
		expect(observer.disconnected).toBe(true);
		expect(server.stopped).toEqual([`register ${TOP}`, `register ${ROWS_CALL}`, 'call', 'removing']);

		stop = startDataTable(server.adapter);
		click($('a.ant-data-table-sort'));
		expect(server.fired).toHaveLength(1);
	});

	it('starts another document apart', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('paged.html');
		page(fixture('paged.html'));
		const own = startDataTable(server.adapter, other);

		click($('a.next', other));
		const box = $<HTMLInputElement>('tr[data-key="1"] input', other);
		box.checked = true;
		box.dispatchEvent(new Event('change', { bubbles: true }));

		expect(server.fired.map(({ element }) => element)).toEqual([$('table', other), $('table', other)]);
		own();
		click($('a.next', other));
		expect(server.fired).toHaveLength(2);
	});
});

const ANSWERS = import.meta.glob<unknown>('../contract/data-table/rows/answer-*.json', { import: 'default',
	eager: true });

function answer(name: string): Record<string, unknown> {
	return structuredClone(ANSWERS[`../contract/data-table/rows/${name}`]) as Record<string, unknown>;
}

function answering(body: unknown, init: ResponseInit = {}): ReturnType<typeof vi.fn> {
	const fetched = vi.fn(() => Promise.resolve(new Response(typeof body === 'string' ? body : JSON.stringify(body),
		{ status: 200, headers: { 'Content-Type': 'application/json;charset=UTF-8' }, ...init })));
	vi.stubGlobal('fetch', fetched);
	return fetched;
}

function tableOf(name: string): HTMLElement {
	const holder = document.createElement('div');
	holder.innerHTML = fixture(name);
	return holder.firstElementChild as HTMLElement;
}

function settled(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

async function idle(): Promise<void> {
	await vi.waitFor(() => expect($('table').hasAttribute('aria-busy')).toBe(false));
	await settled();
}

function templated(row: string, attributes = ''): string {
	return fixture('json-loading.html').replace(/<template([^>]*)><tr>.*<\/tr><\/template>/,
		`<template$1${attributes}><tr>${row}</tr></template>`);
}

function rowAnswer(data: Record<string, unknown>, more: Record<string, unknown> = {}): Record<string, unknown> {
	return { rows: [{ key: '1', number: 1, data, ...more }], itemCount: 900, currentPage: 0 };
}

describe('a table of a row template', () => {
	it('fetches its rows while it is busy, and shows them as the server writes them', async () => {
		const fetched = answering(answer('answer-page.json'));
		page(fixture('json-loading.html'));
		await idle();

		expect($('table').isEqualNode(tableOf('json-paged.html'))).toBe(true);
		expect(checkFixture(CONTRACT, 'json-paged', document.body.innerHTML)).toEqual([]);
		expect(fetched).toHaveBeenCalledTimes(1);
		const [url, init] = fetched.mock.calls[0] as unknown as [string, RequestInit];
		expect(url).toBe('/people/rows?first=0&count=3');
		expect(init).toMatchObject({ credentials: 'same-origin', cache: 'no-store',
			headers: { 'X-Checked': 'yes', Accept: 'application/json' } });
		expect($<HTMLInputElement>('input.ant-data-table-select-page').indeterminate).toBe(true);
		expect(server.fired).toEqual([]);
	});

	it('fetches nothing while it is not busy, and writes nothing into it', async () => {
		page(fixture('json-paged.html'));
		await settled();

		expect(fetch).not.toHaveBeenCalled();
		expect(document.body.innerHTML).toBe(fixture('json-paged.html'));
	});

	it('takes the rows of the call, or fetches them again without, all those shown', async () => {
		page(fixture('json-loading.html'));
		const pending = (vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit])[1].signal!;

		server.call({ id: 'people', answer: answer('answer-page.json') }, ROWS_CALL);

		expect(pending.aborted).toBe(true);
		expect($('table').isEqualNode(tableOf('json-paged.html'))).toBe(true);

		const fetched = answering(answer('answer-page.json'));
		const template = $('template');
		template.setAttribute('data-dt-count', '2');
		server.call({ id: 'people' }, ROWS_CALL);
		await idle();
		expect(fetched.mock.calls[0]).toEqual(['/people/rows?first=0&count=3', expect.anything()]);
		expect($('table').isEqualNode(tableOf('json-paged.html').cloneNode(true))).toBe(false);
		template.setAttribute('data-dt-count', '3');
		expect($('table').isEqualNode(tableOf('json-paged.html'))).toBe(true);
	});

	it('leaves a call alone that names no table of a row template', () => {
		page(fixture('paged.html') + fixture('json-paged.html').replace('id="people"', 'id="json"'));

		for (const sent of [null, 'people', { id: 3 }, { id: 'nobody' }, { id: 'people', answer: answer('answer-empty.json') }]) {
			server.call(sent, ROWS_CALL);
		}

		expect(document.body.innerHTML).toBe(fixture('paged.html') +
			fixture('json-paged.html').replace('id="people"', 'id="json"'));
		expect(fetch).not.toHaveBeenCalled();
	});

	it('keeps its rows and shows the error when the rows are not answered, or not of the shape', async () => {
		const failures: Array<[unknown, ResponseInit?]> = [
			[answer('answer-page.json'), { status: 500 }],
			[answer('answer-page.json'), { headers: { 'Content-Type': 'text/html' } }],
			[answer('answer-page.json'), { headers: { 'Content-Type': 'application/json',
				'Content-Length': String(ANSWER_MOST + 1) } }],
			[`{"rows": [], "itemCount": 0, "pad": "${'x'.repeat(ANSWER_MOST)}"}`],
			['{"rows": ['],
			[{ error: 'The rows could not be loaded.' }],
			[{ ...answer('answer-page.json'), itemCount: -1 }],
			[{ ...answer('answer-page.json'), rows: [{ key: 'x'.repeat(VALUE_MOST + 1), data: {} }] }]
		];
		for (const [body, init] of failures) {
			answering(body, init);
			page(fixture('json-paged.html'));
			server.call({ id: 'people' }, ROWS_CALL);
			await idle();

			expect($('table').isEqualNode(tableOf('json-error.html')), JSON.stringify(init)).toBe(true);
			stop!();
		}
		vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('offline'))));
		page(fixture('json-paged.html'));
		server.call({ id: 'people' }, ROWS_CALL);
		await idle();
		expect($('table').isEqualNode(tableOf('json-error.html'))).toBe(true);
		expect(checkFixture(CONTRACT, 'json-error', document.body.innerHTML)).toEqual([]);

		answering(answer('answer-page.json'));
		server.call({ id: 'people' }, ROWS_CALL);
		await idle();
		expect($('table').isEqualNode(tableOf('json-paged.html'))).toBe(true);
	});

	it('checks an answer of the call as one fetched', () => {
		page(fixture('json-paged.html'));
		const cyclic: Record<string, unknown> = { rows: [], itemCount: 0 };
		cyclic.self = cyclic;

		for (const sent of [{ rows: 'none' }, cyclic, { rows: [], itemCount: 0, pad: 'x'.repeat(ANSWER_MOST) }]) {
			document.body.innerHTML = fixture('json-paged.html');
			server.call({ id: 'people', answer: sent }, ROWS_CALL);
			expect($('table').isEqualNode(tableOf('json-error.html'))).toBe(true);
		}
	});

	it('shows the error at once, and fetches nothing, for rows of another origin', async () => {
		page(fixture('json-loading.html').replace('data-dt-rows="/people/rows"',
			'data-dt-rows="https://elsewhere.example/rows"'));
		server.call({ id: 'people' }, ROWS_CALL);
		await settled();

		expect(fetch).not.toHaveBeenCalled();
		expect($('tr.ant-data-table-rows-error').hidden).toBe(false);
		expect($('table').hasAttribute('aria-busy')).toBe(false);
	});

	it('shows the rows asked for at most, and texts of TEXT_MOST at most', () => {
		page(fixture('json-paged.html'));
		const long = 'é'.repeat(TEXT_MOST + 5);
		const rows = Array.from({ length: 5 }, (_, index) => ({ key: `k${index}`, data: { name: long },
			disabledActions: { greet: long } }));

		server.call({ id: 'people', answer: { rows, itemCount: 900, currentPage: 0 } }, ROWS_CALL);

		expect(Array.from(document.querySelectorAll('tr[data-key]'), (row) => row.getAttribute('data-key')))
			.toEqual(['k0', 'k1', 'k2']);
		expect($('tr[data-key="k0"] td.name').textContent).toBe('é'.repeat(TEXT_MOST));
		expect($<HTMLElement>('tr[data-key="k0"] td.name span').title).toBe('é'.repeat(TEXT_MOST));
		expect($('tr[data-key="k0"] button').getAttribute('aria-description')).toBe('é'.repeat(TEXT_MOST));
		expect($('tr[data-key="k0"]').hasAttribute('data-number')).toBe(false);
		expect(COUNT_MOST).toBe(1000);
	});

	it('asks for COUNT_MOST rows at most', async () => {
		const fetched = answering({ rows: [], itemCount: 900, currentPage: 0 });
		page(fixture('json-loading.html').replace('data-dt-count="3"', 'data-dt-count="5000"'));
		await idle();

		expect(fetched.mock.calls[0]).toEqual([`/people/rows?first=0&count=${COUNT_MOST}`, expect.anything()]);
	});

	it('fills texts, and the attributes it may on the elements it may, of a row\'s values', () => {
		page(templated('<td data-dt-field="a.b"></td><td data-dt-field="@key"></td><td data-dt-field="@selected"></td>'
			+ '<td data-dt-field="flag"></td><td data-dt-field="list.1"></td><td data-dt-field="nested"></td>'
			+ '<td data-dt-field="missing.deep"></td><td data-dt-field="inherited"><b>old</b></td>'
			+ '<td><a href="/x" data-dt-attr-href="javascript:{{a.b}}" data-dt-attr-onclick="{{a.b}}" '
			+ 'data-dt-attr-style="color: red" data-dt-attr-aria-label="Open {{ a.b }}" '
			+ 'data-dt-attr-aria-description="{{a.b}}{{a.b}}" data-dt-attr-value="{{a.b}}" '
			+ 'data-dt-attr-alt="{{a.b}}">a</a></td>'
			+ '<td><input data-dt-attr-value="{{a.b}}" data-dt-attr-alt="{{flag}}"><img alt="" data-dt-attr-alt="{{a.b}}">'
			+ '<option data-dt-attr-value="{{list.0}}"></option><button data-dt-attr-value="{{@number}}"></button></td>'));

		server.call({ id: 'people', answer: rowAnswer({ a: { b: 'B <i>' }, flag: false, list: [7, 8.5],
			nested: { x: 1 } }) }, ROWS_CALL);

		const cells = Array.from(document.querySelectorAll('tr[data-key] td'));
		expect(cells.slice(0, 8).map((cell) => cell.textContent))
			.toEqual(['B <i>', '1', 'false', 'false', '8.5', '', '', '']);
		expect(cells[7].children).toHaveLength(0);
		const link = $('tr[data-key] a');
		expect(link.hasAttribute('href')).toBe(false);
		expect(link.hasAttribute('onclick')).toBe(false);
		expect(link.hasAttribute('style')).toBe(false);
		expect(link.hasAttribute('value')).toBe(false);
		expect(link.hasAttribute('alt')).toBe(false);
		expect(link.getAttribute('aria-label')).toBe('Open B <i>');
		expect(link.getAttribute('aria-description')).toBe('B <i>B <i>');
		expect($('tr[data-key] input').getAttribute('value')).toBe('B <i>');
		expect($('tr[data-key] input').getAttribute('alt')).toBe('false');
		expect($('tr[data-key] img').getAttribute('alt')).toBe('B <i>');
		expect($('tr[data-key] option').getAttribute('value')).toBe('7');
		expect($('tr[data-key] button').getAttribute('value')).toBe('1');
	});

	it('sets a gauge\'s value only to a number in its range', () => {
		const gauges = '<td><progress max="100" value="5" data-dt-attr-value="{{v}}"></progress>'
			+ '<progress data-dt-attr-value="{{v}}"></progress>'
			+ '<meter min="10" max="20" value="15" data-dt-attr-value="{{v}}"></meter></td>';
		const values: Array<[unknown, Array<string | null>]> = [
			[50, ['50', null, null]],
			[0.5, ['0.5', '0.5', null]],
			[15, ['15', null, '15']],
			[-1, [null, null, null]],
			[101, [null, null, null]],
			['1e1', [null, null, null]],
			['', [null, null, null]],
			['abc', [null, null, null]]
		];
		for (const [value, expected] of values) {
			page(templated(gauges));
			server.call({ id: 'people', answer: rowAnswer({ v: value }) }, ROWS_CALL);

			expect(Array.from(document.querySelectorAll('tr[data-key] [data-dt-attr-value]'),
				(gauge) => gauge.getAttribute('value')), String(value)).toEqual(expected);
			stop!();
		}
	});

	it('keeps a link a row fills only as mailto:, tel: or of the page\'s origin', () => {
		const links: Array<[string, string | null | undefined]> = [
			['mailto:{{v}}', 'mailto:ana@example.com?subject=Hi'],
			['MailTo:{{v}}', 'MailTo:ana@example.com?subject=Hi'],
			['tel:{{v}}', 'tel:ana@example.com?subject=Hi'],
			['/people/{{v}}', '/people/ana@example.com?subject=Hi'],
			['{{u}}', null],
			['{{v}}', 'ana@example.com?subject=Hi'],
			['{{w}}', undefined]
		];
		const urls: Array<[unknown, string | null]> = [
			['/people/1?a=1&b=2#c', '/people/1?a=1&b=2#c'],
			['people/1', 'people/1'],
			[`${location.origin}/people/1`, `${location.origin}/people/1`],
			['javascript:alert(1)', null],
			[' JavaScript:alert(1)', null],
			['java\tscript:alert(1)', null],
			['data:text/html,x', null],
			['https://elsewhere.example/x', null],
			['//elsewhere.example/x', null],
			['/\\elsewhere.example/x', null],
			['', null],
			[null, null],
			[7, '7']
		];
		for (const [url, expected] of urls) {
			page(templated(`<td>${links.map(([fill]) => `<a href="/old" data-dt-attr-href="${fill}">a</a>`).join('')}`
				+ '<area href="/old" data-dt-attr-href="{{w}}"><link href="/old" data-dt-attr-href="{{w}}"></td>'));
			server.call({ id: 'people', answer: rowAnswer({ v: 'ana@example.com?subject=Hi', w: url }) }, ROWS_CALL);

			expect(Array.from(document.querySelectorAll('tr[data-key] a'), (link) => link.getAttribute('href')),
				String(url)).toEqual(links.map(([, kept]) => (kept === undefined ? expected : kept)));
			expect($('tr[data-key] area').getAttribute('href'), String(url)).toBe(expected);
			expect($('tr[data-key] link').getAttribute('href'), String(url)).toBe('/old');
			stop!();
		}
	});

	it('adds a row\'s value as a class only when it is a plain token', () => {
		const values: Array<[unknown, string]> = [
			['vip', 'tag vip'],
			['Status_2-b', 'tag Status_2-b'],
			[`a${'b'.repeat(63)}`, `tag a${'b'.repeat(63)}`],
			[`a${'b'.repeat(64)}`, 'tag'],
			['two words', 'tag'],
			['2nd', 'tag'],
			['-a', 'tag'],
			['a"b', 'tag'],
			['', 'tag'],
			[true, 'tag true'],
			[null, 'tag'],
			[{ a: 1 }, 'tag']
		];
		for (const [value, expected] of values) {
			page(templated('<td><span class="tag" data-dt-class="v"></span></td>'));
			server.call({ id: 'people', answer: rowAnswer({ v: value }) }, ROWS_CALL);

			expect($('tr[data-key] span').getAttribute('class'), String(value)).toBe(expected);
			stop!();
		}
		page(templated('<td data-dt-class="@key"><b data-dt-class="a.b" class="x"></b><i data-dt-class="a.b"></i></td>'));
		server.call({ id: 'people', answer: rowAnswer({ a: { b: 'on' } }) }, ROWS_CALL);

		expect($('tr[data-key] td').getAttribute('class')).toBeNull();
		expect($('tr[data-key] b').getAttribute('class')).toBe('x on');
		expect($('tr[data-key] i').getAttribute('class')).toBe('on');
	});

	it('fills the clipboard\'s text of a row as text, cut, and copies a template in a cell as it is', () => {
		const marks = '<template><span class="antilia-clipboard-copied" aria-hidden="true">{{v}}</span>'
			+ '<span data-dt-field="v"></span></template>';
		page(templated(`<td><span data-antilia-copy="old" data-dt-attr-data-antilia-copy="Call {{v}}">x${marks}</span></td>`));
		server.call({ id: 'people', answer: rowAnswer({ v: `<b>${'é'.repeat(TEXT_MOST)}` }) }, ROWS_CALL);

		const copied = $('tr[data-key] span');
		expect(copied.getAttribute('data-antilia-copy')).toBe(`Call <b>${'é'.repeat(TEXT_MOST - 8)}`);
		expect(copied.innerHTML).toBe(`x${marks}`);
		expect($<HTMLTemplateElement>('tr[data-key] template').content.textContent).toBe('{{v}}');
	});

	it('fills a class, links and the clipboard\'s text of rows as the server writes them', () => {
		page(fixture('json-filled.html'));
		Array.from(document.querySelectorAll('tr[data-key]')).forEach((row) => row.remove());

		server.call({ id: 'people', answer: answer('answer-filled.json') }, ROWS_CALL);

		expect(document.body.innerHTML).toBe(fixture('json-filled.html'));
		expect(checkFixture(CONTRACT, 'json-filled', document.body.innerHTML)).toEqual([]);
	});

	it('checks the boxes of data-dt-checked whose value is true', () => {
		page(templated('<td><input type="checkbox" data-dt-checked="on"></td>'));

		for (const [on, checked] of [[true, true], ['true', false], [1, false], [null, false]] as const) {
			server.call({ id: 'people', answer: rowAnswer({ on }) }, ROWS_CALL);
			const box = $<HTMLInputElement>('tr[data-key] input');
			expect([box.checked, box.hasAttribute('checked')], String(on)).toEqual([checked, checked]);
		}
	});

	it('hides and disables only the actions the template has, the text of those that leave it', () => {
		page(templated('<td><button type="button" data-dt-action="open" data-dt-unavailable="text">Open <b>it</b>'
			+ '</button><button type="button" data-dt-action="close" title="Close">Close</button>'
			+ '<button type="button" data-dt-action="edit">Edit</button></td>'));

		server.call({ id: 'people', answer: rowAnswer({}, { hiddenActions: ['open', 'unknown'],
			disabledActions: { close: '', unknown: 'No' } }) }, ROWS_CALL);
		expect($('tr[data-key] td').innerHTML).toBe('Open <b>it</b><button type="button" data-dt-action="close" '
			+ 'title="Close" aria-disabled="true" class="ant-data-table-action-disabled">Close</button>'
			+ '<button type="button" data-dt-action="edit">Edit</button>');

		server.call({ id: 'people', answer: rowAnswer({}, { hiddenActions: ['close'],
			disabledActions: { open: 'Later', edit: 'Locked' } }) }, ROWS_CALL);
		expect($('tr[data-key] td').innerHTML).toBe('Open <b>it</b><button type="button" data-dt-action="edit" '
			+ 'aria-disabled="true" class="ant-data-table-action-disabled" title="Locked" aria-description="Locked">'
			+ 'Edit</button>');

		click($('tr[data-key] button'));
		expect(server.fired).toEqual([]);
	});

	it('keeps the selection of a row the answer says nothing of', () => {
		page(fixture('json-paged.html'));
		const rows = (answer('answer-page.json').rows as Array<Record<string, unknown>>)
			.map(({ selected, ...row }) => row);

		server.call({ id: 'people', answer: { rows, itemCount: 900, currentPage: 0 } }, ROWS_CALL);
		expect(Array.from(document.querySelectorAll('tr.selected'), (row) => row.getAttribute('data-key'))).toEqual(['2']);

		toggle($<HTMLInputElement>('tr[data-key="2"] input'), false);
		toggle($<HTMLInputElement>('tr[data-key="3"] input'), true);
		server.call({ id: 'people', answer: { rows, itemCount: 900, currentPage: 0 } }, ROWS_CALL);
		expect(Array.from(document.querySelectorAll('tr.selected'), (row) => row.getAttribute('data-key'))).toEqual(['3']);

		document.querySelector('table')!.setAttribute('data-dt-selected-class', 'chosen picked');
		server.call({ id: 'people', answer: { rows: rows.map((row) => ({ ...row, selected: true })), itemCount: 900,
			currentPage: 0 } }, ROWS_CALL);
		expect(document.querySelectorAll('tr.chosen.picked')).toHaveLength(3);
		const pageBox = $<HTMLInputElement>('input.ant-data-table-select-page');
		expect([pageBox.checked, pageBox.indeterminate, pageBox.hasAttribute('checked')]).toEqual([true, false, true]);
	});

	it('writes a row of the call again in its place, keeping its number and selection unless it gives them', () => {
		page(fixture('json-paged.html'));
		const before = Array.from(document.querySelectorAll('tr[data-key]'));

		server.call({ id: 'people', row: { key: '2', data: { name: 'Person 222' }, hiddenActions: ['greet'] } },
			ROWS_CALL);
		const rows = Array.from(document.querySelectorAll('tr[data-key]'));
		expect(rows[0]).toBe(before[0]);
		expect(rows[2]).toBe(before[2]);
		expect(rows[1]).not.toBe(before[1]);
		expect(rows[1].outerHTML).toBe('<tr data-key="2" data-number="2" class="odd selected">'
			+ '<td class="ant-data-table-selection"><input type="checkbox" class="ant-data-table-select" '
			+ 'data-dt-action="_antilia-select" data-dt-action-unchecked="_antilia-deselect" aria-label="Select row" '
			+ 'checked=""></td><td class="name"><span data-dt-field="name" data-dt-attr-title="{{name}}, row {{@number}}" '
			+ 'title="Person 222, row 2">Person 222</span></td><td class="number" data-dt-field="@number">2</td><td></td></tr>');

		server.call({ id: 'people', row: { key: '2', number: 7, selected: false, data: { name: 'Person 7' } } },
			ROWS_CALL);
		expect($('tr[data-key="2"]').className).toBe('odd');
		expect($('tr[data-key="2"] td.number').textContent).toBe('7');
		expect($<HTMLInputElement>('input.ant-data-table-select-page').hasAttribute('data-dt-indeterminate')).toBe(false);

		$('tr[data-key="2"]').removeAttribute('data-number');
		server.call({ id: 'people', row: { key: '2', data: { name: 'Person 2' } } }, ROWS_CALL);
		expect($('tr[data-key="2"]').hasAttribute('data-number')).toBe(false);

		server.call({ id: 'people', row: { key: '9', data: { name: 'Person 9' } } }, ROWS_CALL);
		expect(document.querySelectorAll('tr[data-key]')).toHaveLength(3);
		expect($('tr.ant-data-table-rows-error').hidden).toBe(true);
		expect(fetch).not.toHaveBeenCalled();
	});

	it('keeps the elements of a row of the call, as a row written anew', () => {
		page(templated('<td class="name"><a data-dt-action="open" data-dt-attr-href="/p/{{id}}"><i data-dt-class="tone"></i>'
			+ '<b data-dt-field="name"></b> now</a></td>'
			+ '<td><button type="button" data-dt-action="edit" title="Edit">E</button>'
			+ '<button type="button" data-dt-action="delete">D</button> '
			+ '<a data-dt-action="call" data-dt-unavailable="text"><u>Call</u> us</a></td>'
			+ '<td><input type="text" data-dt-attr-value="{{name}}"><input type="checkbox" data-dt-checked="on">'
			+ '<textarea></textarea><select><option>a</option><option selected>b</option></select></td>'));
		const rows = [
			{ key: '1', number: 1, data: { id: 1, name: 'Ana', tone: 'red', on: true } },
			{ key: '1', number: 2, data: { id: 2, name: 'Bea', tone: 'blue', on: false }, hiddenActions: ['edit'] },
			{ key: '1', number: 2, data: { id: 2, name: 'Bea' }, disabledActions: { call: '', delete: 'Locked' } },
			{ key: '1', number: 1, data: { id: 1, name: 'Ana', tone: 'red', on: true } },
			{ key: '1', number: 3, data: { id: 3, name: 'Cleo', on: true }, hiddenActions: ['delete', 'open'] }
		];
		const written = rows.map((row) => {
			server.call({ id: 'people', answer: { rows: [row], itemCount: 900, currentPage: 0 } }, ROWS_CALL);
			return $('tr[data-key]').cloneNode(true);
		});
		server.call({ id: 'people', answer: { rows: [rows[0]], itemCount: 900, currentPage: 0 } }, ROWS_CALL);
		const shown = $('tr[data-key]');
		const remove = $('[data-dt-action="delete"]');
		const icon = $('tr[data-key] i');

		rows.slice(0, 4).forEach((row, at) => {
			$<HTMLInputElement>('td input[type="text"]').value = 'typed';
			$<HTMLInputElement>('td input[type="checkbox"]').checked = at === 1;
			$<HTMLTextAreaElement>('td textarea').value = 'typed';
			$<HTMLSelectElement>('td select').value = 'a';
			icon.append('added');

			server.call({ id: 'people', row }, ROWS_CALL);

			expect($('tr[data-key]')).toBe(shown);
			expect(shown.outerHTML).toBe((written[at] as Element).outerHTML);
			expect($('[data-dt-action="delete"]')).toBe(remove);
			expect($('tr[data-key] i')).toBe(icon);
			expect($<HTMLInputElement>('td input[type="text"]').value).toBe(row.data.name);
			expect($<HTMLInputElement>('td input[type="checkbox"]').checked).toBe(row.data.on === true);
			expect($<HTMLTextAreaElement>('td textarea').value).toBe('');
			expect($<HTMLSelectElement>('td select').value).toBe('b');
		});
		server.call({ id: 'people', row: rows[4] }, ROWS_CALL);
		expect($('tr[data-key]')).toBe(shown);
		expect(shown.outerHTML).toBe((written[4] as Element).outerHTML);
		expect(remove.isConnected).toBe(false);
	});

	it('keeps the elements of a row of the server that the call writes alike', () => {
		page(fixture('json-paged.html'));
		const row = $('tr[data-key="2"]');
		const greet = $('tr[data-key="2"] button');

		for (const name of ['Person 2', 'Person 3']) {
			server.call({ id: 'people', row: { key: '2', data: { name } } }, ROWS_CALL);

			expect($('tr[data-key="2"]')).toBe(row);
			expect($('tr[data-key="2"] button')).toBe(greet);
			expect(greet.textContent).toBe(`Greet ${name}`);
		}
	});

	it('never makes an element of a row of the call that of another action', () => {
		page(templated('<td><button data-dt-action="edit">E</button><button data-dt-action="delete">D</button></td>'));
		server.call({ id: 'people', answer: rowAnswer({}, { hiddenActions: ['delete'] }) }, ROWS_CALL);
		const edit = $('[data-dt-action="edit"]');

		server.call({ id: 'people', row: { key: '1', data: {}, hiddenActions: ['edit'] } }, ROWS_CALL);

		expect(edit.isConnected).toBe(false);
		expect(edit.getAttribute('data-dt-action')).toBe('edit');
		expect($('[data-dt-action="delete"]').textContent).toBe('D');
	});

	it('shows the error for a row of the call of another shape, and keeps the rows', () => {
		for (const row of [null, { key: '2' }, { key: '', data: {} }, { key: '2', data: { pad: 'x'.repeat(ANSWER_MOST) } }]) {
			page(fixture('json-paged.html'));
			server.call({ id: 'people', row }, ROWS_CALL);

			expect($('table').isEqualNode(tableOf('json-error.html')), JSON.stringify(row)?.slice(0, 40)).toBe(true);
			stop!();
		}
	});

	it('sends the recount once when an answer\'s counts are not those shown, with no more than its name', () => {
		page(fixture('json-paged.html'));

		server.call({ id: 'people', answer: answer('answer-empty.json') }, ROWS_CALL);
		expect(document.querySelectorAll('tr[data-key]')).toHaveLength(0);
		expect($('tfoot [data-dt-field="count"]').textContent).toBe('0');
		expect($('template').getAttribute('data-dt-item-count')).toBe('0');
		expect(sent()).toEqual([{ action: '_antilia-recount' }]);

		server.call({ id: 'people', answer: answer('answer-empty.json') }, ROWS_CALL);
		server.call({ id: 'people', answer: { ...answer('answer-empty.json'), currentPage: 2 } }, ROWS_CALL);
		expect(sent()).toEqual([{ action: '_antilia-recount' }, { action: '_antilia-recount' }]);

		document.body.innerHTML = fixture('json-empty.html');
		server.call({ id: 'people', answer: answer('answer-empty.json') }, ROWS_CALL);
		expect($('table').isEqualNode(tableOf('json-empty.html'))).toBe(true);
		expect(checkFixture(CONTRACT, 'json-empty', document.body.innerHTML)).toEqual([]);
		expect(sent()).toHaveLength(2);
	});

	it('leaves its footer as it is without one in the answer, empty with null', () => {
		page(fixture('json-paged.html'));

		server.call({ id: 'people', answer: { rows: [], itemCount: 900 } }, ROWS_CALL);
		expect($('tfoot [data-dt-field="count"]').textContent).toBe('900');
		server.call({ id: 'people', answer: { rows: [], itemCount: 900, footer: null } }, ROWS_CALL);
		expect($('tfoot [data-dt-field="count"]').textContent).toBe('');
	});

	it('scrolls back into sight when the answer says so and its top is above the window', () => {
		page(fixture('json-paged.html'));
		const scroll = vi.fn();
		const table = $('table');
		table.scrollIntoView = scroll;
		vi.spyOn(table, 'getBoundingClientRect').mockReturnValue({ top: -10 } as DOMRect);

		server.call({ id: 'people', answer: answer('answer-page.json') }, ROWS_CALL);
		expect(scroll).not.toHaveBeenCalled();
		server.call({ id: 'people', answer: { ...answer('answer-page.json'), top: true } }, ROWS_CALL);
		expect(scroll).toHaveBeenCalledWith({ block: 'start' });
	});

	it('fetches its rows as often as data-dt-poll says, of POLL_PATTERN, while it is in the page', async () => {
		vi.useFakeTimers();
		const fetched = answering(answer('answer-page.json'));
		page(fixture('json-paged.html').replace('data-dt-recount', 'data-dt-poll="1000" data-dt-recount'));

		vi.advanceTimersByTime(999);
		expect(fetched).not.toHaveBeenCalled();
		vi.advanceTimersByTime(1);
		expect(fetched).toHaveBeenCalledTimes(1);
		await vi.advanceTimersByTimeAsync(1000);
		expect(fetched).toHaveBeenCalledTimes(2);

		update(fixture('json-paged.html'));
		await vi.advanceTimersByTimeAsync(5000);
		expect(fetched).toHaveBeenCalledTimes(2);

		for (const every of ['999', '10000000', '01000', '1e4', 'soon']) {
			expect(POLL_PATTERN.test(every), every).toBe(false);
			update(fixture('json-paged.html').replace('data-dt-recount', `data-dt-poll="${every}" data-dt-recount`));
			await vi.advanceTimersByTimeAsync(20000);
		}
		expect(fetched).toHaveBeenCalledTimes(2);
		expect(POLL_PATTERN.test('9999999')).toBe(true);
	});

	it('does not fetch again while a fetch is out, and stops polling as the module stops', async () => {
		vi.useFakeTimers();
		page(fixture('json-paged.html').replace('data-dt-recount', 'data-dt-poll="1000" data-dt-recount'));

		await vi.advanceTimersByTimeAsync(3000);
		expect(fetch).toHaveBeenCalledTimes(1);
		const signal = (vi.mocked(fetch).mock.calls[0] as unknown as [string, RequestInit])[1].signal!;
		stop!();
		expect(signal.aborted).toBe(true);
		await vi.advanceTimersByTimeAsync(3000);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect($('tr.ant-data-table-rows-error').hidden).toBe(true);
	});

	it('drops an answer of a fetch another took the place of, or of a table taken out of the page', async () => {
		let answer1: (response: Response) => void = () => undefined;
		vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => (answer1 = resolve))));
		page(fixture('json-paged.html'));
		server.call({ id: 'people' }, ROWS_CALL);
		const first = answer1;
		server.call({ id: 'people' }, ROWS_CALL);
		first(new Response(JSON.stringify(answer('answer-empty.json')),
			{ headers: { 'Content-Type': 'application/json' } }));
		await settled();
		expect(document.querySelectorAll('tr[data-key]')).toHaveLength(3);

		const table = $('table');
		table.remove();
		answer1(new Response(JSON.stringify(answer('answer-empty.json')),
			{ headers: { 'Content-Type': 'application/json' } }));
		await settled();
		expect(table.querySelectorAll('tr[data-key]')).toHaveLength(3);
	});
});

describe('an infinite table of a row template', () => {
	function infinite(): string {
		const template = /<template.*<\/template>/.exec(fixture('json-paged.html'))![0];
		return fixture('infinite.html').replace('<tbody>', `<tbody>${template.replace('"900"', '"8"')}`);
	}

	function more(from: number, to: number, itemCount: number): Record<string, unknown> {
		const rows = [];
		for (let number = from; number <= to; number++) {
			rows.push({ key: String(number), number, data: { name: `Person ${number}` } });
		}
		return { rows, itemCount };
	}

	it('fetches its next rows as its last row comes into sight, until all are shown, and has them counted', async () => {
		(window as { IntersectionObserver?: unknown }).IntersectionObserver = Observer;
		const fetched = answering(more(4, 6, 8));
		page(infinite());
		const observer = Observer.last!;

		observer.see($('tr.ant-data-table-more'));
		observer.see($('tr.ant-data-table-more'));
		await idle();

		expect(sent()).toEqual([{ action: '_antilia-recount' }]);
		expect(fetched).toHaveBeenCalledTimes(1);
		expect(fetched.mock.calls[0]).toEqual(['/people/rows?first=3&count=3', expect.anything()]);
		expect(Array.from(document.querySelectorAll('tr[data-key]'), (row) => `${row.getAttribute('data-key')} ${row.className}`))
			.toEqual(['1 even', '2 odd', '3 even', '4 odd', '5 even', '6 odd']);
		expect($('tbody > tr:last-child').className).toBe('ant-data-table-more');
		expect(observer.watched.has($('tr.ant-data-table-more'))).toBe(true);

		answering(more(7, 8, 8));
		const last = $('tr.ant-data-table-more');
		observer.see(last);
		await idle();
		expect(document.querySelectorAll('tr[data-key]')).toHaveLength(8);
		expect(last.isConnected).toBe(false);
		expect(observer.watched.has(last)).toBe(false);
		expect(sent()).toEqual([{ action: '_antilia-recount' }, { action: '_antilia-recount' }]);

		answering(more(1, 9, 8));
		server.call({ id: 'people' }, ROWS_CALL);
		await idle();
		expect(vi.mocked(fetch).mock.calls[0]).toEqual(['/people/rows?first=0&count=8', expect.anything()]);
		expect(document.querySelectorAll('tr[data-key]')).toHaveLength(8);
	});

	it('sends a recount when the count changed, and fetches no next rows while a fetch is out', async () => {
		(window as { IntersectionObserver?: unknown }).IntersectionObserver = Observer;
		page(infinite());
		server.call({ id: 'people' }, ROWS_CALL);
		Observer.last!.see($('tr.ant-data-table-more'));
		expect(fetch).toHaveBeenCalledTimes(1);

		answering({ ...more(4, 6, 30), currentPage: 1 });
		document.body.innerHTML = infinite();
		Observer.last!.see($('tr.ant-data-table-more'));
		await idle();
		expect(sent()).toEqual([{ action: '_antilia-recount' }]);
	});
});
