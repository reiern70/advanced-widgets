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

/** A copy element as ClipboardCopyBehavior writes it. */
const MARKUP = '<span id="phone" data-antilia-copy="555" data-antilia-copy-on="dblclick" ' +
	'data-antilia-copied="Copied" data-antilia-host-class="antilia-clipboard-host">555<template>' +
	'<span class="antilia-clipboard-copied" aria-hidden="true"></span><span class="antilia-clipboard-status" role="status"></span></template></span>';

/** Lets the copies end. */
async function settled(): Promise<void> {
	for (let i = 0; i < 10; i++) {
		await Promise.resolve();
	}
}

const writeText = vi.fn(async (_text: string) => undefined);
const events = wicketEvent();
type Clipboard = { copy(text: unknown): Promise<void> };

beforeAll(() => {
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
	window.Wicket = { Event: events };
	document.body.innerHTML = MARKUP;
});

afterAll(() => {
	Reflect.deleteProperty(navigator, 'clipboard');
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-clipboard.js', () => {
	it('starts the copy buttons of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/clipboard.js');
		const phone = document.getElementById('phone')!;

		phone.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await settled();
		expect(writeText).not.toHaveBeenCalled();
		expect(document.getElementById('antilia-clipboard-status')).toBeNull();

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(document.getElementById('antilia-clipboard-status')).not.toBeNull();
		expect(events.topics.get('/dom/node/added')).toHaveLength(1);
		phone.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await settled();
		expect(writeText).toHaveBeenCalledWith('555');
		expect(phone.querySelector(':scope > .antilia-clipboard-copied')).not.toBeNull();
		expect(document.getElementById('antilia-clipboard-status')!.textContent).toBe('Copied');
	});

	it('copies the text a call sends, and through Wicket.Clipboard.copy, which is that call', async () => {
		events.publish('/antilia/call/antilia.clipboard.copy', { text: 'from the server' });
		await settled();
		expect(writeText).toHaveBeenLastCalledWith('from the server');

		await (window.Wicket!.Clipboard as Clipboard).copy('from a script');
		await settled();
		expect(writeText).toHaveBeenLastCalledWith('from a script');
	});

	it('starts once, however often the script runs', async () => {
		const clipboard = window.Wicket!.Clipboard;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/clipboard.js');
		expect(window.Wicket!.Clipboard).toBe(clipboard);
		expect(events.topics.get('/dom/node/added')).toHaveLength(1);
		expect(events.topics.get('/antilia/call/antilia.clipboard.copy')).toHaveLength(1);
	});
});
