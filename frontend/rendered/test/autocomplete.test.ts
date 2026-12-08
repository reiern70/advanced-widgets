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

import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { type Adapter, type Call, type CallPhase, type Fields, noServer, type Unsubscribe, withQuery }
	from '../src/adapter.js';
import { startAutocompletes } from '../src/autocomplete.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startAutocompletes as exported } from '../src/index.js';
import { installBrowser } from './browser.js';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/autocomplete/*.html',
	{ query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = import.meta.glob<Contract>('../contract/autocomplete.json', { import: 'default', eager: true })[
	'../contract/autocomplete.json'];

/** The customers the server finds, as Bails' tests have them. */
const NAMES = ['Ana Pérez', 'Andrés Gil', 'Juana Ríos', 'Luis Mora', 'Mariana Paz', 'Pedro Ana', 'Tom & <Jerry> "T"'];

/** The customers whose names have `term`, as the server answers. */
function customers(term: string): Array<{ id: string; label: string }> {
	return NAMES.map((label, at) => ({ id: String(at + 1), label }))
		.filter(({ label }) => label.toLowerCase().includes(term.toLowerCase()));
}

const CITIES = ['Panamá', 'Colón', 'David', 'Chitré', 'Santiago', 'Penonomé', 'Las Tablas'];

function contacts(term: string): Array<{ id: string; label: string; fields: Record<string, string> }> {
	return customers(term).map(({ id, label }) => ({ id, label,
		fields: { city: CITIES[Number(id) - 1], email: `customer${id}@example.com` } }));
}

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/autocomplete/${name}`];
}

/** @returns the markup as the page serializes it */
function serialized(html: string): string {
	const template = document.createElement('template');
	template.innerHTML = html;
	return template.innerHTML;
}

/** @returns the page's markup without the places the module sets through the CSSOM */
function unplaced(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	for (const element of body.querySelectorAll(
		'.antilia-autocomplete-menu, .antilia-autocomplete-list, .antilia-autocomplete-tooltip')) {
		element.removeAttribute('style');
	}
	return body.innerHTML;
}

/** @returns what in the page breaks the contract's state */
function check(state: string): string[] {
	return checkFixture(CONTRACT, state, unplaced());
}

/** An adapter that makes a module's URLs as a server's does, and records its listeners. */
function fake() {
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const stops = vi.fn();
	const fired = vi.fn<Adapter['fire']>(() => true);
	const adapter: Adapter = {
		...noServer,
		fire: fired,
		resourceUrl: (url: string, fields: Fields = {}) => (url === '' ? null : withQuery(url, fields)),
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
	return { adapter, added, removing, call, stops, fired };
}

/** An answer of the server. */
function answer(data: unknown, type = 'application/json', status = 200): Response {
	return new Response(typeof data === 'string' ? data : JSON.stringify(data),
		{ status, headers: { 'Content-Type': type } });
}

/** The requests the module made, each with its URL and options, answered by `answers` by their URLs. */
let fetched: Mock<(url: string, init: RequestInit) => Promise<Response>>;

/** Answers each request with the customers that match its term, unless the test says otherwise. */
function server(answers: (url: string) => Promise<Response> = (url) =>
	Promise.resolve(answer(customers(new URL(url, 'http://localhost/').searchParams.get('term') ?? '')))): void {
	fetched = vi.fn((url: string) => answers(url));
	vi.stubGlobal('fetch', fetched);
}

let uninstall: () => void;
let stop: Unsubscribe | undefined;
let server_: ReturnType<typeof fake>;

/** Puts the fixture into the page and starts the auto-completes with the fake server's adapter. */
function page(name: string, html = fixture(name)): void {
	document.body.innerHTML = html;
	server_ = fake();
	stop = startAutocompletes(server_.adapter);
}

/** The part of the page's first auto-complete, or of `root`. */
function part<T extends HTMLElement = HTMLElement>(selector: string, root: ParentNode = document): T {
	return root.querySelector<T>(selector)!;
}

const host = (): HTMLElement => part('[data-antilia-autocomplete]');
const native = (): HTMLInputElement => part<HTMLInputElement>('input.antilia-autocomplete-native');
const text = (): HTMLInputElement => part<HTMLInputElement>('input.antilia-autocomplete-text');
const menu = (): HTMLElement => part('.antilia-autocomplete-menu');
const status = (): HTMLElement => part('.antilia-autocomplete-status');
const options = (): string[] => Array.from(document.querySelectorAll('[role="option"][data-index]'),
	(option) => option.textContent ?? '');
const active = (): string | null => part('.antilia-autocomplete-active')?.textContent ?? null;
const chips = (): string[] => Array.from(document.querySelectorAll('.antilia-autocomplete-chips .antilia-chip-text'),
	(chip) => chip.textContent ?? '');
const x = (label: string): HTMLElement => Array.from(document.querySelectorAll<HTMLElement>('.antilia-chip-remove'))
	.find((each) => each.getAttribute('aria-label') === `Remove ${label}`)!;

/** Presses the key on the element. */
function key(element: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
	element.dispatchEvent(event);
	return event;
}

/** Types the text into the box, as the user does, the focus in it. */
function type(typed: string, box: HTMLInputElement = text()): void {
	box.focus();
	box.value = typed;
	box.dispatchEvent(new Event('input', { bubbles: true }));
}

/** Types the text and lets the search be made and answered. */
async function search(typed: string, box?: HTMLInputElement): Promise<void> {
	type(typed, box);
	await vi.advanceTimersByTimeAsync(200);
}

/** Records the input and change events of the <input>. */
function events(): string[] {
	const heard: string[] = [];
	for (const name of ['input', 'change']) {
		native().addEventListener(name, (event) => heard.push(`${event.type}:${(event.target as HTMLInputElement).value}`));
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
	vi.useFakeTimers();
	server();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.restoreAllMocks();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	uninstall();
	document.body.innerHTML = '';
});

describe('the auto-completes', () => {
	it('are exported from the package, and keep the contract\'s states the server writes', () => {
		expect(exported).toBe(startAutocompletes);
		for (const [state, name] of [['empty', 'empty.html'], ['one-chosen', 'one-chosen.html'],
			['several', 'several.html'], ['written', 'written.html'], ['disabled', 'disabled.html'],
			['no-script', 'no-script.html'], ['templated', 'templated.html'], ['pick', 'pick.html'],
			['search', 'search.html']]) {
			page(name);
			expect(check(state), name).toEqual([]);
			stop?.();
		}
	});

	it('keep their <input> out of the keyboard\'s way, and give its <label>\'s name to the box and the list', () => {
		page('empty.html', `<label for="customer-control">Customer</label>${fixture('empty.html')}`);

		expect(native().tabIndex).toBe(-1);
		expect(native().getAttribute('aria-hidden')).toBe('true');
		expect(text().getAttribute('aria-label')).toBe('Customer');
		expect(part('.antilia-autocomplete-list').getAttribute('aria-label')).toBe('Customer');
	});

	it('start once for a document, and stop', async () => {
		page('empty.html');
		expect(startAutocompletes(server_.adapter)).toBe(stop);

		stop?.();
		await search('an');

		expect(fetched).not.toHaveBeenCalled();
		expect(server_.stops).toHaveBeenCalledTimes(3);
		expect(startAutocompletes(server_.adapter)).not.toBe(stop);
	});

	it('start in another document, apart from this one\'s', async () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('empty.html');
		const own = fake();
		const stopOther = startAutocompletes(own.adapter, other);
		page('empty.html');

		const box = part<HTMLInputElement>('.antilia-autocomplete-text', other);
		box.value = 'an';
		box.dispatchEvent(new Event('input', { bubbles: true }));
		await vi.advanceTimersByTimeAsync(200);

		expect(fetched).toHaveBeenCalledTimes(1);
		expect(part('.antilia-autocomplete-menu', other).hidden).toBe(true);
		expect(menu().hidden).toBe(true);
		stopOther();
	});
});

describe('a search', () => {
	it('asks the server once the user stops typing, and shows the choices that match, the first active', async () => {
		page('empty.html');
		type('a');
		await vi.advanceTimersByTimeAsync(100);
		type('an');
		await vi.advanceTimersByTimeAsync(199);
		expect(fetched).not.toHaveBeenCalled();

		await vi.advanceTimersByTimeAsync(1);

		expect(fetched).toHaveBeenCalledTimes(1);
		const [url, init] = fetched.mock.calls[0];
		expect(url).toBe('/autocompletes?r=form:customer.choices&term=an');
		expect(init).toMatchObject({ credentials: 'same-origin', cache: 'no-store', headers: { Accept: 'application/json' } });
		expect(unplaced()).toBe(serialized(fixture('open.html')));
		expect(check('open')).toEqual([]);
		expect(menu().matches(':popover-open')).toBe(true);
		expect(text().getAttribute('aria-activedescendant')).toBe('customer-control-option-0');
	});

	it('sends what was typed trimmed, without control characters, and no more than 200 characters', async () => {
		page('empty.html');
		await search(`  a\u0007n${'x'.repeat(300)}  `);

		const term = new URL(fetched.mock.calls[0][0], 'http://localhost/').searchParams.get('term') ?? '';
		expect(term).toBe(`an${'x'.repeat(198)}`);
	});

	it('asks for nothing while less is typed than the auto-complete searches from, and closes', async () => {
		page('empty.html');
		await search('an');
		expect(options()).toHaveLength(5);

		await search('  ');

		expect(fetched).toHaveBeenCalledTimes(1);
		expect(menu().hidden).toBe(true);
		host().setAttribute('data-min-length', '3');
		await search('an');
		expect(fetched).toHaveBeenCalledTimes(1);
	});

	it('says it searches when the answer is slow, and that nothing matches', async () => {
		server(() => new Promise(() => undefined));
		page('empty.html');
		await search('an');
		expect(menu().hidden).toBe(true);

		await vi.advanceTimersByTimeAsync(300);

		expect(unplaced()).toBe(serialized(fixture('searching.html')));
		expect(check('searching')).toEqual([]);

		server(() => Promise.resolve(answer([])));
		await search('zz');

		expect(unplaced()).toBe(serialized(fixture('no-match.html')));
		expect(check('no-match')).toEqual([]);
	});

	it('stops the request of what was typed before, and drops its answer', async () => {
		const answers: Array<(response: Response) => void> = [];
		server(() => new Promise((resolve) => answers.push(resolve)));
		page('empty.html');
		await search('an');
		await search('mor');

		const [first, second] = fetched.mock.calls.map(([, init]) => init.signal as AbortSignal);
		expect(first.aborted).toBe(true);
		expect(second.aborted).toBe(false);
		answers[0](answer(customers('an')));
		answers[1](answer(customers('mor')));
		await vi.advanceTimersByTimeAsync(0);

		expect(options()).toEqual(['Luis Mora']);
	});

	it('shows the labels as text, never as markup', async () => {
		server(() => Promise.resolve(answer([{ id: '7', label: NAMES[6] },
			{ id: '8', label: '<img src="x" data-from="label">' }])));
		page('empty.html');
		await search('t');

		expect(options()).toEqual([NAMES[6], '<img src="x" data-from="label">']);
		expect(document.querySelector('[data-from]')).toBeNull();
		expect(part('[data-index="0"] mark').textContent).toBe('T');
	});

	it('marks the words typed where they are in the labels, whatever their case and accents, unless it marks none', async () => {
		server(() => Promise.resolve(answer([{ id: '2', label: 'Andrés Gil' }, { id: '9', label: 'Re\u0301s Gil' }])));
		page('empty.html');
		await search('res gil');

		expect(Array.from(document.querySelectorAll('[data-index] mark'), (mark) => mark.textContent))
			.toEqual(['rés', 'Gil', 'Re\u0301s', 'Gil']);

		host().removeAttribute('data-highlight');
		await search('gil');
		expect(document.querySelector('[data-index] mark')).toBeNull();
		expect(options()).toEqual(['Andrés Gil', 'Re\u0301s Gil']);
	});

	it('shows no more choices than the auto-complete says, each once, and skips those that are no choice', async () => {
		const many = Array.from({ length: 30 }, (_, at) => ({ id: at, label: `Name ${at}` }));
		server(() => Promise.resolve(answer([{ id: 1, label: 'One' }, { id: '1', label: 'Again' }, { id: '', label: 'No key' },
			{ id: '3' }, null, 'four', { id: Number.NaN, label: 'NaN' }, { id: '5', label: 'Five' }, ...many])));
		page('empty.html');
		host().setAttribute('data-max', '4');
		await search('n');

		expect(options()).toEqual(['One', 'Five', 'Name 0', 'Name 2']);
		expect(part('[data-index="0"]').getAttribute('data-id')).toBe('1');

		host().setAttribute('data-max', 'all');
		await search('na');
		expect(options()).toHaveLength(20);
		server(() => Promise.resolve(answer(Array.from({ length: 1200 }, (_, at) => ({ id: at, label: `Name ${at}` })))));
		host().setAttribute('data-max', '5000');
		await search('nam');
		expect(options()).toHaveLength(1000);
	});

	it('shows nothing of an answer that is no list of choices, nor of a refused one', async () => {
		page('empty.html');
		await search('an');
		expect(options()).toHaveLength(5);

		for (const refused of [answer({ id: '1', label: 'Ana' }), answer('[{"id":"1","label":"Ana"}]', 'text/html'),
			answer('not json'), answer([], 'application/json', 500)]) {
			server(() => Promise.resolve(refused));
			await search(`an${fetched.mock.calls.length}`);
			expect(menu().hidden).toBe(true);
			expect(text().getAttribute('aria-expanded')).toBe('false');
		}
		server(() => Promise.reject(new TypeError('offline')));
		await search('ana');
		expect(menu().hidden).toBe(true);
	});

	it('asks nothing of a server without a URL for it, nor of a disabled auto-complete', async () => {
		document.body.innerHTML = fixture('empty.html');
		stop = startAutocompletes(noServer);
		await search('an');
		expect(fetched).not.toHaveBeenCalled();
		stop();

		page('disabled.html');
		text().hidden = false;
		text().disabled = false;
		native().disabled = true;
		text().disabled = true;
		await search('an');
		key(text(), 'ArrowDown');
		await vi.advanceTimersByTimeAsync(200);
		expect(fetched).not.toHaveBeenCalled();
	});
});

describe('the keys', () => {
	it('move the active choice, and close the list', async () => {
		page('empty.html');
		await search('an');

		key(text(), 'ArrowDown');
		expect(active()).toBe('Andrés Gil');
		key(text(), 'PageDown');
		expect(active()).toBe('Pedro Ana');
		key(text(), 'ArrowUp');
		expect(active()).toBe('Mariana Paz');
		key(text(), 'PageUp');
		expect(active()).toBe('Ana Pérez');
		expect(key(text(), 'Escape').defaultPrevented).toBe(true);
		expect(menu().hidden).toBe(true);
		expect(key(text(), 'Escape').defaultPrevented).toBe(false);
		expect(key(text(), 'ArrowUp').defaultPrevented).toBe(false);
		expect(key(text(), 'PageDown').defaultPrevented).toBe(false);
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);

		key(text(), 'ArrowDown');
		await vi.advanceTimersByTimeAsync(0);
		expect(active()).toBe('Ana Pérez');
		expect(fetched).toHaveBeenCalledTimes(2);
		key(text(), 'ArrowUp', { altKey: true });
		expect(menu().hidden).toBe(true);
		await search('an');
		expect(key(text(), 'Tab').defaultPrevented).toBe(false);
		expect(menu().hidden).toBe(true);
		expect(key(text(), 'x').defaultPrevented).toBe(false);
	});

	it('leave a composition and a key already taken alone', async () => {
		page('empty.html');
		await search('an');

		expect(key(text(), 'ArrowDown', { isComposing: true }).defaultPrevented).toBe(false);
		const taken = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
		taken.preventDefault();
		text().dispatchEvent(taken);
		expect(active()).toBe('Ana Pérez');
	});

	it('choose by Enter: the choice becomes the chip, goes into the <input>, which says so, and the box hides', async () => {
		page('empty.html');
		const heard = events();
		await search('an');
		key(text(), 'ArrowDown');

		expect(key(text(), 'Enter').defaultPrevented).toBe(true);

		expect(chips()).toEqual(['Andrés Gil']);
		const value = JSON.stringify([{ id: '2', label: 'Andrés Gil' }]);
		expect(native().value).toBe(value);
		expect(heard).toEqual([`input:${value}`, `change:${value}`]);
		expect(text().hidden).toBe(true);
		expect(text().value).toBe('');
		expect(menu().hidden).toBe(true);
		expect(document.activeElement).toBe(x('Andrés Gil'));
	});

	it('take a chip\'s choice out, and give the focus back to the box', async () => {
		page('one-chosen.html');
		const heard = events();

		expect(key(x(NAMES[6]), 'Delete').defaultPrevented).toBe(true);

		expect(chips()).toEqual([]);
		expect(native().value).toBe('');
		expect(heard).toEqual(['input:', 'change:']);
		expect(text().hidden).toBe(false);
		expect(text().placeholder).toBe('Type to search…');
		expect(document.activeElement).toBe(text());
	});
});

describe('the pointer', () => {
	it('makes the choice it rests on active, and chooses by a click, the focus staying in the box', async () => {
		page('empty.html');
		await search('an');
		const option = part('[data-index="2"]');

		option.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(active()).toBe('Juana Ríos');
		const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		option.dispatchEvent(down);
		expect(down.defaultPrevented).toBe(true);
		option.click();

		expect(chips()).toEqual(['Juana Ríos']);
	});

	it('takes a chip\'s choice out by its x, and gives the box the focus by a click on the field', () => {
		page('several.html');
		const heard = events();

		x('Ana Pérez').click();

		expect(chips()).toEqual(['Luis Mora']);
		expect(native().value).toBe(JSON.stringify([{ id: '4', label: 'Luis Mora' }]));
		expect(heard).toHaveLength(2);
		text().blur();
		part('.antilia-autocomplete-field').click();
		expect(document.activeElement).toBe(text());
	});

	it('closes the list by a press outside it, and the focus that leaves it', async () => {
		page('empty.html', `${fixture('empty.html')}<button id="out">Out</button>`);
		await search('an');

		document.getElementById('out')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(menu().hidden).toBe(true);

		await search('an');
		document.getElementById('out')!.focus();
		expect(menu().hidden).toBe(true);
	});
});

describe('an auto-complete of several', () => {
	it('adds each choice as a chip, shows none of those chosen, and takes the last out by Backspace', async () => {
		page('several.html');
		const heard = events();
		await search('an');

		expect(options()).toEqual(['Andrés Gil', 'Juana Ríos', 'Mariana Paz', 'Pedro Ana']);
		key(text(), 'Enter');

		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora', 'Andrés Gil']);
		expect(text().hidden).toBe(false);
		expect(document.activeElement).toBe(text());
		expect(native().value).toBe(JSON.stringify([{ id: '1', label: 'Ana Pérez' }, { id: '4', label: 'Luis Mora' },
			{ id: '2', label: 'Andrés Gil' }]));
		expect(heard).toHaveLength(2);

		expect(key(text(), 'Backspace').defaultPrevented).toBe(true);
		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora']);
		text().value = 'a';
		expect(key(text(), 'Backspace').defaultPrevented).toBe(false);
	});

	it('takes no more choices than it says', async () => {
		page('several.html');
		host().setAttribute('data-max-values', '3');
		await search('an');
		key(text(), 'Enter');
		expect(chips()).toHaveLength(3);

		await search('ju');
		expect(options()).toEqual(['Juana Ríos']);
		key(text(), 'Enter');

		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora', 'Andrés Gil']);
	});
});

describe('chips whose choices the server wrote', () => {
	it('search them at once, whatever the case and accents, what was typed first', async () => {
		page('written.html');
		type('a');

		expect(fetched).not.toHaveBeenCalled();
		expect(unplaced()).toBe(serialized(fixture('written-open.html')));
		expect(check('written-open')).toEqual([]);

		type('ANI');
		expect(options()).toEqual(['ANI', 'Ánimo']);
		type('zz');
		expect(options()).toEqual(['zz']);
	});

	it('show all those not chosen by ArrowDown in the empty box, and close when none is left', () => {
		page('written.html');
		text().focus();

		key(text(), 'ArrowDown');

		expect(options()).toEqual(['wicket', 'Café & <tea>', 'Ánimo']);
		key(text(), 'Escape');
		for (const _ of ['wicket', 'Café & <tea>', 'Ánimo']) {
			key(text(), 'ArrowDown');
			key(text(), 'Enter');
		}
		expect(chips()).toEqual(['rust', 'wicket', 'Café & <tea>', 'Ánimo']);
		expect(native().value).toBe(JSON.stringify(['rust', 'wicket', 'Café & <tea>', 'Ánimo']));
		key(text(), 'ArrowDown');
		expect(menu().hidden).toBe(true);
	});

	it('take what was typed by Enter or a comma, when they take it', () => {
		page('written.html');
		const heard = events();
		type('go');

		expect(key(text(), ',').defaultPrevented).toBe(true);
		type('zig');
		key(text(), 'Escape');
		expect(key(text(), 'Enter').defaultPrevented).toBe(true);

		expect(chips()).toEqual(['rust', 'go', 'zig']);
		expect(heard).toHaveLength(4);

		host().removeAttribute('data-free');
		type('nim');
		expect(options()).toEqual(['Ánimo']);
		key(text(), 'Escape');
		expect(key(text(), 'Enter').defaultPrevented).toBe(true);
		expect(key(text(), ',').defaultPrevented).toBe(false);
		expect(chips()).toEqual(['rust', 'go', 'zig']);
		type('zz');
		expect(status().textContent).toBe('No matches');
	});
});

describe('the focus', () => {
	it('that a <label> gives the <input> goes to the box, or to the chip\'s x while it is hidden', () => {
		page('several.html');
		native().focus();
		expect(document.activeElement).toBe(text());

		stop?.();
		page('one-chosen.html');
		native().focus();
		expect(document.activeElement).toBe(x(NAMES[6]));
	});

	it('closes the open list of one auto-complete when another opens', async () => {
		page('empty.html', fixture('empty.html') + fixture('several.html'));
		await search('an');
		const second = document.querySelectorAll<HTMLInputElement>('.antilia-autocomplete-text')[1];

		await search('an', second);

		const [first, other] = document.querySelectorAll<HTMLElement>('.antilia-autocomplete-menu');
		expect(first.hidden).toBe(true);
		expect(other.hidden).toBe(false);
	});
});

describe('a form', () => {
	it('reset shows the chips the server wrote, and nothing typed', async () => {
		page('several.html', `<form>${fixture('several.html')}</form>`);
		await search('an');
		key(text(), 'Enter');
		text().value = 'x';

		part<HTMLFormElement>('form').reset();
		await vi.advanceTimersByTimeAsync(0);

		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora']);
		expect(native().value).toBe('1, 4');
		expect(text().value).toBe('');
	});

	it('hears nothing of the box\'s own events', () => {
		page('empty.html', `<form>${fixture('empty.html')}</form>`);
		const heard = vi.fn();
		document.addEventListener('input', heard);
		document.addEventListener('change', heard);

		type('an');
		text().dispatchEvent(new Event('change', { bubbles: true }));

		expect(heard).not.toHaveBeenCalled();
		document.removeEventListener('input', heard);
		document.removeEventListener('change', heard);
	});
});

describe('the server', () => {
	const change = (): Call => Object.freeze({ element: native(), event: 'change', fields: {} });

	it('refusing a change leaves the chips it took last', async () => {
		page('several.html');
		await search('an');
		key(text(), 'Enter');
		const first = change();
		server_.call(first, 'start');
		key(x('Andrés Gil'), 'Enter');
		key(x('Luis Mora'), 'Enter');
		const second = change();
		server_.call(second, 'start');

		server_.call(first, 'success');
		server_.call(first, 'done');
		expect(chips()).toEqual(['Ana Pérez']);
		server_.call(second, 'done');

		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora', 'Andrés Gil']);
		expect(native().value).toBe(JSON.stringify([{ id: '1', label: 'Ana Pérez' }, { id: '4', label: 'Luis Mora' },
			{ id: '2', label: 'Andrés Gil' }]));
	});

	it('refusing the first change leaves the chips it wrote', async () => {
		page('one-chosen.html');
		key(x(NAMES[6]), 'Enter');
		const call = change();
		server_.call(call, 'start');
		server_.call(call, 'done');

		expect(chips()).toEqual([NAMES[6]]);
		expect(text().hidden).toBe(true);
	});

	it('writing other chips makes them those it took', async () => {
		page('several.html');
		const written = part('.antilia-autocomplete-chips .antilia-chip');
		written.remove();
		await observed();
		key(x('Luis Mora'), 'Enter');
		const call = change();
		server_.call(call, 'start');
		server_.call(call, 'done');

		expect(chips()).toEqual(['Luis Mora']);
	});

	it('hears nothing of the calls of other fields', () => {
		page('several.html', `${fixture('several.html')}<input id="other">`);
		const other = Object.freeze({ element: document.getElementById('other')!, event: 'change', fields: {} });
		server_.call(other, 'start');
		server_.call(other, 'done');
		server_.call(Object.freeze({ element: native(), event: 'click', fields: {} }), 'done');
		server_.call(change(), 'done');

		expect(chips()).toEqual(['Ana Pérez', 'Luis Mora']);
	});

	it('writing the auto-complete again while its list is open keeps it open, with its choices', async () => {
		page('empty.html');
		await search('an');
		key(text(), 'ArrowDown');
		const old = host();

		server_.removing.forEach((listener) => listener(old));
		const again = document.createElement('div');
		again.innerHTML = fixture('empty.html');
		old.replaceWith(again.firstElementChild!);
		server_.added.forEach((listener) => listener(host()));
		await observed();
		text().focus();
		await observed();

		expect(options()).toHaveLength(5);
		expect(active()).toBe('Andrés Gil');
		expect(host().classList.contains('antilia-autocomplete-open')).toBe(true);
	});

	it('taking the auto-complete away forgets it, and stops its search', async () => {
		server(() => new Promise(() => undefined));
		page('empty.html');
		await search('an');
		const [, init] = fetched.mock.calls[0];

		server_.removing.forEach((listener) => listener(host()));
		host().remove();
		await observed();

		expect((init.signal as AbortSignal).aborted).toBe(true);
		document.body.innerHTML = fixture('empty.html');
		await vi.advanceTimersByTimeAsync(300);
		expect(menu().hidden).toBe(true);
	});

	it('disabling the auto-complete closes its list', async () => {
		page('empty.html');
		await search('an');

		text().disabled = true;
		await observed();

		expect(menu().hidden).toBe(true);
		expect(host().classList.contains('antilia-autocomplete-open')).toBe(false);
	});

	it('taking the chip of an auto-complete of one hides its box', async () => {
		page('empty.html');
		const chip = document.createElement('span');
		chip.className = 'antilia-chip';
		chip.setAttribute('data-id', '1');
		chip.innerHTML = '<span class="antilia-chip-text">Ana Pérez</span>';
		part('.antilia-autocomplete-chips').append(chip);
		await observed();

		expect(text().hidden).toBe(true);
		expect(text().placeholder).toBe('');
	});
});

describe('the list', () => {
	/** Gives the field and the list their boxes, as a browser lays them out. */
	function laid(field: Partial<DOMRect>, list: Partial<DOMRect>, height = 600): void {
		vi.spyOn(part('.antilia-autocomplete-field'), 'getBoundingClientRect')
			.mockReturnValue({ top: 0, bottom: 0, left: 0, right: 0, width: 0, height: 0, ...field } as DOMRect);
		vi.spyOn(menu(), 'getBoundingClientRect')
			.mockReturnValue({ top: 0, bottom: 0, left: 0, right: 0, width: 200, height: 100, ...list } as DOMRect);
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(height);
	}

	it('opens under the field, or above it where there is more room, and follows the window', async () => {
		page('empty.html');
		laid({ top: 100, bottom: 130, left: 20, width: 300 }, {});
		await search('an');

		expect(menu().style.top).toBe('134px');
		expect(menu().style.minWidth).toBe('300px');

		laid({ top: 500, bottom: 530, left: 20, width: 300 }, {});
		window.dispatchEvent(new Event('resize'));
		expect(menu().style.top).toBe('396px');

		key(text(), 'Escape');
		expect(menu().getAttribute('style')).toBeNull();
	});
});

function contactServer(): void {
	server((url) => Promise.resolve(answer(contacts(new URL(url, 'http://localhost/').searchParams.get('term') ?? ''))));
}

const tooltip = (): HTMLElement => part('.antilia-autocomplete-tooltip[role="tooltip"]');
const row = (at: number): HTMLElement => part(`[data-index="${at}"]`);
const button = (at: number, name: string): HTMLElement => part(`[data-index="${at}"] [data-action="${name}"]`);

function told(): string[] {
	const heard: string[] = [];
	for (const name of ['input', 'change', 'antilia-autocomplete-choose', 'antilia-autocomplete-action']) {
		native().addEventListener(name, (event) => {
			const detail = event instanceof CustomEvent ? ` ${JSON.stringify(event.detail)}` : '';
			heard.push(`${event.type}:${(event.target as HTMLInputElement).value}${detail}`);
		});
	}
	native().form?.addEventListener('submit', (event) => {
		event.preventDefault();
		heard.push(`submit:${native().value}`);
	});
	return heard;
}

function wide(width: number): void {
	vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(width);
}

/** Writes the auto-complete again, as a server update does. */
async function rewritten(name: string): Promise<void> {
	const old = host();
	server_.removing.forEach((listener) => listener(old));
	const again = document.createElement('div');
	again.innerHTML = fixture(name);
	old.replaceWith(again.firstElementChild!);
	server_.added.forEach((listener) => listener(host()));
	await observed();
	text().focus();
	await observed();
}

describe('a row template', () => {
	it('draws each row from the template, the fields of its choice in place of its elements, its actions labeled', async () => {
		contactServer();
		page('templated.html');
		await search('an');

		expect(unplaced()).toBe(serialized(fixture('templated-open.html')));
		expect(check('templated-open')).toEqual([]);
		expect(document.querySelector('.antilia-autocomplete-list [data-antilia-field], .antilia-autocomplete-list [data-label]'))
			.toBeNull();
	});

	it('keeps of the fields of an answer the texts and the numbers, at most 32, none of more than 1000 characters', async () => {
		const many = Object.fromEntries(Array.from({ length: 40 }, (_, at) => [`f${at}`, `v${at}`]));
		server(() => Promise.resolve(answer([
			{ id: '1', label: 'Ana', fields: { city: 7, flag: true, none: null, nested: { a: 'b' }, list: ['x'],
				long: '😀'.repeat(1200), ...many } },
			{ id: '2', label: 'Ana Gil', fields: ['x'] },
			{ id: '3', label: 'Ana Paz', fields: { city: '<img src="x" data-from="field">' } },
			{ id: '4', label: 'Ana Ríos', fields: {} }
		])));
		const fields = ['city', 'flag', 'long', 'f29', 'f30', 'constructor', '__proto__']
			.map((name) => `<span data-antilia-field="${name}"></span>`).join('|');
		page('templated.html', fixture('templated.html')
			.replace('<small><span data-antilia-field="city"></span></small>', `<small>${fields}</small>`));
		await search('an');

		const small = (at: number): string | null => part(`[data-index="${at}"] small`).textContent;
		expect(small(0)).toBe(`7||${'😀'.repeat(1000)}|v29|||`);
		expect(small(1)).toBe('||||||');
		expect(small(2)).toBe('<img src="x" data-from="field">||||||');
		expect(small(3)).toBe('||||||');
		expect(document.querySelector('[data-from]')).toBeNull();
		expect(Array.from(part('[data-index="0"] small').childNodes).map((node) => node.nodeType)).toEqual([3]);
	});

	it('writes the label into the content of a row with actions whose template has no fields', async () => {
		contactServer();
		page('templated.html', fixture('templated.html').replace(
			'<span data-antilia-field="@labelMatch"></span> <small><span data-antilia-field="city"></span></small>', ''));
		await search('an');

		expect(part('[data-index="0"] .antilia-autocomplete-content').innerHTML)
			.toBe('<mark class="antilia-autocomplete-match">An</mark>a Pérez');
	});

	it('keeps the fields of the choices when the server writes the auto-complete again', async () => {
		contactServer();
		page('templated.html');
		await search('an');
		key(text(), 'ArrowDown');

		await rewritten('templated.html');

		expect(Array.from(document.querySelectorAll('[data-index] small'), (small) => small.textContent))
			.toEqual(['Panamá', 'Colón', 'David', 'Santiago', 'Penonomé']);
		expect(active()).toContain('Andrés Gil');
	});
});

describe('the actions of a row', () => {
	it('tell the server and the <input> of a click, which chooses nothing and keeps the list and the focus', async () => {
		contactServer();
		page('templated.html');
		const heard = told();
		await search('an');
		const down = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
		button(1, 'mail').dispatchEvent(down);
		expect(down.defaultPrevented).toBe(true);

		button(1, 'mail').click();

		expect(server_.fired).toHaveBeenCalledExactlyOnceWith(host(), 'action', { action: 'mail', id: '2' });
		expect(heard).toEqual(['antilia-autocomplete-action: {"action":"mail","id":"2","label":"Andrés Gil"}']);
		expect(chips()).toEqual([]);
		expect(menu().hidden).toBe(false);
		expect(tooltip().hidden).toBe(true);
		expect(document.activeElement).toBe(text());
		expect(CONTRACT.events).toEqual([
			{ name: 'action', part: 'root', fields: ['action', 'id'] },
			{ name: 'antilia-autocomplete-action', part: 'native', fields: ['action', 'id', 'label'], dom: true },
			{ name: 'antilia-autocomplete-choose', part: 'native', fields: ['id', 'label'], dom: true }
		]);

		key(text(), 'Escape');
		button(1, 'mail').click();
		expect(server_.fired).toHaveBeenCalledTimes(1);
	});

	it('tell of an action whose tooltip the template has not, as of one without', async () => {
		contactServer();
		page('templated.html', fixture('templated.html').replace(/<div class="antilia-autocomplete-tooltip" data-action.*<\/div>/,
			''));
		await search('an');

		button(0, 'info').click();

		expect(server_.fired).toHaveBeenCalledExactlyOnceWith(host(), 'action', { action: 'info', id: '1' });
		expect(tooltip().hidden).toBe(true);
		expect(key(text(), 'F1').defaultPrevented).toBe(false);
	});
});

describe('the tooltip of an action', () => {
	it('shows by F1 for the active choice, kept, and hides by F1, or by Escape, which closes the list then', async () => {
		wide(1024);
		contactServer();
		page('templated.html');
		await search('an');

		expect(key(text(), 'F1').defaultPrevented).toBe(true);

		expect(unplaced()).toBe(serialized(fixture('tooltip.html')));
		expect(check('tooltip')).toEqual([]);
		expect(key(text(), 'F1').defaultPrevented).toBe(true);
		expect(tooltip().hidden).toBe(true);
		expect(tooltip().hasChildNodes()).toBe(false);
		expect(tooltip().getAttribute('style')).toBeNull();
		expect(row(0).hasAttribute('aria-describedby')).toBe(false);
		key(text(), 'F1');
		expect(key(text(), 'Escape').defaultPrevented).toBe(true);
		expect(tooltip().hidden).toBe(true);
		expect(menu().hidden).toBe(false);
		key(text(), 'Escape');
		expect(menu().hidden).toBe(true);
		expect(key(text(), 'F1').defaultPrevented).toBe(false);
	});

	it('follows the active choice while kept', async () => {
		contactServer();
		page('templated.html');
		await search('an');
		key(text(), 'F1');

		key(text(), 'ArrowDown');

		expect(tooltip().textContent).toBe('Andrés Gil customer2@example.com');
		expect(row(0).hasAttribute('aria-describedby')).toBe(false);
		expect(row(1).getAttribute('aria-describedby')).toBe('contact-control-tooltip');
		row(3).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(tooltip().textContent).toBe('Mariana Paz customer5@example.com');
	});

	it('shows while the pointer is on its button, unless one is kept, and is kept by a click', async () => {
		contactServer();
		page('templated.html');
		await search('an');
		const over = (element: Element) => element.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
		const out = (element: Element, to: Element) =>
			element.dispatchEvent(new MouseEvent('mouseout', { bubbles: true, relatedTarget: to }));

		over(button(2, 'info'));
		expect(tooltip().hidden).toBe(false);
		expect(tooltip().textContent).toBe('Juana Ríos customer3@example.com');
		over(button(2, 'info'));
		out(button(2, 'info'), button(2, 'info'));
		expect(tooltip().hidden).toBe(false);
		row(1).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(tooltip().hidden).toBe(true);

		over(button(2, 'info'));
		out(button(2, 'info'), part('.antilia-autocomplete-list'));
		expect(tooltip().hidden).toBe(true);
		over(button(0, 'mail'));
		out(button(0, 'mail'), part('.antilia-autocomplete-list'));
		expect(tooltip().hidden).toBe(true);

		over(button(2, 'info'));
		button(2, 'info').click();
		out(button(2, 'info'), part('.antilia-autocomplete-list'));
		over(button(4, 'info'));
		expect(tooltip().textContent).toBe('Juana Ríos customer3@example.com');
		button(4, 'info').click();
		expect(tooltip().textContent).toBe('Pedro Ana customer6@example.com');
		button(4, 'info').click();
		expect(tooltip().hidden).toBe(true);
		expect(server_.fired).not.toHaveBeenCalled();
		expect(chips()).toEqual([]);
	});

	it('hides when the list closes, a search starts, or the list is drawn again', async () => {
		contactServer();
		page('templated.html', `${fixture('templated.html')}<button id="out">Out</button>`);
		await search('an');
		key(text(), 'F1');

		type('and');
		await vi.advanceTimersByTimeAsync(200);
		expect(tooltip().hidden).toBe(true);

		key(text(), 'F1');
		expect(tooltip().hidden).toBe(false);
		document.getElementById('out')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
		expect(tooltip().hidden).toBe(true);
		expect(document.querySelector('[aria-describedby]')).toBeNull();

		await search('an');
		key(text(), 'F1');
		await rewritten('templated.html');
		expect(menu().hidden).toBe(false);
		expect(tooltip().hidden).toBe(true);
	});

	it('is placed beside the list at the height of its row, right where there is room, else left, else below it', async () => {
		contactServer();
		page('templated.html');
		await search('an');
		const box = { top: 100, bottom: 300, left: 50, right: 250, width: 200, height: 200 };
		const menuBox = vi.spyOn(menu(), 'getBoundingClientRect').mockReturnValue(box as DOMRect);
		vi.spyOn(row(1), 'getBoundingClientRect')
			.mockReturnValue({ top: 140, bottom: 170, left: 50, right: 250, width: 200, height: 30 } as DOMRect);
		Object.defineProperty(tooltip(), 'offsetWidth', { configurable: true, get: () => 150 });
		wide(1024);
		key(text(), 'ArrowDown');

		key(text(), 'F1');
		expect([tooltip().style.left, tooltip().style.right, tooltip().style.top]).toEqual(['206px', '', '40px']);
		expect(tooltip().classList.contains('antilia-autocomplete-tooltip-below')).toBe(false);

		wide(300);
		window.dispatchEvent(new Event('resize'));
		expect([tooltip().style.left, tooltip().style.right, tooltip().style.top]).toEqual(['', '', '76px']);
		expect(tooltip().classList.contains('antilia-autocomplete-tooltip-below')).toBe(true);

		menuBox.mockReturnValue({ ...box, left: 400, right: 600 } as DOMRect);
		wide(700);
		part('.antilia-autocomplete-list').dispatchEvent(new Event('scroll'));
		expect([tooltip().style.left, tooltip().style.right, tooltip().style.top]).toEqual(['', '206px', '40px']);
		expect(tooltip().classList.contains('antilia-autocomplete-tooltip-below')).toBe(false);

		key(text(), 'F1');
		expect(tooltip().getAttribute('style')).toBeNull();
	});

	it('describes no row without the id the server wrote, and shows nowhere the server wrote none', async () => {
		contactServer();
		page('templated.html', fixture('templated.html').replace(' id="contact-control-tooltip"', ''));
		await search('an');
		key(text(), 'F1');
		expect(tooltip().hidden).toBe(false);
		expect(row(0).hasAttribute('aria-describedby')).toBe(false);

		stop?.();
		page('templated.html', fixture('templated.html')
			.replace('<div class="antilia-autocomplete-tooltip" id="contact-control-tooltip" role="tooltip" hidden=""></div>', ''));
		await search('an');
		expect(key(text(), 'F1').defaultPrevented).toBe(true);
		expect(row(0).hasAttribute('aria-describedby')).toBe(false);
		expect(key(text(), 'Escape').defaultPrevented).toBe(true);
		expect(menu().hidden).toBe(true);

		stop?.();
		page('empty.html');
		await search('an');
		expect(key(text(), 'F1').defaultPrevented).toBe(false);
	});
});

describe('a choice', () => {
	it('is told to the <input> after its change, and sends its form when the auto-complete says so', async () => {
		page('empty.html', `<form>${fixture('empty.html')}<button type="submit" id="save">Save</button></form>`);
		const heard = told();
		const clicked = vi.fn();
		document.getElementById('save')!.addEventListener('click', clicked);
		await search('an');
		key(text(), 'Enter');

		const value = JSON.stringify([{ id: '1', label: 'Ana Pérez' }]);
		expect(heard).toEqual([`input:${value}`, `change:${value}`,
			`antilia-autocomplete-choose:${value} {"id":"1","label":"Ana Pérez"}`]);
		expect(clicked).not.toHaveBeenCalled();

		x('Ana Pérez').click();
		host().setAttribute('data-submit', '');
		await search('an');
		key(text(), 'Enter');
		expect(clicked).toHaveBeenCalledTimes(1);
		expect(heard.at(-1)).toBe(`submit:${value}`);

		(document.getElementById('save') as HTMLButtonElement).disabled = true;
		x('Ana Pérez').click();
		await search('an');
		key(text(), 'Enter');
		expect(clicked).toHaveBeenCalledTimes(1);
		expect(heard.filter((each) => each.startsWith('submit:'))).toHaveLength(1);
	});

	it('sends its form by its first submit <input>, or as Enter does without one, and none without a form', async () => {
		page('empty.html', `<form>${fixture('empty.html')}<input name="note"><input type="submit" value="Go" id="go"></form>`);
		host().setAttribute('data-submit', '');
		const heard = told();
		const clicked = vi.fn();
		document.getElementById('go')!.addEventListener('click', clicked);
		await search('an');
		key(text(), 'Enter');
		expect(clicked).toHaveBeenCalledTimes(1);

		stop?.();
		page('empty.html', `<form>${fixture('empty.html')}</form>`);
		host().setAttribute('data-submit', '');
		const sent = told();
		await search('an');
		key(text(), 'Enter');
		expect(sent.at(-1)).toBe(`submit:${JSON.stringify([{ id: '1', label: 'Ana Pérez' }])}`);

		stop?.();
		page('empty.html');
		host().setAttribute('data-submit', '');
		const alone = told();
		await search('an');
		key(text(), 'Enter');
		expect(alone).toHaveLength(3);
		expect(heard.filter((each) => each.startsWith('submit:'))).toHaveLength(1);
	});

	it('of one more of several, or of what was typed into chips, is told too, unless it takes no more', async () => {
		page('several.html');
		const heard = told();
		host().setAttribute('data-max-values', '3');
		await search('an');
		key(text(), 'Enter');
		expect(heard.at(-1)).toBe(`antilia-autocomplete-choose:${native().value} {"id":"2","label":"Andrés Gil"}`);
		await search('ju');
		key(text(), 'Enter');
		expect(heard).toHaveLength(3);

		stop?.();
		page('written.html');
		const typed = told();
		type('go');
		key(text(), ',');
		expect(typed.at(-1)).toBe('antilia-autocomplete-choose:["rust","go"] {"id":"go","label":"go"}');
	});
});

describe('a find bar', () => {
	it('tells of each pick by its <input>, which it empties then, and keeps no chip', async () => {
		page('pick.html', `<form>${fixture('pick.html')}</form>`);
		host().setAttribute('data-submit', '');
		expect(check('pick')).toEqual([]);
		const heard = told();
		await search('an');
		key(text(), 'ArrowDown');

		expect(key(text(), 'Enter').defaultPrevented).toBe(true);

		const value = JSON.stringify([{ id: '2', label: 'Andrés Gil' }]);
		expect(heard).toEqual([`input:${value}`, `change:${value}`,
			`antilia-autocomplete-choose:${value} {"id":"2","label":"Andrés Gil"}`, `submit:${value}`]);
		expect(native().value).toBe('');
		expect(chips()).toEqual([]);
		expect(text().hidden).toBe(false);
		expect(text().value).toBe('');
		expect(text().placeholder).toBe('Type to search…');
		expect(document.activeElement).toBe(text());
		expect(menu().hidden).toBe(true);

		await search('mor');
		row(0).click();
		expect(heard.at(-1)).toBe(`submit:${JSON.stringify([{ id: '4', label: 'Luis Mora' }])}`);
		expect(native().value).toBe('');
	});
});

describe('a search box', () => {
	/** A call of a change of the page's auto-complete. */
	const change = (): Call => Object.freeze({ element: native(), event: 'change', fields: {} });

	it('is its text, which its <input> says as the user types, and tells changed when left, or by Enter', async () => {
		page('search.html', `<form>${fixture('search.html')}</form>`);
		expect(check('search')).toEqual([]);
		const heard = told();
		expect([native().value, text().value]).toEqual(['ana', 'ana']);

		type('an');
		await vi.advanceTimersByTimeAsync(200);
		expect(options()).toHaveLength(5);
		expect(active()).toBeNull();
		expect(text().hasAttribute('aria-activedescendant')).toBe(false);
		text().dispatchEvent(new Event('change', { bubbles: true }));
		text().dispatchEvent(new Event('change', { bubbles: true }));
		expect(heard).toEqual(['input:an', 'change:an']);

		type('ana');
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);
		expect(heard).toEqual(['input:an', 'change:an', 'input:ana', 'change:ana']);
		expect(menu().hidden).toBe(true);
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);
		expect(heard).toHaveLength(4);
	});

	it('shows the label of the choice Up and Down reach, the text typed above the first one and by Escape', async () => {
		page('search.html');
		text().focus();
		key(text(), 'ArrowDown');
		await vi.advanceTimersByTimeAsync(0);

		expect(unplaced()).toBe(serialized(fixture('search-open.html')));
		expect(check('search-open')).toEqual([]);
		key(text(), 'ArrowDown');
		expect([active(), text().value, native().value]).toEqual(['Ana Pérez', 'Ana Pérez', 'Ana Pérez']);
		key(text(), 'ArrowDown');
		expect([active(), text().value, native().value]).toEqual(['Juana Ríos', 'Juana Ríos', 'Juana Ríos']);
		key(text(), 'ArrowUp');
		key(text(), 'ArrowUp');
		expect([active(), text().value, native().value]).toEqual([null, 'ana', 'ana']);
		key(text(), 'ArrowUp');
		expect(active()).toBeNull();
		key(text(), 'PageDown');
		key(text(), 'PageDown');
		expect(text().value).toBe('Pedro Ana');

		expect(key(text(), 'Escape').defaultPrevented).toBe(true);
		expect([text().value, native().value]).toEqual(['ana', 'ana']);
		expect(menu().hidden).toBe(true);
	});

	it('takes the label of a choice by Enter on one a key reached, or by a click, not on one the pointer reached', async () => {
		page('search.html', `<form>${fixture('search.html')}</form>`);
		const heard = told();
		text().focus();
		key(text(), 'ArrowDown');
		await vi.advanceTimersByTimeAsync(0);
		key(text(), 'ArrowDown');
		key(text(), 'ArrowDown');

		expect(key(text(), 'Enter').defaultPrevented).toBe(true);

		expect([text().value, native().value]).toEqual(['Juana Ríos', 'Juana Ríos']);
		expect(heard).toEqual(['input:Juana Ríos', 'change:Juana Ríos',
			'antilia-autocomplete-choose:Juana Ríos {"id":"3","label":"Juana Ríos"}']);
		expect(menu().hidden).toBe(true);
		expect(document.activeElement).toBe(text());

		await search('pedro');
		row(0).dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
		expect(active()).toBe('Pedro Ana');
		expect(key(text(), 'Enter').defaultPrevented).toBe(false);
		expect([text().value, heard.at(-1)]).toEqual(['pedro', 'change:pedro']);

		await search('mor');
		row(0).click();
		expect([text().value, native().value]).toEqual(['Luis Mora', 'Luis Mora']);
	});

	it('shows the text the server took when it refuses a change, the one it writes, and its own after a form reset', async () => {
		page('search.html', `<form>${fixture('search.html')}</form>`);
		type('juana');
		text().dispatchEvent(new Event('change', { bubbles: true }));
		const call = change();
		server_.call(call, 'start');
		server_.call(call, 'done');
		expect([text().value, native().value]).toEqual(['ana', 'ana']);

		native().setAttribute('value', 'pedro');
		await observed();
		expect([text().value, native().value]).toEqual(['pedro', 'pedro']);
		type('x');
		const taken = change();
		server_.call(taken, 'start');
		server_.call(taken, 'done');
		expect([text().value, native().value]).toEqual(['pedro', 'pedro']);

		type('luis');
		part<HTMLFormElement>('form').reset();
		await vi.advanceTimersByTimeAsync(0);
		expect([text().value, native().value]).toEqual(['pedro', 'pedro']);
	});
});

describe('the fewest characters', () => {
	it('searched for are those the auto-complete says, 0 too, when ArrowDown in the empty box shows every choice', async () => {
		page('empty.html');
		text().focus();
		for (const said of [null, '', 'x', '-1', '1.5']) {
			if (said === null) {
				host().removeAttribute('data-min-length');
			} else {
				host().setAttribute('data-min-length', said);
			}
			key(text(), 'ArrowDown');
			await vi.advanceTimersByTimeAsync(200);
			expect(fetched, String(said)).not.toHaveBeenCalled();
		}

		host().setAttribute('data-min-length', '0');
		key(text(), 'ArrowDown');
		await vi.advanceTimersByTimeAsync(0);

		expect(fetched.mock.calls.map(([url]) => url)).toEqual(['/autocompletes?r=form:customer.choices&term=']);
		expect(options()).toEqual(NAMES);
		await search('mor');
		expect(options()).toEqual(['Luis Mora']);
		await search('');
		expect(options()).toHaveLength(NAMES.length);
	});

	it('of a <input> the server wrote are compared by their presence only', () => {
		expect(checkFixture(CONTRACT, 'several', fixture('several.html')
			.replace('value="1, 4"', 'value="[&quot;1&quot;,&quot;4&quot;]"'))).toEqual([]);
	});
});
