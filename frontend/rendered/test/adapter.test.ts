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

import { callOf, checkCallName, fieldsFrom, withQuery } from '../src/adapter.js';
import { type Call, CALL_NAME, fieldsOf, noServer, routeOf, sameOrigin } from '../src/index.js';

describe('the adapter of a page without a server', () => {
	it('sends nothing, hears nothing and has no token', () => {
		const listener = vi.fn();

		expect(noServer.name).toBe('none');
		expect(noServer.fire(document.body, 'close', { a: '1' })).toBe(false);
		expect(noServer.takes(document.body, 'close')).toBe(false);
		noServer.onNodeAdded(listener)();
		noServer.onNodeRemoving(listener)();
		noServer.onCall(listener)();
		noServer.register('antilia.x', listener)();
		expect(listener).not.toHaveBeenCalled();
		expect(noServer.resourceUrl('/choices', { term: 'a' })).toBeNull();
		expect(noServer.token()).toBeNull();
		expect(noServer.headers()).toEqual({});
		expect(Object.isFrozen(noServer.headers())).toBe(true);
	});

	it('refuses to register a function under a name an answer could not call', () => {
		expect(() => noServer.register('Antilia.x', vi.fn())).toThrow(TypeError);
	});
});

describe('the names of the functions an answer calls', () => {
	it('are lowercase letters, digits, dots and dashes, a letter first', () => {
		for (const name of ['antilia.notifications.show', 'antilia-table-top', 'a', 'a1.b-2']) {
			expect(CALL_NAME.test(name), name).toBe(true);
			expect(() => checkCallName(name), name).not.toThrow();
		}
		for (const name of ['', 'Show', '1a', '.a', '-a', 'a b', 'a/b', 'a_b', 'é']) {
			expect(CALL_NAME.test(name), name).toBe(false);
			expect(() => checkCallName(name), name).toThrow('is no name of a function an answer calls');
		}
		expect(() => checkCallName(undefined as unknown as string)).toThrow('"undefined" is no name');
	});
});

describe('a URL of the page\'s server', () => {
	it('is kept as it is when it is http(s) of the page\'s origin', () => {
		for (const url of ['./page?1-1.0-b', '/page', 'page', '?1-1.0-b', 'http://localhost:3000/x']) {
			expect(sameOrigin(url, document), url).toBe(url);
		}
	});

	it('is none when it is of another origin, no http(s), empty or no URL', () => {
		for (const url of ['https://other.example/page', '//other.example/page', 'javascript:alert(1)',
			' JavaScript:alert(1)', 'data:text/html,x', 'https://localhost:3000/page', 'http://localhost:3001/page', '',
			'   ', 'http://[x', null]) {
			expect(sameOrigin(url, document), String(url)).toBeNull();
		}
	});

	it('takes the fields into its query, encoded, before its fragment', () => {
		expect(withQuery('/choices', { term: 'a&b =ü', s: '7f.3' })).toBe('/choices?term=a%26b%20%3D%C3%BC&s=7f.3');
		expect(withQuery('/choices?x=1', { term: 'a' })).toBe('/choices?x=1&term=a');
		expect(withQuery('/choices?', { term: 'a' })).toBe('/choices?term=a');
		expect(withQuery('/choices?x=1&', { term: 'a' })).toBe('/choices?x=1&term=a');
		expect(withQuery('/choices#top', { keys: ['a', 2], none: null })).toBe('/choices?keys=a&keys=2#top');
		expect(withQuery('/c?x#y?z', { a: 'b' })).toBe('/c?x&a=b#y?z');
	});

	it('is as it is without fields', () => {
		expect(withQuery('/choices#top')).toBe('/choices#top');
		expect(withQuery('/choices', { none: undefined, empty: [] })).toBe('/choices');
	});
});

describe('the fields of a call a server\'s client keeps', () => {
	it('are by their names, from a list of names and values, a list for a name sent more than once', () => {
		const fields = fieldsFrom([{ name: 'tab', value: '2' }, { name: 'keys', value: 'a' }, { name: 'n', value: 3 },
			{ name: 'keys', value: 'b' }, { name: 'open', value: false }, { name: 'keys', value: 'c' }]);

		expect(fields).toEqual({ tab: '2', keys: ['a', 'b', 'c'], n: 3, open: false });
		expect(Object.isFrozen(fields)).toBe(true);
		expect(Object.isFrozen(fields.keys)).toBe(true);
	});

	it('are by their names from an object of them', () => {
		expect(fieldsFrom({ tab: '2', keys: ['a', 1, null], none: null })).toEqual({ tab: '2', keys: ['a', 1] });
	});

	it('leave out what is no field, and values that are no text, number or boolean, as files', () => {
		const file = new Blob(['x']);

		expect(fieldsFrom([{ name: 'file', value: file }, { value: 'a' }, null, 'x', { name: 'kept', value: 'k' },
			{ name: 'gone' }])).toEqual({ kept: 'k' });
		for (const none of [undefined, null, 'a=b', 3]) {
			expect(fieldsFrom(none), String(none)).toEqual({});
		}
	});
});

describe('the call of what a server\'s client keeps of one', () => {
	const element = document.createElement('button');
	const read = (kept: Record<string, unknown>): Call | null =>
		kept.e === 'gone' ? null : { element, event: String(kept.e), fields: fieldsFrom(kept.ep) };

	it('is made once, frozen, and is the same at each of its moments', () => {
		const kept = { e: 'change', ep: [{ name: 'v', value: 'a' }] };
		const reader = vi.fn(read);

		const call = callOf(kept, reader);
		expect(call).toEqual({ element, event: 'change', fields: { v: 'a' } });
		expect(Object.isFrozen(call)).toBe(true);
		expect(callOf(kept, reader)).toBe(call);
		expect(reader).toHaveBeenCalledOnce();
		expect(callOf({ e: 'change' }, reader)).not.toBe(call);
	});

	it('is none for what is no object, or what has no element or event', () => {
		expect(callOf(undefined, read)).toBeNull();
		expect(callOf('change', read)).toBeNull();
		expect(callOf({ e: 'gone' }, read)).toBeNull();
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
