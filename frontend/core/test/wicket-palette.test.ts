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

/** Wicket.Event as Wicket's Ajax has it. */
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

/** A palette as PaletteBehavior writes it, Red available and Green chosen. */
function markup(id: string): string {
	const side = (name: string, value: string, text: string): string =>
		`<div class="antilia-palette-side antilia-palette-${name}"><div class="antilia-palette-title" id="${id}-${name}-title">` +
		`${name}</div><div class="antilia-scrollbar"><ul class="antilia-palette-list" id="${id}-${name}" tabindex="0" ` +
		`role="listbox" aria-multiselectable="true" aria-labelledby="${id}-${name}-title"><li class="antilia-palette-item" ` +
		`id="${id}-${name}-0" role="option" data-value="${value}" aria-selected="false">` +
		`<span class="antilia-palette-text">${text}</span></li></ul><div class="antilia-palette-empty" hidden="">Nothing here` +
		'</div></div></div>';
	return `<div class="antilia-palette" id="${id}-palette" data-antilia-palette="" data-match="anywhere" ` +
		`data-page-size="30" data-active-class="antilia-palette-active"><select id="${id}" name="${id}" multiple="" ` +
		'class="antilia-palette-native"><option value="red">Red</option><option value="green" selected="">Green</option>' +
		`</select>${side('available', 'red', 'Red')}<div class="antilia-palette-buttons" role="group">` +
		'<button type="button" class="antilia-palette-button antilia-palette-add" title="Add" aria-label="Add" disabled="">' +
		'<span class="antilia-palette-arrow" aria-hidden="true">›</span></button></div>' +
		`${side('selected', 'green', 'Green')}<template><li class="antilia-palette-item" role="option" aria-selected="false">` +
		'<span class="antilia-palette-text"></span></li><span class="antilia-palette-match"></span>' +
		'<div class="antilia-palette-marker" aria-hidden="true"></div><div class="antilia-palette-ghost" aria-hidden="true">' +
		'</div></template></div>';
}

const events = wicketEvent();
const attach = vi.fn();

beforeAll(() => {
	window.Wicket = { Event: events, Scrollbar: { attach } };
	document.body.innerHTML = markup('colors');
});

afterAll(() => {
	Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-palette.js', () => {
	it('starts the palettes of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/palette.js');
		const select = document.getElementById('colors') as HTMLSelectElement;
		expect(select.hasAttribute('tabindex')).toBe(false);
		expect(attach).not.toHaveBeenCalled();

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(select.getAttribute('tabindex')).toBe('-1');
		expect(attach).toHaveBeenCalledWith(document.getElementById('colors-available'), { axis: 'y' });
		expect(attach).toHaveBeenCalledWith(document.getElementById('colors-selected'), { axis: 'y' });

		const changes: string[][] = [];
		select.addEventListener('change', () => changes.push(Array.from(select.selectedOptions, (option) => option.value)));
		document.getElementById('colors-available-0')!.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(changes).toEqual([['red', 'green']]);
	});

	it('gives the lists of a palette an Ajax update brings their scroll bars', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = markup('sizes');
		const host = wrapper.firstElementChild!;
		document.body.append(host);

		events.publish('/dom/node/added', host);
		expect(attach).toHaveBeenCalledWith(document.getElementById('sizes-available'), { axis: 'y' });
		events.publish('/dom/node/added', document.getElementById('sizes-selected'));
		expect(attach).toHaveBeenLastCalledWith(document.getElementById('sizes-selected'), { axis: 'y' });
	});

	it('keeps Wicket.Palette: the matchers a palette names, and attach, deprecated, which does nothing', () => {
		const palette = window.Wicket!.Palette as { matchers: Record<string, unknown>; attach(): unknown };
		expect(Object.keys(palette.matchers)).toEqual(['start', 'anywhere', 'end', 'words']);
		expect(palette.attach()).toBeNull();
	});
});
