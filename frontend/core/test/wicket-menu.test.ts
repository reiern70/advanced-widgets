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
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

type Subscriber = (event: unknown, ...payload: unknown[]) => void;

/** Wicket.Event as Wicket's Ajax has it: each subscriber gets an event of the topic, then what was published. */
function wicketEvent() {
	const topics = new Map<string, Subscriber[]>();
	return {
		subscribe(topic: string, subscriber: Subscriber): void {
			topics.set(topic, [...(topics.get(topic) ?? []), subscriber]);
		},
		unsubscribe(topic: string, subscriber: Subscriber): void {
			topics.set(topic, (topics.get(topic) ?? []).filter((each) => each !== subscriber));
		},
		publish(topic: string, ...payload: unknown[]): void {
			(topics.get(topic) ?? []).forEach((subscriber) => subscriber({ type: topic }, ...payload));
		},
		topics
	};
}

/** A menu as Menu writes it: an item and a submenu of one item, inside the user's nav. */
const MENU = '<nav><div class="antilia-menu antilia-menu-horizontal antilia-menu-bar" data-antilia-menu="" id="menu">' +
	'<ul class="antilia-menu-list" role="menubar" aria-orientation="horizontal">' +
	'<li class="antilia-menu-item" role="none"><a class="antilia-menu-link" id="menu-item-0" data-menu-item="0" ' +
	'href="#" role="menuitem" tabindex="0"><span class="antilia-menu-label">Home</span></a></li>' +
	'<li class="antilia-menu-item" role="none"><a class="antilia-menu-link" id="menu-item-1" data-menu-item="1" ' +
	'role="menuitem" tabindex="-1" aria-haspopup="menu" aria-controls="menu-menu-1" aria-expanded="false">' +
	'<span class="antilia-menu-label">File</span></a><ul class="antilia-menu-submenu" id="menu-menu-1" role="menu" ' +
	'aria-labelledby="menu-item-1" hidden=""><li class="antilia-menu-submenu-item" role="none">' +
	'<a class="antilia-menu-submenu-link" id="menu-item-1-0" data-menu-item="1-0" href="#" role="menuitem" ' +
	'tabindex="-1"><span class="antilia-menu-label">Save</span></a></li></ul></li></ul></div></nav>';

const events = wicketEvent();
type WicketMenu = { attach(...args: unknown[]): unknown; of(...args: unknown[]): unknown };

beforeAll(() => {
	window.Wicket = { Event: events };
	document.body.innerHTML = MENU;
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-menu.js', () => {
	it('starts the menus of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/menu.js');
		const file = document.getElementById('menu-item-1')!;
		file.click();
		expect(file.getAttribute('aria-expanded')).toBe('false');

		document.dispatchEvent(new Event('DOMContentLoaded'));
		file.click();
		expect(file.getAttribute('aria-expanded')).toBe('true');
		expect(document.getElementById('menu-menu-1')!.hidden).toBe(false);
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);
	});

	it('keeps Wicket.Menu, deprecated: attach and of do nothing', () => {
		const menu = window.Wicket!.Menu as WicketMenu;
		expect(menu.attach('menu', { orientation: 'vertical' })).toBeNull();
		expect(menu.of('menu')).toBeNull();
		expect(document.querySelector('[data-antilia-menu]')!.className)
			.toBe('antilia-menu antilia-menu-horizontal antilia-menu-bar');
	});

	it('starts once, however often the script runs', async () => {
		const menu = window.Wicket!.Menu;
		const subscribers = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/menu.js');
		expect(window.Wicket!.Menu).toBe(menu);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribers);
	});
});
