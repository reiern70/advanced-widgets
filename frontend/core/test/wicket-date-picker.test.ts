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

/** The contract's fixtures of the date picker. */
const FIXTURES = import.meta.glob<string>('../../rendered/contract/date-picker/*.html',
	{ query: '?raw', import: 'default', eager: true });

/** A date picker as DatePickerBehavior writes it: the contract's fixture of a date chosen, under its own ids. */
function markup(id: string): string {
	return FIXTURES['../../rendered/contract/date-picker/chosen.html'].replaceAll('arrival', id);
}

const events = wicketEvent();
type DatePickerGlobal = {
	attach(...args: unknown[]): unknown;
	of(...args: unknown[]): unknown;
};

beforeAll(() => {
	window.Wicket = { Event: events };
	document.body.innerHTML = markup('arrival');
	const prototype = HTMLElement.prototype as HTMLElement & Record<string, unknown>;
	prototype.showPopover = function (this: HTMLElement): void {
		this.setAttribute('data-shown', '');
	};
	prototype.hidePopover = function (this: HTMLElement): void {
		this.removeAttribute('data-shown');
	};
	const matches = Element.prototype.matches;
	vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string): boolean {
		return selector === ':popover-open' ? this.hasAttribute('data-shown') : matches.call(this, selector);
	});
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	vi.restoreAllMocks();
	for (const shim of ['showPopover', 'hidePopover']) {
		Reflect.deleteProperty(HTMLElement.prototype, shim);
	}
	document.body.innerHTML = '';
});

describe('antilia-date-picker.js', () => {
	it('starts the date pickers of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/date-picker.js');
		const input = document.getElementById('arrival-control') as HTMLInputElement;
		expect(input.hasAttribute('tabindex')).toBe(false);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(input.getAttribute('tabindex')).toBe('-1');
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);

		const changes: string[] = [];
		input.addEventListener('change', () => changes.push(input.value));
		const toggle = document.querySelector<HTMLButtonElement>('#arrival .antilia-datepicker-toggle')!;
		toggle.click();
		expect(toggle.getAttribute('aria-expanded')).toBe('true');
		document.querySelector<HTMLButtonElement>('#arrival button[data-value="2027-01-12"]')!.click();
		expect(changes).toEqual(['2027-01-12']);
		expect(document.querySelector<HTMLInputElement>('#arrival-control-text')!.value).toBe('01/12/2027');
	});

	it('starts a date picker an Ajax update brings', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = markup('departure');
		const host = wrapper.firstElementChild!;
		document.body.append(host);

		events.publish('/dom/node/added', host);
		expect(document.getElementById('departure-control')!.getAttribute('tabindex')).toBe('-1');
	});

	it('keeps Wicket.DatePicker, deprecated: attach and of do nothing', () => {
		const picker = window.Wicket!.DatePicker as DatePickerGlobal;
		expect(picker.attach('arrival-control', {})).toBeNull();
		expect(picker.of('arrival-control')).toBeNull();
		expect(typeof window.Wicket!.Layer).toBe('object');
	});

	it('starts once, however often the script runs', async () => {
		const picker = window.Wicket!.DatePicker;
		const subscribed = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/date-picker.js');
		expect(window.Wicket!.DatePicker).toBe(picker);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribed);
	});
});
