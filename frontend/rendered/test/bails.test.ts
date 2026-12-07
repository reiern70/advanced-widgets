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

import type { Call, CallPhase } from '../src/adapter.js';
import { type BailsClient, bailsAdapter, BAILS_STATE, BAILS_TOKEN, BAILS_TOKEN_HEADER } from '../src/adapters/bails.js';

type Subscriber = (event: unknown, payload: unknown) => void;

/** A fake of Bails' client, which records what it is given. */
function fake(took = true, topics: Record<string, string> | undefined = { AJAX_CALL_INIT: '/ajax/call/init',
	AJAX_CALL_SUCCESS: '/ajax/call/success', AJAX_CALL_DONE: '/ajax/call/done' }) {
	const listeners: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const unsubscribe = vi.fn();
	const subscribers = new Map<string, Subscriber[]>();
	const functions = new Map<string, (...args: unknown[]) => unknown>();
	const client = {
		fire: vi.fn((_element: Element, _event: string, _fields?: Record<string, unknown>) => took),
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			listeners.push(listener);
			return unsubscribe;
		}),
		onNodeRemoving: vi.fn((listener: (element: Element) => void) => {
			removing.push(listener);
			return unsubscribe;
		}),
		register: vi.fn((name: string, fn: (...args: never[]) => unknown) => {
			functions.set(name, fn as (...args: unknown[]) => unknown);
		}),
		Event: {
			Topic: topics,
			subscribe: (topic: string, subscriber: Subscriber) => {
				subscribers.set(topic, [...(subscribers.get(topic) ?? []), subscriber]);
				return () => subscribers.set(topic, (subscribers.get(topic) ?? []).filter((each) => each !== subscriber));
			}
		}
	} satisfies BailsClient;
	/** Publishes the topic, as the client does: its event, then what it publishes. */
	const publish = (topic: string, payload: unknown) =>
		(subscribers.get(topic) ?? []).forEach((each) => each({ type: topic }, payload));
	/** Calls the function of the name, as an answer does. */
	const call = (name: string, ...args: unknown[]) => functions.get(name)?.(...args);
	return { client, listeners, removing, unsubscribe, subscribers, publish, call };
}

afterEach(() => {
	document.body.innerHTML = '';
	document.head.innerHTML = '';
	delete (window as { Bails?: BailsClient }).Bails;
});

describe('the adapter of a page Bails wrote', () => {
	it('fires an event the element routes through Bails, with its fields', () => {
		const { client } = fake();
		document.body.innerHTML = '<div data-bails-on-close="/page?e=d.close"><button id="b"></button></div>';
		const button = document.getElementById('b')!;

		expect(bailsAdapter(() => client).fire(button, 'close', { reason: 'escape' })).toBe(true);
		expect(client.fire).toHaveBeenCalledWith(button, 'close', { reason: 'escape' });
	});

	it('tells when Bails did not take the event', () => {
		const { client } = fake(false);
		document.body.innerHTML = '<button id="b" data-bails-on-close="/page?e=b.close"></button>';

		expect(bailsAdapter(() => client).fire(document.getElementById('b')!, 'close')).toBe(false);
	});

	it('fires nothing the element does not route, nor without the client', () => {
		const { client } = fake();
		document.body.innerHTML = '<button id="b" data-bails-on-close="/page?e=b.close"></button>';
		const button = document.getElementById('b')!;

		expect(bailsAdapter(() => client).fire(button, 'select')).toBe(false);
		expect(bailsAdapter(() => client).fire(button, 'Close')).toBe(false);
		expect(client.fire).not.toHaveBeenCalled();
		expect(bailsAdapter(() => undefined).fire(button, 'close')).toBe(false);
	});

	it('finds the page\'s client, window.Bails, when it fires', () => {
		const { client } = fake();
		document.body.innerHTML = '<button id="b" data-bails-on-close="/page?e=b.close"></button>';
		const adapter = bailsAdapter();
		const button = document.getElementById('b')!;

		expect(adapter.fire(button, 'close')).toBe(false);
		(window as { Bails?: BailsClient }).Bails = client;
		expect(adapter.fire(button, 'close')).toBe(true);
	});

	it('tells of the elements an update puts into the page, until told to stop', () => {
		const { client, listeners, unsubscribe } = fake();
		const listener = vi.fn();

		const stop = bailsAdapter(() => client).onNodeAdded(listener);
		const added = document.createElement('div');
		listeners.forEach((each) => each(added));
		stop();

		expect(listener).toHaveBeenCalledWith(added);
		expect(unsubscribe).toHaveBeenCalledOnce();
		expect(() => bailsAdapter(() => undefined).onNodeAdded(listener)()).not.toThrow();
	});

	it('tells whether the element itself sends the event, with the client in the page', () => {
		const { client } = fake();
		document.body.innerHTML = '<a id="a" href="/x" data-bails-on-select="/page?e=t.select"><b id="b"></b></a>';
		const link = document.getElementById('a')!;

		expect(bailsAdapter(() => client).takes(link, 'select')).toBe(true);
		expect(bailsAdapter(() => client).takes(document.getElementById('b')!, 'select')).toBe(false);
		expect(bailsAdapter(() => client).takes(link, 'close')).toBe(false);
		expect(bailsAdapter(() => client).takes(link, 'Select')).toBe(false);
		expect(bailsAdapter(() => undefined).takes(link, 'select')).toBe(false);
	});

	it('tells of the elements an update takes out of the page, until told to stop', () => {
		const { client, removing, unsubscribe } = fake();
		const listener = vi.fn();

		const stop = bailsAdapter(() => client).onNodeRemoving(listener);
		const gone = document.createElement('div');
		removing.forEach((each) => each(gone));
		stop();

		expect(listener).toHaveBeenCalledWith(gone);
		expect(unsubscribe).toHaveBeenCalledOnce();
		expect(() => bailsAdapter(() => undefined).onNodeRemoving(listener)()).not.toThrow();
		expect(() => bailsAdapter(() => ({ fire: client.fire, onNodeAdded: client.onNodeAdded })).onNodeRemoving(listener)())
			.not.toThrow();
	});

	it('tells of each moment of a call, with the same call, its element, its event and its fields', () => {
		const { client, publish } = fake();
		const heard: Array<[Call, CallPhase]> = [];
		const select = document.createElement('select');
		const kept = { e: 'change', element: select, ep: [{ name: 'tab', value: '2' }, { name: 'k', value: 'a' },
			{ name: 'k', value: 'b' }] };

		const stop = bailsAdapter(() => client).onCall((call, phase) => heard.push([call, phase]));
		publish('/ajax/call/init', kept);
		kept.ep.push({ name: 'late', value: 'x' });
		publish('/ajax/call/success', kept);
		publish('/ajax/call/done', kept);

		expect(heard.map(([, phase]) => phase)).toEqual(['start', 'success', 'done']);
		const [[call]] = heard;
		expect(call).toEqual({ element: select, event: 'change', fields: { tab: '2', k: ['a', 'b'] } });
		expect(heard.every(([each]) => each === call)).toBe(true);
		stop();
		publish('/ajax/call/done', kept);
		expect(heard).toHaveLength(3);
	});

	it('gives two listeners the same call, and none for what has no element or no event', () => {
		const { client, publish } = fake(true, undefined);
		const first = vi.fn();
		const second = vi.fn();
		const adapter = bailsAdapter(() => client);
		adapter.onCall(first);
		adapter.onCall(second);

		publish('/ajax/call/done', { e: 'click', element: document.body });
		publish('/ajax/call/done', { e: 'click' });
		publish('/ajax/call/done', { element: document.body });
		publish('/ajax/call/done', null);

		expect(first).toHaveBeenCalledOnce();
		expect(first.mock.calls[0][0]).toBe(second.mock.calls[0][0]);
		expect(first.mock.calls[0][0].fields).toEqual({});
	});

	it('listens to the calls by the names the client gives their topics, and to none without its events', () => {
		const { client, subscribers } = fake(true, { AJAX_CALL_INIT: '/own/init', AJAX_CALL_SUCCESS: '/own/success',
			AJAX_CALL_DONE: '/own/done' });

		bailsAdapter(() => client).onCall(vi.fn());

		expect([...subscribers.keys()]).toEqual(['/own/init', '/own/success', '/own/done']);
		expect(() => bailsAdapter(() => undefined).onCall(vi.fn())()).not.toThrow();
		expect(() => bailsAdapter(() => ({ ...client, Event: {} })).onCall(vi.fn())()).not.toThrow();
	});

	it('registers a function an answer calls with its argument, until told to stop', () => {
		const { client, call } = fake();
		const fn = vi.fn();
		const adapter = bailsAdapter(() => client);

		const stop = adapter.register('antilia.notifications.show', fn);
		call('antilia.notifications.show', { type: 'info', title: 'Saved' }, 'more');
		expect(fn).toHaveBeenCalledWith({ type: 'info', title: 'Saved' });
		expect(() => adapter.register('antilia.notifications.show', vi.fn())).toThrow('registered as ' +
			'"antilia.notifications.show" already');

		stop();
		stop();
		call('antilia.notifications.show', {});
		expect(fn).toHaveBeenCalledOnce();

		const again = vi.fn();
		adapter.register('antilia.notifications.show', again);
		call('antilia.notifications.show', 'top');
		expect(again).toHaveBeenCalledWith('top');
		expect(fn).toHaveBeenCalledOnce();
	});

	it('refuses a name an answer could not call, and registers nothing without the client', () => {
		const { client } = fake();
		const fn = vi.fn();

		expect(() => bailsAdapter(() => client).register('Show', fn)).toThrow(TypeError);
		expect(client.register).not.toHaveBeenCalled();
		expect(() => bailsAdapter(() => undefined).register('antilia.x', fn)()).not.toThrow();
		expect(() => bailsAdapter(() => undefined).register('antilia.x', fn)()).not.toThrow();
		expect(() => bailsAdapter(() => undefined).register('Show', fn)).toThrow(TypeError);
	});

	it('makes the URL of a module\'s own request with its fields and the page\'s state, of its origin only', () => {
		const adapter = bailsAdapter(() => undefined);

		expect(adapter.resourceUrl('/page?r=c.choices', { term: 'Ana María' }))
			.toBe('/page?r=c.choices&term=Ana%20Mar%C3%ADa');
		document.head.innerHTML = `<meta name="${BAILS_STATE}" content="7f3a.3">`;
		expect(adapter.resourceUrl('/page?r=c.choices', { term: 'a&b' })).toBe('/page?r=c.choices&term=a%26b&s=7f3a.3');
		expect(adapter.resourceUrl('/choices')).toBe('/choices?s=7f3a.3');
		for (const url of ['https://other.example/choices', '//other.example/choices', 'javascript:alert(1)', '']) {
			expect(adapter.resourceUrl(url, { term: 'a' }), url).toBeNull();
		}
	});

	it('reads the request token from the page\'s meta element', () => {
		const adapter = bailsAdapter(() => undefined);

		expect(adapter.token()).toBeNull();
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="">`;
		expect(adapter.token()).toBeNull();
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="tok-1">`;
		expect(adapter.token()).toBe('tok-1');
		expect(adapter.name).toBe('bails');
	});

	it('gives a module\'s own requests the request token in its header, and no header without a token', () => {
		const adapter = bailsAdapter(() => undefined);

		expect(adapter.headers()).toEqual({});
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="">`;
		expect(adapter.headers()).toEqual({});
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="tok-2">`;
		expect(adapter.headers()).toEqual({ [BAILS_TOKEN_HEADER]: 'tok-2' });
		expect(BAILS_TOKEN_HEADER).toBe('Bails-Token');
		expect(Object.isFrozen(adapter.headers())).toBe(true);
	});
});
