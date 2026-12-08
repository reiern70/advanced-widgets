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

import { describe, expect, it } from 'vitest';

import { ANTILIA_LOOK, LOOK_PARTS } from '../../core/src/look.js';
import { CALL_NAME } from '../src/adapter.js';
import { checkFixture, checkInline, checkStyles, type Contract } from '../src/contract.js';

/** The contracts, by their paths. */
const CONTRACTS = import.meta.glob<Contract>('../contract/*.json', { import: 'default', eager: true });

/** The fixtures, by their paths. */
const FIXTURES = import.meta.glob<string>('../contract/*/*.html', { query: '?raw', import: 'default', eager: true });

/** The style sheets, by their paths. */
const SHEETS = import.meta.glob<string>('../styles/**/*.css', { query: '?raw', import: 'default', eager: true });

/** @returns the style sheet of styles/ at the path */
function sheet(path: string): string {
	const found = SHEETS[`../styles/${path}`];
	expect(found, path).toBeDefined();
	return found;
}

const clipboard = CONTRACTS['../contract/clipboard.json'];

/** @returns the clipboard's fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/clipboard/${name}`];
}

describe('the contracts', () => {
	it('are those of the widgets, the clipboard\'s among them', () => {
		expect(Object.keys(CONTRACTS)).toContain('../contract/clipboard.json');
		for (const [path, contract] of Object.entries(CONTRACTS)) {
			expect(path).toBe(`../contract/${contract.widget}.json`);
		}
	});

	it('name parts that are theirs, and the fixtures that are in their folders, each of a state', () => {
		for (const contract of Object.values(CONTRACTS)) {
			const parts = contract.parts.map(({ name }) => name);
			expect(new Set(parts).size, contract.widget).toBe(parts.length);
			for (const part of contract.parts.filter((each) => each.in)) {
				expect(parts, `${contract.widget}: ${part.name} in`).toContain(part.in);
			}
			const named = Object.values(contract.states).flatMap((state) => [...state.parts, ...(state.optional ?? []),
				...(state.absent ?? []), ...Object.keys(state.classes ?? {}), ...Object.keys(state.lacks ?? {}),
				...Object.keys(state.texts ?? {})]);
			for (const name of [...named, ...contract.events.map(({ part }) => part)]) {
				expect(parts, `${contract.widget}: ${name}`).toContain(name);
			}
			const fixtures = Object.values(contract.states).flatMap((state) => state.fixtures);
			expect(fixtures.map((name) => `../contract/${contract.widget}/${name}`).sort(), contract.widget)
				.toEqual(Object.keys(FIXTURES).filter((path) => path.startsWith(`../contract/${contract.widget}/`)).sort());
		}
	});

	it('name the functions an answer calls as an adapter registers them, each once', () => {
		for (const contract of Object.values(CONTRACTS)) {
			const names = (contract.calls ?? []).map(({ name }) => name);
			expect(new Set(names).size, contract.widget).toBe(names.length);
			for (const name of names) {
				expect(name, contract.widget).toMatch(CALL_NAME);
			}
		}
	});

	it('give the parts of the looks the classes of AW\'s look', () => {
		for (const contract of Object.values(CONTRACTS)) {
			for (const part of contract.parts.filter((each) => each.look)) {
				expect(Object.keys(LOOK_PARTS), `${contract.widget}: ${part.name}`).toContain(part.look);
				const classes = (ANTILIA_LOOK.classes[part.look as keyof typeof LOOK_PARTS] ?? '').split(' ').filter(Boolean);
				expect(part.classes ?? [], `${contract.widget}: ${part.name}`).toEqual(expect.arrayContaining(classes));
			}
		}
	});

	it('are kept by their fixtures', () => {
		for (const contract of Object.values(CONTRACTS)) {
			for (const [state, { fixtures }] of Object.entries(contract.states)) {
				for (const name of fixtures) {
					const html = FIXTURES[`../contract/${contract.widget}/${name}`];
					expect(checkFixture(contract, state, html), `${contract.widget}, ${state}: ${name}`).toEqual([]);
				}
			}
		}
	});

	it('are kept by the style sheets that draw their states', () => {
		for (const contract of Object.values(CONTRACTS)) {
			expect(checkStyles(contract, sheet), contract.widget).toEqual([]);
		}
	});
});

describe('a fixture that breaks the clipboard\'s contract', () => {
	const idle = fixture('idle.html');

	it('lacks an attribute the root needs, or has one of a value it may not take', () => {
		expect(checkFixture(clipboard, 'idle', idle.replace(' data-antilia-copied="Copied"', '')))
			.toEqual(['root has no data-antilia-copied']);
		expect(checkFixture(clipboard, 'idle', idle.replace('<button', '<button data-antilia-copy-on="click"')))
			.toEqual(['root has data-antilia-copy-on="click", not one of dblclick']);
		expect(checkFixture(clipboard, 'idle', idle.replace(' aria-hidden="true"', '')))
			.toEqual(['mark has no aria-hidden']);
	});

	it('has a URL a server chooses that is not of the page\'s origin', () => {
		const urls: Contract = { ...clipboard, parts: clipboard.parts.map((part) => part.name === 'root'
			? { ...part, attributes: { ...part.attributes, 'data-to': { required: false, server: 'url' } } }
			: part) };
		for (const url of ['/copy?to=1', 'copy', '../copy']) {
			expect(checkFixture(urls, 'idle', idle.replace('<button', `<button data-to="${url}"`)), url).toEqual([]);
		}
		for (const url of ['https://elsewhere.example/copy', '//elsewhere.example/copy', ' \\\\elsewhere', 'data:x',
			'jav\tascript:x', '\x01//elsewhere.example', '/\n/elsewhere.example', 'http://[']) {
			expect(checkFixture(urls, 'idle', idle.replace('<button', `<button data-to="${url}"`)), url)
				.toEqual([`root has data-to="${url}", not a URL of the page's origin`]);
		}
	});

	it('has a data-antilia attribute the contract does not name', () => {
		expect(checkFixture(clipboard, 'idle', idle.replace('<button', '<button data-antilia-options="{}"')))
			.toEqual(['root has data-antilia-options, which the contract does not name']);
	});

	it('lacks a part or a class, or has one it may not have in its state', () => {
		expect(checkFixture(clipboard, 'idle', idle.replace(/<template>.*<\/template>/, '')))
			.toEqual(['idle has no template (:scope > template)', 'idle has no mark (.antilia-clipboard-copied)',
				'idle has no status ([role="status"])']);
		expect(checkFixture(clipboard, 'idle', idle.replace('class="antilia-clipboard-status"', 'class="x"')))
			.toEqual(['status has no class antilia-clipboard-status']);
		expect(checkFixture(clipboard, 'idle', idle.replace('<button', '<button class="antilia-clipboard-host"')))
			.toEqual(['root has the class antilia-clipboard-host in idle']);
		expect(checkFixture(clipboard, 'copied', idle)).toEqual([
			'copied has no shown-mark (:scope > .antilia-clipboard-copied)',
			'copied has no page-status (:scope > #antilia-clipboard-status)',
			'root has no class antilia-clipboard-host in copied',
			'page-status says null in copied, not "Copied"'
		]);
		expect(checkFixture(clipboard, 'no-script', fixture('copied.html'))).toEqual([
			'no-script has shown-mark, which it has not',
			'no-script has page-status, which it has not'
		]);
		expect(checkFixture(clipboard, 'clicked', idle)).toEqual(['clipboard has no state clicked']);
	});

	it('has what a strict Content Security Policy refuses', () => {
		expect(checkFixture(clipboard, 'idle', idle.replace('<button', '<button style="color: red" onclick="go()"')))
			.toEqual(['a style attribute on <button>', 'an event handler onclick on <button>']);
		expect(checkFixture(clipboard, 'idle', `${idle}<script>go()</script><style>p {}</style>`))
			.toEqual(['a <script>', 'a <style>']);
		expect(checkFixture(clipboard, 'idle', idle.replace('<template>', '<template><a href=" javascript:go()">x</a>')))
			.toEqual(['a javascript: URL in href of <a>']);
		expect(checkInline(document.createElement('div'))).toEqual([]);
	});
});

describe('a fixture of the notifications\' contract', () => {
	const notifications = CONTRACTS['../contract/notifications.json'];
	const written = FIXTURES['../contract/notifications/written.html'];

	it('may give a notification a type of the application\'s own, by a name', () => {
		const typed = written.replace('data-type="info" data-timeout', 'data-type="note-2" data-timeout');
		expect(typed).not.toBe(written);
		expect(checkFixture(notifications, 'written', typed)).toEqual([]);
		expect(checkFixture(notifications, 'written', typed.replace('note-2', 'Note 2')))
			.toEqual(['written has data-type="Note 2", not one of /^[a-z][a-z0-9-]*$/']);
	});

	it('may leave out the button closing a notification, which keeps its contract where there is one', () => {
		const button = '<button type="submit" class="antilia-notification-close" title="Close" aria-label="Close">×</button>';
		expect(written).toContain(button);
		expect(checkFixture(notifications, 'written', written.replace(button, ''))).toEqual([]);
		expect(checkFixture(notifications, 'written', written.replace(button, button.replace('submit', 'reset'))))
			.toEqual(['written-close has type="reset", not one of submit, button']);
	});
});

describe('a server\'s event on a part', () => {
	const tabs = CONTRACTS['../contract/tabs.json'];
	const settings = FIXTURES['../contract/tabs/settings.html'];
	const root = 'data-antilia-tabs=""';

	it('is the URL in data-antilia-on-<event> of the part the contract fires it on', () => {
		expect(settings).toContain(root);
		expect(checkFixture(tabs, 'chosen', settings.replace(root, `${root} data-antilia-on-select="/settings?select"`)))
			.toEqual([]);
	});

	it('is none of the events a module dispatches on a part of the page, which it names apart', () => {
		const autocomplete = CONTRACTS['../contract/autocomplete.json'];
		const empty = FIXTURES['../contract/autocomplete/empty.html'];
		const native = 'class="antilia-autocomplete-native"';
		expect(autocomplete.events.filter(({ dom }) => dom).map(({ name }) => name))
			.toEqual(['antilia-autocomplete-action', 'antilia-autocomplete-choose']);
		expect(checkFixture(autocomplete, 'empty', empty.replace('data-antilia-autocomplete=""',
			'data-antilia-autocomplete="" data-antilia-on-action="/customer?action"'))).toEqual([]);
		expect(checkFixture(autocomplete, 'empty', empty.replace(native,
			`${native} data-antilia-on-antilia-autocomplete-choose="/customer?choose"`)))
			.toEqual(['native has data-antilia-on-antilia-autocomplete-choose, which the contract does not name']);
	});

	it('is no other event, nor on another part', () => {
		expect(checkFixture(tabs, 'chosen', settings.replace(root, `${root} data-antilia-on-open="/settings?open"`)))
			.toEqual(['root has data-antilia-on-open, which the contract does not name']);
		expect(checkFixture(tabs, 'chosen', settings.replace('role="tablist"',
			'role="tablist" data-antilia-on-select="/settings?select"')))
			.toEqual(['list has data-antilia-on-select, which the contract does not name']);
	});
});

describe('a contract that a fixture cannot keep', () => {
	it('names a state\'s part that is no part, or parts in each other', () => {
		const broken: Contract = { ...clipboard, parts: [...clipboard.parts,
			{ name: 'a', in: 'b', selector: 'p' }, { name: 'b', in: 'a', selector: 'p' }],
		states: { idle: { fixtures: [], parts: ['root', 'nothing', 'a'] } } };

		expect(checkFixture(broken, 'idle', fixture('idle.html')))
			.toEqual(['idle names nothing, which is no part', 'idle has no a (p)']);
	});

	it('finds a rule of a list of selectors whatever lines the sheet breaks it into', () => {
		const rule = { sheet: 'x.css', selector: 'p .a, p .b', declarations: { display: 'none' } };
		const broken: Contract = { ...clipboard, states: { idle: { fixtures: [], parts: [], styles: [rule] } } };

		expect(checkStyles(broken, () => 'p .a,\n\tp  .b {\n\tdisplay: none;\n}')).toEqual([]);
		expect(checkStyles(broken, () => 'p .a, p .c { display: none; }'))
			.toEqual(['x.css has no p .a, p .b { display: none } for idle']);
	});

	it('wants a rule a style sheet has not', () => {
		const rule = { sheet: 'server/clipboard.css', selector: '[data-antilia-copy]', declarations: { display: 'none' } };
		const broken: Contract = { ...clipboard, states: { idle: { fixtures: [], parts: [], styles: [rule,
			{ ...rule, media: '(scripting: none)', declarations: { display: 'block' } }] } } };

		expect(checkStyles(broken, sheet)).toEqual([
			'server/clipboard.css has no [data-antilia-copy] { display: none } for idle',
			'server/clipboard.css has no [data-antilia-copy] { display: block } for idle'
		]);
	});
});

describe('the tags a part may have', () => {
	const menu = CONTRACTS['../contract/menu.json'];
	const bar = FIXTURES['../contract/menu/bar.html'];

	it('are those the contract lists: the menu\'s root a <nav>, or a <div> in a nav of the page', () => {
		expect(bar.startsWith('<nav ')).toBe(true);
		expect(checkFixture(menu, 'closed', bar)).toEqual([]);
		const div = `<nav>${bar.replace(/^<nav /, '<div ').replace(/<\/nav>$/, '</div>')}</nav>`;
		expect(checkFixture(menu, 'closed', div)).toEqual([]);
		const span = bar.replace(/^<nav /, '<span ').replace(/<\/nav>$/, '</span>');
		expect(checkFixture(menu, 'closed', span)).toContain('root is a <span>, not one of nav, div');
	});

	it('are any where the contract lists none', () => {
		expect(menu.parts.find((part) => part.name === 'item')?.tags).toBeUndefined();
		expect(checkFixture(menu, 'closed', bar.replaceAll('<li ', '<div ').replaceAll('</li>', '</div>'))
			.filter((problem) => problem.includes(' is a <'))).toEqual([]);
	});
});

describe('the classes a part may have', () => {
	const wizard = CONTRACTS['../contract/wizard.json'];
	const first = FIXTURES['../contract/wizard/first.html'];
	const next = 'ant-button ant-button--primary antilia-wizard-next';

	it('are its own and its optional ones, where the contract lists optional ones', () => {
		expect(checkFixture(wizard, 'first', first.replace(next, `${next} ant-button--medium`))).toEqual([]);
		expect(checkFixture(wizard, 'first', first.replace(next, `${next} ant-button--danger`)))
			.toEqual(['next has the class ant-button--danger, which the contract does not allow']);
	});

	it('are any where the contract lists none', () => {
		expect(wizard.parts.find((part) => part.name === 'root')?.['optional-classes']).toBeUndefined();
		expect(checkFixture(wizard, 'first', first.replace('class="antilia-wizard"', 'class="antilia-wizard card"')))
			.toEqual([]);
	});
});

describe('a value a server chooses', () => {
	const menu = CONTRACTS['../contract/menu.json'];
	const bar = FIXTURES['../contract/menu/bar.html'];

	it('is any: Wicket writes the place of each item in data-menu-item', () => {
		expect(checkFixture(menu, 'closed', bar.replace('data-menu-item="home"', 'data-menu-item="0"')
			.replace('data-menu-item="new"', 'data-menu-item="1-0"'))).toEqual([]);
	});
});
