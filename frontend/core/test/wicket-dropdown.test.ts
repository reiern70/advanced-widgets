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

/** A drop-down as DropdownBehavior writes it. */
function markup(id: string, chosen: number): string {
	const options = ['Apple', 'Banana', 'Cherry'];
	return `<div class="antilia-dropdown" id="${id}-dropdown" data-antilia-dropdown="" ` +
		'data-active-class="antilia-dropdown-active">' +
		`<select id="${id}" name="${id}" class="antilia-dropdown-native">` +
		options.map((text, index) => `<option value="${text}"${index === chosen ? ' selected' : ''}>${text}</option>`)
			.join('') +
		`</select><button type="button" class="antilia-dropdown-toggle" id="${id}-toggle" aria-haspopup="listbox" ` +
		`aria-expanded="false" aria-controls="${id}-list" title="${options[chosen]}">` +
		`<span class="antilia-dropdown-value">${options[chosen]}</span><span class="antilia-dropdown-arrow"></span>` +
		'</button><div class="antilia-dropdown-menu" hidden="" popover="manual"><div class="antilia-scrollbar">' +
		`<ul class="antilia-dropdown-list" id="${id}-list" tabindex="-1" role="listbox">` +
		options.map((text, index) => `<li class="antilia-dropdown-option" id="${id}-option-${index}" role="option" ` +
			`data-index="${index}" aria-selected="${index === chosen}"><span class="antilia-dropdown-text">${text}</span></li>`)
			.join('') +
		'</ul></div><div class="antilia-dropdown-empty" hidden="">No matches</div></div><template>' +
		'<span class="antilia-dropdown-value"></span><span class="antilia-dropdown-value antilia-dropdown-placeholder">' +
		'Choose…</span></template></div>';
}

/** Lets the observers of the updates run. */
async function observed(): Promise<void> {
	for (let i = 0; i < 5; i++) {
		await Promise.resolve();
	}
}

const events = wicketEvent();
const attach = vi.fn();
type Dropdown = {
	attach(...args: unknown[]): unknown;
	of(select: unknown): { update(): void } | null;
};
const value = (id: string): string | null | undefined =>
	document.querySelector(`#${id}-toggle > .antilia-dropdown-value`)?.textContent;

beforeAll(() => {
	window.Wicket = { Event: events, Scrollbar: { attach } };
	document.body.innerHTML = markup('fruit', 1);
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

describe('antilia-dropdown.js', () => {
	it('starts the drop-downs of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/dropdown.js');
		const select = document.getElementById('fruit') as HTMLSelectElement;
		expect(select.hasAttribute('tabindex')).toBe(false);
		expect(attach).not.toHaveBeenCalled();

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(select.getAttribute('tabindex')).toBe('-1');
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);
		expect(attach).toHaveBeenCalledWith(document.getElementById('fruit-list'), { axis: 'y' });

		const changes: string[] = [];
		select.addEventListener('change', () => changes.push(select.value));
		document.getElementById('fruit-toggle')!.click();
		expect(document.getElementById('fruit-toggle')!.getAttribute('aria-expanded')).toBe('true');
		document.getElementById('fruit-option-2')!.click();
		expect(changes).toEqual(['Cherry']);
		expect(value('fruit')).toBe('Cherry');
	});

	it('gives the list of a drop-down an Ajax update brings its scroll bars', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = markup('size', 0);
		const host = wrapper.firstElementChild!;
		document.body.append(host);

		events.publish('/dom/node/added', host);
		expect(attach).toHaveBeenLastCalledWith(document.getElementById('size-list'), { axis: 'y' });
	});

	it('keeps Wicket.Dropdown, deprecated: attach does nothing, of(select).update() shows a script\'s choice',
		async () => {
			const dropdown = window.Wicket!.Dropdown as Dropdown;
			expect(dropdown.attach('fruit', {})).toBeNull();
			expect(dropdown.of('nothing')).toBeNull();
			expect(dropdown.of(document.createElement('select'))).toBeNull();

			const select = document.getElementById('fruit') as HTMLSelectElement;
			select.value = 'Apple';
			dropdown.of(select)!.update();
			await observed();
			expect(value('fruit')).toBe('Apple');
			expect(select.options[0].hasAttribute('selected')).toBe(true);
			expect(select.options[2].hasAttribute('selected')).toBe(false);
			expect(dropdown.of('fruit')).not.toBeNull();
		});

	it('starts once, however often the script runs', async () => {
		const dropdown = window.Wicket!.Dropdown;
		const subscribed = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/dropdown.js');
		expect(window.Wicket!.Dropdown).toBe(dropdown);
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribed);
	});
});
