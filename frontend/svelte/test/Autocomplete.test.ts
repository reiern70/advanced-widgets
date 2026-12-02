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

import { cleanup, render } from '@testing-library/svelte';
import { flushSync } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AutocompleteSuggestion } from '@antilia/core';

import { Autocomplete } from '../src/index.js';
import BoundAutocomplete from './BoundAutocomplete.svelte';

const FRUITS: AutocompleteSuggestion[] = ['Apple', 'Apricot', 'Banana'].map((label) => ({
	id: label.toLowerCase(), label, data: { name: label }
}));

function search(term: string): Promise<AutocompleteSuggestion[]> {
	return Promise.resolve(FRUITS.filter((fruit) => fruit.label.toLowerCase()
		.startsWith(term.toLowerCase())));
}

async function type(container: HTMLElement, text: string): Promise<void> {
	const field = container.querySelector<HTMLInputElement>('.antilia-autocomplete-text')!;
	field.value = text;
	field.dispatchEvent(new Event('input'));
	await vi.advanceTimersByTimeAsync(250);
}

function click(element: HTMLElement): void {
	element.click();
	flushSync();
}

function options(container: HTMLElement): HTMLElement[] {
	return Array.from(container.querySelectorAll('.antilia-autocomplete-option'));
}

function chips(container: HTMLElement): string[] {
	return Array.from(container.querySelectorAll('.antilia-chip-text'),
		(chip) => chip.textContent ?? '');
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe('Autocomplete', () => {
	it('marks the letters typed with highlightMatch', async () => {
		const { container } = render(Autocomplete, { search, highlightMatch: true, name: 'fruit' });

		await type(container, 'ban');

		expect(options(container).map((option) => option.innerHTML))
			.toEqual(['<mark class="antilia-autocomplete-match">Ban</mark>ana']);
	});

	it('binds the chosen values both ways', async () => {
		const { container } = render(BoundAutocomplete, { search, multiple: true });

		await type(container, 'ap');
		expect(options(container).map((option) => option.innerHTML))
			.toEqual(['<b>Apple</b>', '<b>Apricot</b>']);
		click(options(container)[1]);
		await type(container, 'b');
		click(options(container)[0]);

		expect(container.querySelector('p')?.textContent).toBe('apricot,banana');
		expect(chips(container)).toEqual(['Apricot', 'Banana']);

		click(container.querySelector<HTMLElement>('.reset')!);
		expect(chips(container)).toEqual(['X']);
		expect(container.querySelector<HTMLInputElement>('input[name="fruits"]')?.value)
			.toBe('["x"]');
	});

	it('calls onchange when a value is removed with the x of its chip', () => {
		const onchange = vi.fn();
		const { container } = render(Autocomplete, { search, multiple: true, onchange,
			value: [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }] });

		click(container.querySelector<HTMLElement>('.antilia-chip-remove')!);

		expect(onchange).toHaveBeenCalledWith([{ id: 2, label: 'Two' }]);
	});

	it('hands each pick to onpick and keeps no chip, as a find bar', async () => {
		const onpick = vi.fn();
		const onchange = vi.fn();
		const { container } = render(Autocomplete, { search, pick: true, onpick, onchange });

		await type(container, 'ap');
		click(options(container)[1]);

		expect(onpick).toHaveBeenCalledWith({ id: 'apricot', label: 'Apricot' });
		expect(onchange).not.toHaveBeenCalled();
		expect(chips(container)).toEqual([]);
		expect(container.querySelector<HTMLInputElement>('.antilia-autocomplete-text')?.value)
			.toBe('');
	});

	it('is a search box with freeText, its text given and reported', async () => {
		const ontextchange = vi.fn();
		const onchoose = vi.fn();
		const { container, rerender } = render(Autocomplete, { search, freeText: true,
			text: 'pear', name: 'q', ontextchange, onchoose });
		const field = container.querySelector<HTMLInputElement>('.antilia-autocomplete-text')!;
		const hidden = container.querySelector<HTMLInputElement>('input[name="q"]')!;
		expect([field.value, hidden.value]).toEqual(['pear', 'pear']);

		await type(container, 'ap');
		flushSync();
		expect(ontextchange).toHaveBeenLastCalledWith('ap');
		expect(options(container)).toHaveLength(2);

		click(options(container)[1]);
		expect([field.value, hidden.value]).toEqual(['Apricot', 'Apricot']);
		expect(ontextchange).toHaveBeenLastCalledWith('Apricot');
		expect(onchoose).toHaveBeenCalledWith(FRUITS[1]);
		expect(chips(container)).toEqual([]);

		await rerender({ text: 'lime' });
		expect([field.value, hidden.value]).toEqual(['lime', 'lime']);
	});

	it('gives the text field the maxLength', async () => {
		const { container, rerender } = render(Autocomplete, { search, freeText: true,
			maxLength: 10 });
		const field = container.querySelector<HTMLInputElement>('.antilia-autocomplete-text')!;
		expect(field.maxLength).toBe(10);

		await rerender({ maxLength: 4 });
		expect(field.maxLength).toBe(4);
	});

	it('leaves nothing behind when unmounted', () => {
		const { container, unmount } = render(Autocomplete, { search });
		unmount();

		expect(container.querySelector('.antilia-autocomplete')).toBeNull();
	});
});
