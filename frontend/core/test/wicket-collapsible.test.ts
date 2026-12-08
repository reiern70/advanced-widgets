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

import remembered from '@antilia/rendered/contract/collapsible/remembered.html?raw';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { NO_VEIL } from '../src/wicket/collapsible.js';

const ajax = vi.fn();

beforeAll(() => {
	window.Wicket = {
		Event: { subscribe: vi.fn(), unsubscribe: vi.fn(), publish: vi.fn() },
		Ajax: { Call: class { ajax = ajax; } }
	} as unknown as typeof window.Wicket;
	document.body.innerHTML = remembered;
	document.querySelector('details')!.setAttribute('data-antilia-on-toggle', './page?1-1.0-country-details');
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-collapsible.js', () => {
	it('reports the toggles of @antilia/rendered\'s panels with the Wicket adapter, the page veil left down', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/collapsible.js');
		const details = document.querySelector('details')!;
		document.dispatchEvent(new Event('DOMContentLoaded'));

		details.open = true;
		details.dispatchEvent(new Event('toggle'));

		expect(ajax).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
			u: './page?1-1.0-country-details',
			e: 'toggle',
			ep: [{ name: 'open', value: 'true' }, { name: NO_VEIL, value: 'true' }]
		}));
		expect(details.getAttribute('data-antilia-expanded')).toBe('true');
	});
});
