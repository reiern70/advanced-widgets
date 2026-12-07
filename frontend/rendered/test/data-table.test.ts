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
import { EVENT, startDataTable, TOP } from '../src/data-table.js';
import { startDataTable as exported } from '../src/index.js';
import table from '../contract/data-table.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/data-table/*.html', { query: '?raw', import: 'default',
	eager: true });

/** The contract. */
const CONTRACT = table as unknown as Contract;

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
		})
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
});

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
	vi.restoreAllMocks();
	delete (window as { IntersectionObserver?: unknown }).IntersectionObserver;
});

describe('the data tables', () => {
	it('are started by the package', () => {
		expect(exported).toBe(startDataTable);
	});

	it('write nothing into the markup the server wrote, whatever its state', () => {
		for (const [state, { fixtures }] of Object.entries(CONTRACT.states)) {
			for (const name of fixtures.filter((each) => each !== 'refocused.html')) {
				page(fixture(name));
				expect(document.body.innerHTML, name).toBe(fixture(name));
				expect(checkFixture(CONTRACT, state, document.body.innerHTML), name).toEqual([]);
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
		expect(CONTRACT.calls).toEqual([{ name: TOP, fields: ['id'] }]);
		expect(CONTRACT.events).toEqual([{ name: EVENT, part: 'root', fields: ['action', 'key'] }]);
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

describe('the module', () => {
	it('starts a document once', () => {
		page(fixture('paged.html'));

		expect(startDataTable(server.adapter)).toBe(stop);
		click($('a.next'));

		expect(server.fired).toHaveLength(1);
		expect(server.adapter.register).toHaveBeenCalledTimes(1);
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
		expect(server.stopped).toEqual([`register ${TOP}`, 'call', 'removing']);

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
