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

import { describe, expect, it, vi } from 'vitest';

import { fieldsOf, noServer, routeOf } from '../src/index.js';

describe('the adapter of a page without a server', () => {
	it('sends nothing, hears nothing and has no token', () => {
		const listener = vi.fn();

		expect(noServer.name).toBe('none');
		expect(noServer.fire(document.body, 'close', { a: '1' })).toBe(false);
		noServer.onNodeAdded(listener)();
		expect(listener).not.toHaveBeenCalled();
		expect(noServer.token()).toBeNull();
	});
});

describe('the fields of an event', () => {
	it('are texts in their order, a field for each item of an array, none for null or undefined', () => {
		expect(fieldsOf({ text: 'A-1', count: 2, open: false, keys: ['a', 3, true], none: null, gone: undefined }))
			.toEqual([
				{ name: 'text', value: 'A-1' },
				{ name: 'count', value: '2' },
				{ name: 'open', value: 'false' },
				{ name: 'keys', value: 'a' },
				{ name: 'keys', value: '3' },
				{ name: 'keys', value: 'true' }
			]);
	});

	it('are none without fields', () => {
		expect(fieldsOf()).toEqual([]);
		expect(fieldsOf({ empty: [] })).toEqual([]);
	});
});

describe('the route of an event', () => {
	it('is the element or the closest one around it with the attribute of the event', () => {
		document.body.innerHTML = '<div id="outer" data-x-close="/a"><p><button id="inner" data-x-open="/b"></button></p></div>';
		const inner = document.getElementById('inner')!;

		expect(routeOf(inner, 'data-x-', 'open')).toBe(inner);
		expect(routeOf(inner, 'data-x-', 'close')).toBe(document.getElementById('outer'));
		expect(routeOf(inner, 'data-x-', 'select')).toBeNull();
	});

	it('is none for an event whose name is not lowercase letters, digits and dashes', () => {
		document.body.innerHTML = '<button id="b" data-x-close="/a"></button>';
		const button = document.getElementById('b')!;

		for (const event of ['', 'Close', 'close]', 'close"], *[x', '1close', 'clo se']) {
			expect(routeOf(button, 'data-x-', event), event).toBeNull();
		}
		expect(routeOf(button, 'data-x-', 'close')).toBe(button);
	});
});
