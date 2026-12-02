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

import { useLayoutEffect, useRef } from 'react';

import { Autocomplete as CoreAutocomplete, type AutocompleteAction, type AutocompleteSuggestion,
	type AutocompleteValue, partClasses } from '@antilia/core';

import { useLook } from './Look.js';

export interface AutocompleteProps {
	/** Finds the suggestions for a text: [{id, label, data}]. */
	search?: (term: string) => Promise<AutocompleteSuggestion[]>;
	/** The URL answering ?term= with the suggestions as JSON, in place of search. */
	url?: string;
	/** Whether many values can be chosen. */
	multiple?: boolean;
	/**
	 * Whether it is a find bar: a choice is not kept as a chip but handed to onPick, and the text
	 * field is empty again.
	 */
	pick?: boolean;
	/** Called with the value picked, when pick is set. */
	onPick?(value: AutocompleteValue): void;
	/**
	 * Whether it is a search box: its value is the text typed, which the suggestions only
	 * complete, Up and Down putting their labels into the field; Enter without a suggestion
	 * reached by them sends the form.
	 */
	freeText?: boolean;
	/** The text of a search box; left out, it keeps the text itself. */
	text?: string;
	/** Called with the text of a search box as the user types it, and once a suggestion is chosen. */
	onTextChange?(text: string): void;
	/** Called with the suggestion chosen, after onChange, onPick or onTextChange. */
	onChoose?(suggestion: AutocompleteSuggestion): void;
	/** The chosen values; left out, the autocomplete keeps them itself. */
	value?: AutocompleteValue[];
	/** Called with the chosen values after every choice or removal. */
	onChange?(value: AutocompleteValue[]): void;
	/**
	 * The template of a suggestion's row, rendered from its data; '{{@label}}' by default,
	 * '{{@labelMatch}}' with highlightMatch.
	 */
	template?: string;
	/**
	 * Whether {{@labelMatch}}, the label as markup, marks the parts matching the words typed, in a
	 * <mark class="antilia-autocomplete-match">, regardless of case and accents.
	 */
	highlightMatch?: boolean;
	/** The name of the template engine, the built-in one by default. */
	engine?: string;
	/**
	 * The buttons at the end of every row, their content a template; one with a tooltip shows it
	 * while hovered, and F1 toggles it for the active row.
	 */
	actions?: AutocompleteAction[];
	/** Called when an action without a tooltip is clicked, with the suggestion of its row. */
	onAction?(action: string, suggestion: AutocompleteSuggestion): void;
	/** The number of characters typed from which on suggestions are asked for. */
	minLength?: number;
	/** The most characters the text field takes, its maxlength. */
	maxLength?: number;
	disabled?: boolean;
	placeholder?: string;
	noMatch?: string;
	searching?: string;
	/** The label of the x of a chip, '{0}' standing for its text. */
	remove?: string;
	/**
	 * The name and id of the hidden input holding the ids of the chosen values as JSON, or the
	 * text of a search box.
	 */
	name?: string;
	id?: string;
	/** CSS classes of the div wrapping the autocomplete, next to antilia-autocomplete. */
	className?: string;
}

/**
 * An autocomplete of the core: typing asks search, or url, for suggestions, rendered with the
 * template; the chosen values show as chips with an x removing them. React renders the wrapper and
 * the hidden input, the core the rest.
 */
export function Autocomplete({ search, url, multiple = false, pick = false, onPick, freeText = false,
	text, onTextChange, onChoose, value, onChange, template, highlightMatch, engine, actions,
	onAction, minLength, maxLength, disabled, placeholder, noMatch, searching, remove, name, id,
	className }: AutocompleteProps) {
	const input = useRef<HTMLInputElement>(null);
	const instance = useRef<CoreAutocomplete | null>(null);
	const look = useLook();
	// the latest functions, so that new ones on every render leave an open list alone
	const latest = useRef({ search, onChange, onPick, onAction, onTextChange, onChoose });
	latest.current = { search, onChange, onPick, onAction, onTextChange, onChoose };

	const options = () => ({
		url,
		search: latest.current.search || !url ? (term: string) =>
			(latest.current.search ?? (() => Promise.resolve([])))(term) : undefined,
		template, highlightMatch, engine, actions, minLength, maxLength, disabled, placeholder,
		noMatch, searching, remove,
		onAction: (action: string, suggestion: AutocompleteSuggestion) =>
			latest.current.onAction?.(action, suggestion),
		onChoose: (suggestion: AutocompleteSuggestion) => latest.current.onChoose?.(suggestion)
	});

	// the core reads multiple, pick and freeText once, so it starts over when they change
	useLayoutEffect(() => {
		const element = input.current!;
		// a search box starts with the text its input holds
		element.value = freeText ? text ?? '' : '';
		const autocomplete = new CoreAutocomplete(element, { ...options(), multiple, pick, freeText,
			chosen: value, look });
		instance.current = autocomplete;
		const changed = () => {
			if (autocomplete.freeText) {
				latest.current.onTextChange?.(element.value);
			} else if (!autocomplete.pick) {
				latest.current.onChange?.(autocomplete.chosen.slice());
			} else if (autocomplete.picked) {
				latest.current.onPick?.(autocomplete.picked);
			}
		};
		// what the user types into a search box
		const typed = () => {
			if (autocomplete.freeText) {
				latest.current.onTextChange?.(element.value);
			}
		};
		element.addEventListener('change', changed);
		element.addEventListener('input', typed);
		return () => {
			element.removeEventListener('change', changed);
			element.removeEventListener('input', typed);
			autocomplete.destroy();
			instance.current = null;
		};
	}, [multiple, pick, freeText, look]);

	// compared by content, so that actions made anew on every render leave an open list alone
	const actionsKey = JSON.stringify(actions ?? []);
	useLayoutEffect(() => {
		instance.current?.configure(options());
	}, [url, Boolean(search), template, highlightMatch, engine, actionsKey, minLength, maxLength,
		disabled, placeholder, noMatch, searching, remove]);

	// compared by content, so that values made anew on every render are not drawn again
	const valueKey = value === undefined ? undefined : JSON.stringify(value.map((chosen) =>
		[chosen.id, chosen.label]));
	useLayoutEffect(() => {
		if (value !== undefined) {
			instance.current?.setChosen(value);
		}
	}, [valueKey]);

	// the text passed down, unless it is the one shown already, as the user typed it
	useLayoutEffect(() => {
		const current = instance.current;
		if (text !== undefined && current?.freeText && current.text.value !== text) {
			current.setText(text);
		}
	}, [text]);

	return (
		<div className={[partClasses(look, 'autocomplete'), className].filter(Boolean).join(' ')}>
			<input ref={input} type="hidden" name={name} id={id} />
		</div>
	);
}
