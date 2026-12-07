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

import { afterEach, describe, expect, it, vi } from 'vitest';

import { sameOrigin, wicketAdapter, type WicketCallAttributes, type WicketGlobal } from '../src/adapters/wicket.js';

type Subscriber = (event: unknown, payload: unknown) => void;

/** A fake of the page's Wicket, which records the calls it makes and the topics it publishes. */
function fake(topics: Record<string, string> | undefined = { AJAX_CALL_INIT: '/ajax/call/init',
	DOM_NODE_ADDED: '/dom/node/added' }) {
	const calls: WicketCallAttributes[] = [];
	const published: Array<[string, unknown]> = [];
	const subscribers = new Map<string, Subscriber[]>();
	const wicket = {
		Ajax: {
			Call: class {
				ajax(attributes: WicketCallAttributes) {
					calls.push(attributes);
				}
			}
		},
		Event: {
			subscribe: (topic: string, subscriber: Subscriber) => {
				subscribers.set(topic, [...(subscribers.get(topic) ?? []), subscriber]);
			},
			unsubscribe: (topic: string, subscriber: Subscriber) => {
				subscribers.set(topic, (subscribers.get(topic) ?? []).filter((each) => each !== subscriber));
			},
			publish: (topic: string, payload: unknown) => {
				published.push([topic, payload]);
			},
			Topic: topics
		}
	} satisfies WicketGlobal;
	return { wicket, calls, published, subscribers };
}

afterEach(() => {
	document.body.innerHTML = '';
	delete (window as { Wicket?: WicketGlobal }).Wicket;
});

describe('the adapter of a page Wicket wrote', () => {
	it('posts an event to the callback URL the element routes it to, with its fields', () => {
		const { wicket, calls, published } = fake();
		document.body.innerHTML = '<div id="dialog1" data-antilia-on-close="./page?1-1.0-dialog"><button id="b"></button></div>';

		expect(wicketAdapter(() => wicket).fire(document.getElementById('b')!, 'close', { reason: 'escape', n: [1, 2] }))
			.toBe(true);

		const sent = { u: './page?1-1.0-dialog', m: 'POST', c: 'dialog1', ep: [{ name: 'reason', value: 'escape' },
			{ name: 'n', value: '1' }, { name: 'n', value: '2' }] };
		expect(calls).toEqual([sent]);
		expect(published).toEqual([['/ajax/call/init', sent]]);
	});

	it('sends no component of a routing element without an id, and publishes the start of the call by its name', () => {
		const { wicket, calls, published } = fake({ AJAX_CALL_INIT: '/own/init' });
		document.body.innerHTML = '<button data-antilia-on-select="http://localhost:3000/page?1-1.0-tabs"></button>';

		expect(wicketAdapter(() => wicket).fire(document.querySelector('button')!, 'select')).toBe(true);
		expect(calls).toEqual([{ u: 'http://localhost:3000/page?1-1.0-tabs', m: 'POST', ep: [] }]);
		expect(published.map(([topic]) => topic)).toEqual(['/own/init']);
	});

	it('fires nothing the element does not route, nor without Wicket\'s Ajax', () => {
		const { wicket, calls } = fake();
		document.body.innerHTML = '<button id="b" data-antilia-on-close="./page?1-1.0-b"></button>';
		const button = document.getElementById('b')!;

		expect(wicketAdapter(() => wicket).fire(button, 'select')).toBe(false);
		expect(wicketAdapter(() => wicket).fire(button, 'close]')).toBe(false);
		expect(wicketAdapter(() => undefined).fire(button, 'close')).toBe(false);
		expect(wicketAdapter(() => ({ Event: wicket.Event })).fire(button, 'close')).toBe(false);
		expect(calls).toEqual([]);
	});

	it('refuses a URL of another origin or that is no http(s)', () => {
		const { wicket, calls } = fake();
		for (const url of ['https://other.example/page', '//other.example/page', 'javascript:alert(1)',
			' JavaScript:alert(1)', 'data:text/html,x', 'https://localhost:3000/page', 'http://localhost:3001/page', '',
			'   ', 'http://[x']) {
			document.body.innerHTML = '<button id="b"></button>';
			document.getElementById('b')!.setAttribute('data-antilia-on-close', url);

			expect(wicketAdapter(() => wicket).fire(document.getElementById('b')!, 'close'), url).toBe(false);
		}
		expect(calls).toEqual([]);
	});

	it('finds the page\'s Wicket when it fires', () => {
		const { wicket, calls } = fake();
		document.body.innerHTML = '<button id="b" data-antilia-on-close="./page?1-1.0-b"></button>';
		const adapter = wicketAdapter();

		expect(adapter.fire(document.getElementById('b')!, 'close')).toBe(false);
		(window as { Wicket?: WicketGlobal }).Wicket = wicket;
		expect(adapter.fire(document.getElementById('b')!, 'close')).toBe(true);
		expect(calls).toHaveLength(1);
	});

	it('tells of the elements Wicket\'s Ajax puts into the page, until told to stop', () => {
		const { wicket, subscribers } = fake();
		const listener = vi.fn();
		const added = document.createElement('div');

		const stop = wicketAdapter(() => wicket).onNodeAdded(listener);
		subscribers.get('/dom/node/added')!.forEach((each) => each({}, added));
		subscribers.get('/dom/node/added')!.forEach((each) => each({}, 'no element'));
		stop();

		expect(listener).toHaveBeenCalledOnce();
		expect(listener).toHaveBeenCalledWith(added);
		expect(subscribers.get('/dom/node/added')).toEqual([]);
	});

	it('listens to the topic by its own name when Wicket names none, and to nothing without Wicket\'s events', () => {
		const { wicket, subscribers } = fake(undefined);

		wicketAdapter(() => wicket).onNodeAdded(vi.fn());

		expect(subscribers.get('/dom/node/added')).toHaveLength(1);
		expect(() => wicketAdapter(() => ({})).onNodeAdded(vi.fn())()).not.toThrow();
	});

	it('has no request token', () => {
		expect(wicketAdapter().token()).toBeNull();
		expect(wicketAdapter().name).toBe('wicket');
	});
});

describe('a callback URL', () => {
	it('is kept as it is when it is http(s) of the page\'s origin', () => {
		for (const url of ['./page?1-1.0-b', '/page', 'page', '?1-1.0-b', 'http://localhost:3000/x']) {
			expect(sameOrigin(url, document), url).toBe(url);
		}
		expect(sameOrigin(null, document)).toBeNull();
	});
});
