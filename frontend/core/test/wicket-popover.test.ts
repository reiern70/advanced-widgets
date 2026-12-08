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

import open from '@antilia/rendered/contract/popover/open.html?raw';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const TRIGGER = '<button type="button" id="status-button">Status</button>';

beforeAll(() => {
	window.Wicket = { Event: { subscribe: vi.fn(), unsubscribe: vi.fn() } };
	document.body.innerHTML = TRIGGER + open.replace(' popover="manual"', '');
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-popover.js', () => {
	it('starts the popovers of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/popover.js');
		const trigger = document.getElementById('status-button')!;
		expect(trigger.hasAttribute('aria-expanded')).toBe(false);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(document.querySelector<HTMLElement>('.antilia-popover')!.hidden).toBe(false);
	});

	it('keeps Wicket.Popover, deprecated, and starts once however often the script runs', async () => {
		const popover = window.Wicket!.Popover;
		expect(typeof (popover as { show?: unknown }).show).toBe('function');
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/popover.js');
		expect(window.Wicket!.Popover).toBe(popover);
	});
});
