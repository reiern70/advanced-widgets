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

const calls: Array<Record<string, unknown>> = [];

const MODAL = '<button id="opener">Open</button><div class="dialog-theme-default" data-antilia-dialog="1" ' +
	'data-close-on-escape="" data-trap-focus="" id="modal" ' +
	'data-antilia-on-close="./page?1-1.0-modal&amp;event=close">' +
	'<div class="modal-dialog-overlay" popover="manual"><div class="modal-dialog modal-dialog-small" role="dialog" ' +
	'aria-modal="true" aria-labelledby="modal-title" tabindex="0"><div class="modal-dialog-content">' +
	'<div class="modal-dialog-header"><h2 id="modal-title" class="modal-dialog-title">Title</h2>' +
	'<button type="button" class="modal-dialog-close" title="Close" aria-label="Close">×</button></div>' +
	'<div class="modal-dialog-body"><input id="field"></div></div></div></div></div>';

const events = wicketEvent();
type WicketModal = Record<'attach' | 'refresh' | 'detach' | 'of' | 'requestClose', (...args: unknown[]) => unknown>;

beforeAll(() => {
	window.Wicket = {
		Event: events,
		Ajax: {
			Call: class {
				ajax(attributes: Record<string, unknown>): void {
					calls.push(attributes);
				}
			}
		}
	};
	document.body.innerHTML = MODAL;
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-modal.js', () => {
	it('starts the dialogs of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/modal.js');
		const field = document.getElementById('field')!;
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		expect(calls).toHaveLength(0);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
		expect(document.querySelector<HTMLElement>('.modal-dialog-overlay')!.hidden).toBe(true);
		expect(calls).toHaveLength(1);
		expect(calls[0].u).toContain('event=close');
	});

	it('keeps Wicket.Modal, deprecated: it does nothing', () => {
		const modal = window.Wicket!.Modal as WicketModal;
		expect(modal.attach('modal', {})).toBeUndefined();
		expect(modal.refresh('modal')).toBeUndefined();
		expect(modal.detach('modal')).toBeUndefined();
		expect(modal.of('modal')).toBeUndefined();
		expect(modal.requestClose('modal')).toBe(false);
	});

	it('starts once, however often the script runs', async () => {
		const modal = window.Wicket!.Modal;
		const subscribers = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/modal.js');
		expect(window.Wicket!.Modal).toBe(modal);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribers);
	});
});
