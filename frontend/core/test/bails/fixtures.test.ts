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
 * The fixtures of the options, src/bails/fixtures: the JSON the Rust side of each widget writes, which Bails' tests
 * compare its structs with. Here they are checked against the glue: each names only options its widget's type knows,
 * at any depth, and every option that type requires, so tsc fails on an option renamed, added or taken away on
 * either side; and each widget starts with each of them on the element Bails writes, as a page starts it. That
 * every widget the build makes has its fixture is the build's test.
 */

import { afterEach, beforeAll, describe, expect, test, vi } from 'vitest';

import type { DatePickerOptions } from '../../src/date-picker.js';
import type { DropdownOptions } from '../../src/dropdown.js';
import type { BailsApi } from '../../src/bails/host.js';
import type { AutocompleteOptions } from '../../src/bails/widgets/autocomplete.js';
import type { ChipsOptions } from '../../src/bails/widgets/chips.js';
import type { ClipboardOptions } from '../../src/bails/widgets/clipboard.js';
import type { Rows, TableOptions } from '../../src/bails/widgets/data-table.js';
import type { DialogSettings } from '../../src/bails/widgets/dialog.js';
import type { MenuOptions } from '../../src/bails/widgets/menu.js';
import type { NotificationsSettings } from '../../src/bails/widgets/notifications.js';
import type { TabsOptions } from '../../src/bails/widgets/tabs.js';
import type { UploaderOptions } from '../../src/bails/widgets/uploader.js';
import autocomplete from '../../src/bails/fixtures/autocomplete.json';
import chips from '../../src/bails/fixtures/chips.json';
import clipboard from '../../src/bails/fixtures/clipboard.json';
import dataTableRows from '../../src/bails/fixtures/data-table-rows.json';
import dataTable from '../../src/bails/fixtures/data-table.json';
import datePicker from '../../src/bails/fixtures/date-picker.json';
import dialog from '../../src/bails/fixtures/dialog.json';
import dropdown from '../../src/bails/fixtures/dropdown.json';
import menu from '../../src/bails/fixtures/menu.json';
import notifications from '../../src/bails/fixtures/notifications.json';
import tabs from '../../src/bails/fixtures/tabs.json';
import uploader from '../../src/bails/fixtures/uploader.json';

/** The keys of T it cannot do without, not those of its index signature, as Record<string, string> has. */
type RequiredKeys<T> = keyof {
	[K in keyof T as string extends K ? never : number extends K ? never : object extends Pick<T, K> ? never : K]: K;
};

/**
 * U, a fixture's JSON, where it fits T, the type of the glue that reads it: never for each key T does not have, at
 * any depth, and a key of type never for each one T requires that U lacks. Its values are U's own: JSON gives text
 * where T has a union of names, which the start of the widgets checks.
 */
type Known<T, U> = unknown extends T
	? U
	: U extends readonly (infer E)[]
		? NonNullable<T> extends readonly (infer F)[]
			? readonly Known<F, E>[]
			: never
		: U extends object
			? { [K in keyof U]: K extends keyof NonNullable<T> ? Known<NonNullable<T>[K], U[K]> : never } & {
					[K in Exclude<RequiredKeys<NonNullable<T>>, keyof U>]: never;
				}
			: U;

/** The cases of a fixture, each where it fits T. */
type Cases<T, F> = { [C in keyof F]: Known<T, F[C]> };

/** The fixtures, by their names, each checked against its type. */
const FIXTURES: Record<string, Record<string, unknown>> = {
	autocomplete: autocomplete satisfies Cases<AutocompleteOptions, typeof autocomplete>,
	chips: chips satisfies Cases<ChipsOptions, typeof chips>,
	clipboard: clipboard satisfies Cases<ClipboardOptions, typeof clipboard>,
	'data-table': dataTable satisfies Cases<TableOptions, typeof dataTable>,
	'data-table-rows': dataTableRows satisfies Cases<Rows, typeof dataTableRows>,
	'date-picker': datePicker satisfies Cases<DatePickerOptions, typeof datePicker>,
	dialog: dialog satisfies Cases<DialogSettings, typeof dialog>,
	dropdown: dropdown satisfies Cases<DropdownOptions, typeof dropdown>,
	menu: menu satisfies Cases<MenuOptions, typeof menu>,
	notifications: notifications satisfies Cases<NotificationsSettings, typeof notifications>,
	tabs: tabs satisfies Cases<TabsOptions, typeof tabs>,
	uploader: uploader satisfies Cases<UploaderOptions, typeof uploader>
};

/** The options of a fixture's case as an attribute's value. */
function attribute(options: unknown): string {
	return JSON.stringify(options).replace(/&/g, '&amp;').replace(/'/g, '&#39;');
}

/**
 * The element of each widget as Bails writes it, with its options, and what shows it started with them.
 */
const PAGES: Record<string, { markup: (attribute: string, options: never) => string; started: (options: never) => void }> = {
	autocomplete: {
		markup: (attribute) =>
			`<div class="antilia-autocomplete" data-antilia="autocomplete" data-antilia-options='${attribute}'>` +
			'<input name="customer"></div>',
		started: (options: AutocompleteOptions) => {
			expect(document.querySelector<HTMLInputElement>('input[name="customer"]')!.hidden).toBe(true);
			for (const chosen of options.chosen ?? []) {
				expect(document.body.textContent).toContain(chosen.label);
			}
		}
	},
	chips: {
		markup: (attribute) =>
			`<div class="antilia-autocomplete" data-antilia="chips" data-antilia-options='${attribute}'>` +
			'<input name="tags"></div>',
		started: (options: ChipsOptions) => {
			expect(document.querySelector<HTMLInputElement>('input[name="tags"]')!.hidden).toBe(true);
			for (const chosen of options.chosen ?? []) {
				expect(document.body.textContent).toContain(chosen);
			}
		}
	},
	clipboard: {
		markup: (attribute) =>
			`<button type="button" data-antilia="clipboard" data-antilia-options='${attribute}'>Copy</button>`,
		started: (options: ClipboardOptions) => {
			const button = document.querySelector('button')!;
			expect(button.getAttribute('data-antilia-copy')).toBe(options.text);
			expect(button.getAttribute('data-antilia-copy-on')).toBe(options.on === 'dblclick' ? 'dblclick' : null);
		}
	},
	'data-table': {
		markup: (attribute, options: TableOptions) =>
			`<table id="${options.id}" class="ant-data-table" data-antilia="data-table" data-antilia-options='${attribute}' ` +
			'data-bails-on-action="/orders?e=orders.action"><thead><tr class="navigation"><td>' +
			'<div data-bails-navigation="label" role="status"></div>' +
			'<a class="next" data-dt-action="_bails-next" aria-disabled="true">&gt;</a></td></tr>' +
			'<tr class="ant-data-table-headers"><th></th></tr></thead><tbody></tbody></table>',
		started: () => {
			expect(document.querySelector('table')!.getAttribute('data-antilia')).toBe('data-table');
		}
	},
	'date-picker': {
		markup: (attribute) =>
			`<div class="antilia-datepicker" data-antilia="date-picker" data-antilia-options='${attribute}'>` +
			'<input name="day"></div>',
		started: (options: DatePickerOptions) => {
			if (options.placeholder) {
				expect(document.querySelector(`input[placeholder="${options.placeholder}"]`)).not.toBeNull();
			}
			if (options.open) {
				expect(document.querySelector(`[aria-label="${options.open}"]`)).not.toBeNull();
			}
		}
	},
	dialog: {
		markup: (attribute, options: DialogSettings) =>
			`<div id="edit" class="dialog-theme-default" data-antilia="dialog" data-antilia-options='${attribute}'>` +
			(options.open
				? '<div class="modal-dialog-overlay"><div class="modal-dialog" role="dialog" aria-modal="true">' +
					'<div class="modal-dialog-content"><div class="modal-dialog-header">' +
					'<h2 class="modal-dialog-title">Edit</h2><button type="button" class="modal-dialog-close">×</button>' +
					'</div><div class="modal-dialog-body"><input id="edit-field"></div></div></div></div>'
				: '') +
			'</div>',
		started: (options: DialogSettings) => {
			expect(document.querySelector('.modal-dialog-overlay') !== null).toBe(options.open);
			if (options.open && options.closeLabel) {
				expect(document.querySelector('.modal-dialog-close')!.getAttribute('title')).toBe(options.closeLabel);
			}
		}
	},
	dropdown: {
		markup: (attribute) =>
			`<div class="antilia-dropdown" data-antilia="dropdown" data-antilia-options='${attribute}'>` +
			'<select name="country"><option value="pa">Panamá</option><option value="es">España</option></select></div>',
		started: () => {
			expect(document.body.textContent).toContain('Panamá');
		}
	},
	menu: {
		markup: (attribute, options: MenuOptions) =>
			`<nav id="main" class="antilia-menu antilia-menu-${options.orientation} antilia-menu-${options.design}" ` +
			`data-antilia="menu" data-antilia-options='${attribute}'><ul class="antilia-menu-list">` +
			'<li class="antilia-menu-item"><a class="antilia-menu-link" href="/" aria-current="page">' +
			'<span class="antilia-menu-label">Home</span></a></li>' +
			'<li class="antilia-menu-item"><a class="antilia-menu-link" id="main-item-file">' +
			'<span class="antilia-menu-label">File</span></a>' +
			'<ul class="antilia-menu-submenu" id="main-submenu-file" hidden><li class="antilia-menu-submenu-item">' +
			'<a class="antilia-menu-submenu-link" href="/?s=1&amp;e=main.save~k" data-bails-on-click="/?s=1&amp;e=main.save" ' +
			'data-menu-item="save"><span class="antilia-menu-label">Save</span></a></li></ul></li></ul></nav>',
		started: (options: MenuOptions) => {
			const bar = document.querySelector('.antilia-menu-list')!;
			expect(bar.getAttribute('role')).toBe('menubar');
			expect(bar.getAttribute('aria-orientation')).toBe(options.orientation);
			expect(bar.getAttribute('aria-label')).toBe(options.label);
			expect(document.getElementById('main')!.classList.contains('antilia-menu-inline')).toBe(!!options.inline);
			expect(document.getElementById('main-item-file')!.getAttribute('aria-haspopup')).toBe('menu');
		}
	},
	notifications: {
		markup: (attribute) => `<div id="notes" data-antilia="notifications" data-antilia-options='${attribute}'></div>`,
		started: (options: NotificationsSettings) => {
			for (const shown of options.show ?? []) {
				expect(document.body.textContent).toContain(shown.body);
				expect(document.body.textContent).toContain(shown.title ?? options.titles?.[shown.type] ?? '');
			}
		}
	},
	tabs: {
		markup: (attribute) =>
			`<div id="settings" class="antilia-tabs" data-antilia="tabs" data-antilia-options='${attribute}' ` +
			'data-bails-on-select="/settings?e=tabs.select"><div class="antilia-tabs-list" role="tablist">' +
			['profile', 'billing']
				.map(
					(key) =>
						`<div class="antilia-tab" role="presentation" data-tab="${key}"><a class="antilia-tab-button" ` +
						`role="tab" href="/settings?tab=${key}"><span class="antilia-tab-title">${key}</span></a></div>`
				)
				.join('') +
			'</div><div class="antilia-tabs-panels">' +
			'<div class="antilia-tabs-panel" data-tab="profile" role="tabpanel">Ana</div>' +
			'<div class="antilia-tabs-panel" data-tab="billing" role="tabpanel">Free</div></div></div>',
		started: (options: TabsOptions) => {
			expect(document.querySelector(`[data-tab="${options.selected}"] [role="tab"]`)!.getAttribute('aria-selected'))
				.toBe('true');
		}
	},
	uploader: {
		markup: (attribute) =>
			`<div class="antilia-upload" data-antilia="uploader" data-antilia-options='${attribute}'>` +
			`<input type="hidden" name="photo.grant" value="g"><input type="file" name="photo"></div>`,
		started: () => {
			expect(document.querySelector('input[type="file"]')!.hasAttribute('name')).toBe(false);
		}
	}
};

const bails: BailsApi = {
	fire: () => true,
	register: () => undefined,
	onNodeAdded: () => () => undefined,
	onNodeRemoving: () => () => undefined,
	onMessage: () => () => undefined
};

/** The mounter, once the modules of every widget defined their widgets. */
async function mounter() {
	await Promise.all([
		import('../../src/bails/widgets/autocomplete.js'),
		import('../../src/bails/widgets/chips.js'),
		import('../../src/bails/widgets/clipboard.js'),
		import('../../src/bails/widgets/data-table.js'),
		import('../../src/bails/widgets/date-picker.js'),
		import('../../src/bails/widgets/dialog.js'),
		import('../../src/bails/widgets/dropdown.js'),
		import('../../src/bails/widgets/menu.js'),
		import('../../src/bails/widgets/notifications.js'),
		import('../../src/bails/widgets/tabs.js'),
		import('../../src/bails/widgets/uploader.js')
	]);
	return (await import('../../src/bails/mount.js')).mounter;
}

beforeAll(() => {
	window.Bails = bails;
	vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(dataTableRows.page), {
		headers: { 'Content-Type': 'application/json' }
	})));
	globalThis.ResizeObserver ??= class {
		observe() {}
		unobserve() {}
		disconnect() {}
	} as unknown as typeof ResizeObserver;
});

afterEach(async () => {
	(await mounter()).stop(document.documentElement);
	document.body.innerHTML = '';
	vi.restoreAllMocks();
});

describe('the fixtures of the options', () => {
	test('are those of every widget the tests start, and of the rows of a table', () => {
		expect(Object.keys(FIXTURES).sort()).toEqual([...Object.keys(PAGES), 'data-table-rows'].sort());
	});

	for (const [name, cases] of Object.entries(FIXTURES).filter(([name]) => name in PAGES)) {
		for (const [label, options] of Object.entries(cases)) {
			test(`start the ${name} as ${label}`, async () => {
				const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
				document.body.innerHTML = PAGES[name].markup(attribute(options), options as never);

				(await mounter()).start(document.documentElement);

				expect(errors).not.toHaveBeenCalled();
				PAGES[name].started(options as never);
			});
		}
	}

	test('of the rows of a table are those it shows, with its navigation', async () => {
		const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		document.body.innerHTML = PAGES['data-table'].markup(attribute(dataTable.paged), dataTable.paged as never);

		(await mounter()).start(document.documentElement);

		const page = dataTableRows.page;
		await vi.waitFor(() =>
			expect(document.querySelector('[data-bails-navigation="label"]')!.textContent).toBe(page.navigation.label)
		);
		expect(document.querySelectorAll('tbody tr[data-key]')).toHaveLength(page.rows.length);
		expect(document.querySelector('a.next')!.hasAttribute('aria-disabled')).toBe(false);
		expect(document.body.textContent).toContain(page.rows[0].data.number);
		expect(errors).not.toHaveBeenCalled();
	});
});
