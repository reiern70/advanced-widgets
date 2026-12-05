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

import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import type { BailsApi } from '../../src/bails/host.js';
import type { Started } from '../../src/bails/mount.js';
import type { MenuOptions } from '../../src/bails/widgets/menu.js';

/** The menu's module, loaded once the page has its client, as a page loads it. */
async function menu() {
	return import('../../src/bails/widgets/menu.js');
}

const OPTIONS: MenuOptions = { orientation: 'horizontal', design: 'bar', inline: false, openOnHover: false, label: 'Menu' };

/** An event of the menu, as antilia_widgets::menu::Menu writes it: a link with a key and the client's URL. */
function event(key: string, label: string, link: 'antilia-menu-link' | 'antilia-menu-submenu-link', more = ''): string {
	return (
		`<a class="${link}" id="main-item-${key}" href="/notes?s=7.1&amp;e=main.${key}~K" ` +
		`data-bails-on-click="/notes?s=7.1&amp;e=main.${key}" data-menu-item="${key}"${more}>` +
		`<span class="antilia-menu-label">${label}</span></a>`
	);
}

/** The menu's element, as the server writes it: a link to the page shown, a drop-down with a submenu, a disabled item. */
const MENU =
	'<nav id="main" class="antilia-menu antilia-menu-horizontal antilia-menu-bar" data-antilia="menu">' +
	'<ul class="antilia-menu-list">' +
	'<li class="antilia-menu-item"><a class="antilia-menu-link" id="main-item-home" href="/notes" ' +
	'aria-current="page" data-menu-item="home"><span class="antilia-menu-icon" aria-hidden="true">' +
	'<i class="icon-home"></i></span><span class="antilia-menu-label">Home</span></a></li>' +
	'<li class="antilia-menu-item"><a class="antilia-menu-link" id="main-item-file" data-menu-item="file" ' +
	'aria-expanded="false"><span class="antilia-menu-label">File</span></a>' +
	'<ul class="antilia-menu-submenu" id="main-submenu-file" hidden>' +
	`<li class="antilia-menu-submenu-item">${event('new', 'New', 'antilia-menu-submenu-link')}</li>` +
	`<li class="antilia-menu-submenu-item">${event('save', 'Save', 'antilia-menu-submenu-link', ' aria-disabled="true"')
		.replace(/ href="[^"]*"| data-bails-on-click="[^"]*"/g, '')}</li>` +
	'<li class="antilia-menu-separator"></li>' +
	'<li class="antilia-menu-submenu-item"><a class="antilia-menu-submenu-link" id="main-item-export" ' +
	'data-menu-item="export" aria-expanded="false"><span class="antilia-menu-label">Export</span></a>' +
	'<ul class="antilia-menu-submenu" id="main-submenu-export" hidden>' +
	`<li class="antilia-menu-submenu-item">${event('pdf', 'PDF', 'antilia-menu-submenu-link')}</li>` +
	'</ul></li>' +
	'</ul></li>' +
	`<li class="antilia-menu-item">${event('help', 'Help', 'antilia-menu-link')}</li>` +
	'</ul></nav>';

/** The clicks the client took: those on an element with data-bails-on-click whose default was not prevented. */
let sent: string[];
let started: Started | undefined;

/** Takes clicks as the client does, on the document. */
function client(event: MouseEvent): void {
	const source = (event.target as Element | null)?.closest?.('[data-bails-on-click]');
	if (source && !event.defaultPrevented) {
		event.preventDefault();
		sent.push(source.getAttribute('data-bails-on-click')!);
	}
}

beforeEach(() => {
	sent = [];
	const bails: BailsApi = {
		register: vi.fn(),
		onNodeAdded: () => () => undefined,
		onNodeRemoving: () => () => undefined,
		onMessage: () => () => undefined,
		fire: vi.fn(() => true)
	};
	window.Bails = bails;
	document.body.innerHTML = '';
	document.addEventListener('click', client);
});

afterEach(() => {
	started?.destroy();
	started = undefined;
	document.removeEventListener('click', client);
	delete window.Bails;
});

/** Puts the menu into the page and starts it, as the mounter does. */
async function start(options: MenuOptions = OPTIONS) {
	const { startMenu } = await menu();
	document.body.innerHTML = MENU;
	const element = document.getElementById('main')!;
	started = startMenu(element, { ...options });
	const item = (key: string) => document.getElementById(`main-item-${key}`)!;
	const submenu = (key: string) => document.getElementById(`main-submenu-${key}`)!;
	return { element, item, submenu };
}

function key(target: Element, name: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
	target.dispatchEvent(event);
	return event;
}

describe('the menu', () => {
	test('gives the bar and the items the server wrote their roles, the submenus closed', async () => {
		const { element, item, submenu } = await start();

		const bar = element.querySelector('.antilia-menu-list')!;
		expect(bar.getAttribute('role')).toBe('menubar');
		expect(bar.getAttribute('aria-label')).toBe('Menu');
		expect(bar.getAttribute('aria-orientation')).toBe('horizontal');
		expect(item('home').getAttribute('role')).toBe('menuitem');
		expect(item('home').classList.contains('antilia-menu-current')).toBe(true);
		expect(item('home').tabIndex).toBe(0);
		expect(item('file').tabIndex).toBe(-1);
		expect(item('file').getAttribute('aria-haspopup')).toBe('menu');
		expect(item('file').getAttribute('aria-controls')).toBe('main-submenu-file');
		expect(item('file').getAttribute('aria-expanded')).toBe('false');
		expect(submenu('file').getAttribute('role')).toBe('menu');
		expect(submenu('file').hidden).toBe(true);
		expect(element.querySelector('.antilia-menu-separator')!.getAttribute('role')).toBe('separator');
		expect(element.querySelector('.antilia-menu-icon i')).not.toBeNull();
		expect(element.classList.contains('antilia-menu-bar')).toBe(true);
	});

	test('opens a drop-down on a click, and its submenu by the keys', async () => {
		const { item, submenu } = await start();

		item('file').click();

		expect(submenu('file').hidden).toBe(false);
		expect(item('file').getAttribute('aria-expanded')).toBe('true');
		expect(sent).toEqual([]);

		item('export').focus();
		key(item('export'), 'ArrowRight');
		expect(submenu('export').hidden).toBe(false);
		expect(document.activeElement).toBe(item('pdf'));

		key(item('pdf'), 'Escape');
		expect(submenu('export').hidden).toBe(true);
		expect(document.activeElement).toBe(item('export'));
	});

	test("leaves an event's click to the client, and closes the submenus", async () => {
		const { item, submenu } = await start();
		item('file').click();

		item('new').click();

		expect(sent).toEqual(['/notes?s=7.1&e=main.new']);
		expect(submenu('file').hidden).toBe(true);

		item('help').click();
		expect(sent).toEqual(['/notes?s=7.1&e=main.new', '/notes?s=7.1&e=main.help']);
	});

	test('sends an event chosen with Space, as a click', async () => {
		const { item } = await start();
		item('file').click();
		item('new').focus();

		const space = key(item('new'), ' ');

		expect(space.defaultPrevented).toBe(true);
		expect(sent).toEqual(['/notes?s=7.1&e=main.new']);
	});

	test('does nothing for a disabled item', async () => {
		const { item, submenu } = await start();
		item('file').click();
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });

		item('save').dispatchEvent(click);

		expect(click.defaultPrevented).toBe(true);
		expect(sent).toEqual([]);
		expect(submenu('file').hidden).toBe(false);
	});

	test('down the side, opens the submenus in place', async () => {
		const { element, item, submenu } = await start({ ...OPTIONS, orientation: 'vertical', design: 'sidebar', inline: true });

		expect(element.classList.contains('antilia-menu-vertical')).toBe(true);
		expect(element.classList.contains('antilia-menu-inline')).toBe(true);
		item('file').click();

		expect(submenu('file').hidden).toBe(false);
		expect(submenu('file').style.getPropertyValue('--antilia-menu-x')).toBe('');
	});

	test('starts with no options, and stops when destroyed', async () => {
		const { item, submenu } = await start();
		started!.destroy();
		started = undefined;

		item('file').click();
		expect(submenu('file').hidden).toBe(true);

		const { startMenu } = await menu();
		started = startMenu(document.getElementById('main')!, null);
		expect(document.querySelector('.antilia-menu-list')!.getAttribute('role')).toBe('menubar');
		item('file').click();
		expect(submenu('file').hidden).toBe(false);
	});
});
