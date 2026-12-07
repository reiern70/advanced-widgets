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

/// <reference types="vite/client" />

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import written from '@antilia/rendered/contract/uploader/written.html?raw';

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

/** An upload field as ResumableUploadField writes it: the contract's fixture, with its id and its events' URLs. */
function markup(id: string): string {
	return written.replace('<div id="photos" ',
		`<div id="${id}-upload" data-antilia-on-uploaded="./page?1-1.0-${id}&amp;event=uploaded" `)
		.replaceAll('photos', id);
}

/** Whether the module took the field over: its input is left to the picker. */
function taken(id: string): boolean {
	return document.querySelector(`#${id}-upload input[type="file"]`)!.getAttribute('tabindex') === '-1';
}

const events = wicketEvent();
const calls: unknown[] = [];

beforeAll(() => {
	window.Wicket = { Event: events, Ajax: { Call: class {
		ajax(attributes: unknown): void {
			calls.push(attributes);
		}
	} } };
	document.body.innerHTML = markup('files');
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('antilia-upload.js', () => {
	it('starts the upload fields of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/upload.js');
		expect(taken('files')).toBe(false);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(taken('files')).toBe(true);
		for (const name of ['start', 'pause', 'resume', 'cancel']) {
			expect(events.topics.get(`/antilia/call/antilia.upload.${name}`), name).toHaveLength(1);
		}
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);
	});

	it('takes the field an Ajax update brings', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = markup('more');
		const host = wrapper.firstElementChild!;
		document.body.append(host);

		events.publish('/dom/node/added', host);
		expect(taken('more')).toBe(true);
	});

	it('keeps Wicket.Upload.resumable, deprecated, which draws nothing', () => {
		const upload = window.Wicket!.Upload as { resumable(...args: unknown[]): unknown };
		expect(upload.resumable('files', {}, {})).toBeNull();
		expect(document.querySelectorAll('[data-antilia-resumable-upload]')).toHaveLength(0);
		expect(calls).toEqual([]);
	});

	it('starts once, however often the script runs', async () => {
		const upload = window.Wicket!.Upload;
		const subscribed = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/upload.js');
		expect(window.Wicket!.Upload).toBe(upload);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribed);
		expect(events.topics.get('/antilia/call/antilia.upload.start')).toHaveLength(1);
	});
});
