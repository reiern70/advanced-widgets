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

const TABS = '<div class="antilia-tabs antilia-tabs-horizontal antilia-tabs-tabs" data-antilia-tabs="" id="tabs" ' +
	'data-antilia-on-select="./page?1-1.0-tabs-element&amp;event=select">' +
	'<div class="antilia-tabs-list" role="tablist" aria-orientation="horizontal">' +
	'<div class="antilia-tab" role="presentation" data-tab="one" data-selected=""><a class="antilia-tab-button" ' +
	'role="tab" id="tab-one" href="./page?1-1.-tabs&amp;tab=one" aria-selected="true" aria-controls="panel-one" ' +
	'tabindex="0"><span class="antilia-tab-title">One</span></a></div>' +
	'<div class="antilia-tab" role="presentation" data-tab="two"><a class="antilia-tab-button" role="tab" id="tab-two" ' +
	'href="./page?1-1.-tabs&amp;tab=two" aria-selected="false" aria-controls="panel-two" tabindex="-1">' +
	'<span class="antilia-tab-title">Two</span></a></div></div><div class="antilia-tabs-panels">' +
	'<div class="antilia-tabs-panel" data-tab="one" role="tabpanel" aria-labelledby="tab-one" id="panel-one">1</div>' +
	'<div class="antilia-tabs-panel" data-tab="two" role="tabpanel" aria-labelledby="tab-two" hidden="" ' +
	'id="panel-two">2</div></div></div>';

const events = wicketEvent();
type WicketTabs = { attach(...args: unknown[]): unknown; of(...args: unknown[]): unknown };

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
	document.body.innerHTML = TABS;
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-tabs.js', () => {
	it('starts the tabs of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/tabs.js');
		const two = document.getElementById('tab-two')!;
		two.addEventListener('click', (event) => event.preventDefault(), { once: true });
		two.click();
		expect(calls).toHaveLength(0);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		two.click();
		expect(two.getAttribute('aria-selected')).toBe('true');
		expect(document.getElementById('panel-two')!.hidden).toBe(false);
		expect(calls).toHaveLength(1);
		expect(calls[0].u).toContain('event=select');
		expect(calls[0].ep).toEqual(expect.arrayContaining([{ name: 'tab', value: 'two' }, { name: 'from', value: 'one' }]));
	});

	it('keeps Wicket.Tabs, deprecated: attach and of do nothing', () => {
		const tabs = window.Wicket!.Tabs as WicketTabs;
		expect(tabs.attach('tabs', { orientation: 'vertical' }, null, null)).toBeNull();
		expect(tabs.of('tabs')).toBeNull();
		expect(document.querySelector('[data-antilia-tabs]')!.className)
			.toBe('antilia-tabs antilia-tabs-horizontal antilia-tabs-tabs');
	});

	it('starts once, however often the script runs', async () => {
		const tabs = window.Wicket!.Tabs;
		const subscribers = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/tabs.js');
		expect(window.Wicket!.Tabs).toBe(tabs);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribers);
	});
});
