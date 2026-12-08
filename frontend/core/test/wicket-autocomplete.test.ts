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

function markup(id: string, chosen: string[]): string {
	return `<div class="antilia-autocomplete antilia-autocomplete-multiple" id="${id}-autocomplete" ` +
		'data-antilia-autocomplete="" data-active-class="antilia-autocomplete-active" ' +
		`data-url="/fruits?${id}" data-min-length="1" data-max="10" data-placeholder="Type to search…" ` +
		'data-searching="Searching…" data-no-match="No matches" data-remove="Remove {0}" data-multiple="">' +
		`<input id="${id}" name="${id}" type="text" class="antilia-autocomplete-native" ` +
		`value="${chosen.length ? JSON.stringify(chosen).replace(/"/g, '&quot;') : ''}">` +
		'<div class="antilia-autocomplete-field"><span class="antilia-autocomplete-chips">' +
		chosen.map((fruit) => `<span class="antilia-chip" data-id="${fruit}"><span class="antilia-chip-text">` +
			`${fruit}</span><span class="antilia-chip-remove" role="button" tabindex="-1" ` +
			`aria-label="Remove ${fruit}" title="Remove ${fruit}"></span></span>`).join('') +
		`</span><input class="antilia-autocomplete-text" id="${id}-text" type="text" autocomplete="off" ` +
		`spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-list" ` +
		'maxlength="200" placeholder=""></div><div class="antilia-autocomplete-menu" hidden="" popover="manual">' +
		`<div class="antilia-scrollbar"><ul class="antilia-autocomplete-list" id="${id}-list" role="listbox"></ul>` +
		'</div><div class="antilia-autocomplete-status" role="status" hidden=""></div></div><template>' +
		'<li class="antilia-autocomplete-option" role="option"></li><mark class="antilia-autocomplete-match"></mark>' +
		'<span class="antilia-chip" data-id=""><span class="antilia-chip-text"></span>' +
		'<span class="antilia-chip-remove" role="button" tabindex="-1"></span></span></template></div>';
}

const events = wicketEvent();
const attach = vi.fn();
type Autocomplete = {
	attach(...args: unknown[]): unknown;
	of(...args: unknown[]): unknown;
	submitOnChoose(...args: unknown[]): void;
};
const chips = (id: string): (string | null)[] =>
	Array.from(document.querySelectorAll(`#${id}-autocomplete .antilia-autocomplete-chips [data-id]`))
		.map((chip) => chip.getAttribute('data-id'));

beforeAll(() => {
	window.Wicket = { Event: events, Scrollbar: { attach } };
	document.body.innerHTML = markup('fruits', ['apple', 'kiwi']);
	const prototype = HTMLElement.prototype as HTMLElement & Record<string, unknown>;
	prototype.showPopover = function (this: HTMLElement): void {
		this.setAttribute('data-shown', '');
	};
	prototype.hidePopover = function (this: HTMLElement): void {
		this.removeAttribute('data-shown');
	};
	prototype.scrollIntoView = (): void => undefined;
	const matches = Element.prototype.matches;
	vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string): boolean {
		return selector === ':popover-open' ? this.hasAttribute('data-shown') : matches.call(this, selector);
	});
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	vi.restoreAllMocks();
	for (const shim of ['showPopover', 'hidePopover', 'scrollIntoView']) {
		Reflect.deleteProperty(HTMLElement.prototype, shim);
	}
	document.body.innerHTML = '';
});

describe('antilia-autocomplete.js', () => {
	it('starts the autocompletes of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/autocomplete.js');
		const input = document.getElementById('fruits') as HTMLInputElement;
		const changes: string[] = [];
		input.addEventListener('change', () => changes.push(input.value));
		document.querySelector<HTMLElement>('[data-id="apple"] .antilia-chip-remove')!.click();
		expect(changes).toEqual([]);
		expect(attach).not.toHaveBeenCalled();

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);
		expect(attach).toHaveBeenCalledWith(document.getElementById('fruits-list'), { axis: 'y' });

		document.querySelector<HTMLElement>('[data-id="apple"] .antilia-chip-remove')!.click();
		expect(chips('fruits')).toEqual(['kiwi']);
		expect(changes).toHaveLength(1);
		expect(JSON.parse(input.value)).toEqual([{ id: 'kiwi', label: 'kiwi' }]);
	});

	it('gives the list of an autocomplete an Ajax update brings its scroll bars', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = markup('pears', []);
		const host = wrapper.firstElementChild!;
		document.body.append(host);

		events.publish('/dom/node/added', host);
		expect(attach).toHaveBeenLastCalledWith(document.getElementById('pears-list'), { axis: 'y' });
	});

	it('keeps Wicket.Autocomplete, deprecated, doing nothing', () => {
		const autocomplete = window.Wicket!.Autocomplete as Autocomplete;
		expect(autocomplete.attach('fruits', {})).toBeNull();
		expect(autocomplete.of('fruits')).toBeNull();
		expect(() => autocomplete.submitOnChoose('fruits')).not.toThrow();
		expect(chips('fruits')).toEqual(['kiwi']);
	});

	it('starts once, however often the script runs', async () => {
		const autocomplete = window.Wicket!.Autocomplete;
		const subscribed = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/autocomplete.js');
		expect(window.Wicket!.Autocomplete).toBe(autocomplete);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribed);
	});
});
