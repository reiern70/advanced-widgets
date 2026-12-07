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

import { type BailsClient, bailsAdapter, BAILS_TOKEN } from '../src/adapters/bails.js';

/** A fake of Bails' client, which records what it is given. */
function fake(took = true) {
	const listeners: Array<(element: Element) => void> = [];
	const unsubscribe = vi.fn();
	const client = {
		fire: vi.fn((_element: Element, _event: string, _fields?: Record<string, unknown>) => took),
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			listeners.push(listener);
			return unsubscribe;
		})
	} satisfies BailsClient;
	return { client, listeners, unsubscribe };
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

	it('reads the request token from the page\'s meta element', () => {
		const adapter = bailsAdapter(() => undefined);

		expect(adapter.token()).toBeNull();
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="">`;
		expect(adapter.token()).toBeNull();
		document.head.innerHTML = `<meta name="${BAILS_TOKEN}" content="tok-1">`;
		expect(adapter.token()).toBe('tok-1');
		expect(adapter.name).toBe('bails');
	});
});
