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

/*
 * The chips: @antilia/core's Autocomplete, in its multiple mode, drawn next to the <input> the server writes inside its
 * wrapper, <div class="antilia-autocomplete">, which is the widget's element. The input stays in the form, hidden,
 * and holds the values as a JSON array; the suggestions are searched here, among those the server gave, and the text
 * typed is one too, unless only the suggestions are taken.
 */

import { Autocomplete, type AutocompleteSuggestion } from '../../autocomplete.js';

import { define, type Started } from '../mount.js';

/** The options of chips, as antilia_widgets::ChipsOptions writes them. */
export interface ChipsOptions {
	/** The values chosen, each the text of its chip. */
	chosen?: string[];
	/** The values to choose from. */
	suggestions?: string[];
	/** Whether a value can be typed in. */
	free?: boolean;
	/** The number of characters typed from which on suggestions are shown. */
	minLength?: number;
	placeholder?: string;
	noMatch?: string;
	remove?: string;
}

/**
 * @param text a text
 * @returns the text without case and accents, as the search compares it
 */
export function fold(text: string): string {
	return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The suggestions for a text typed: those that have each of its words, regardless of case and accents, that are not
 * chosen yet; and first the text itself, when it can be typed in and is neither chosen nor one of them.
 *
 * @param term the text typed
 * @param options the suggestions and whether a value can be typed in
 * @param chosen the values chosen
 * @returns the suggestions
 */
export function suggest(term: string, options: ChipsOptions, chosen: string[]): AutocompleteSuggestion[] {
	const words = fold(term).split(/\s+/).filter((word) => word.length > 0);
	const taken = new Set(chosen.map(fold));
	const found = (options.suggestions ?? []).filter((suggestion) => {
		const folded = fold(suggestion);
		return !taken.has(folded) && words.every((word) => folded.includes(word));
	});
	const typed = term.trim();
	const suggestions = found.map((value) => ({ id: value, label: value }));
	if (options.free && typed && !taken.has(fold(typed)) && !found.some((value) => fold(value) === fold(typed))) {
		suggestions.unshift({ id: typed, label: typed });
	}
	return suggestions;
}

/**
 * Draws the chips of the input inside a wrapper.
 *
 * @param wrapper the wrapper, the widget's element
 * @param options the values, the suggestions and the texts
 * @returns what takes the chips away again, or nothing when the wrapper holds no input
 */
export function startChips(wrapper: HTMLElement, options: ChipsOptions | null): Started | undefined {
	const input = wrapper.querySelector<HTMLInputElement>(':scope > input');
	if (!input) {
		return undefined;
	}
	const given = options ?? {};
	input.hidden = true;
	const autocomplete: Autocomplete = new Autocomplete(input, {
		multiple: true,
		chosen: (given.chosen ?? []).map((value) => ({ id: value, label: value })),
		search: async (term) =>
			suggest(
				term,
				given,
				autocomplete.chosen.map((value) => String(value.id))
			),
		minLength: given.minLength ?? 0,
		highlightMatch: true,
		template: '{{@labelMatch}}',
		placeholder: given.placeholder,
		noMatch: given.noMatch,
		remove: given.remove,
		disabled: input.disabled
	});
	return {
		destroy: () => {
			autocomplete.destroy();
			input.hidden = false;
		}
	};
}

define('chips', startChips);
