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
 * An autocomplete drawn next to an <input type="hidden">, which holds the ids of the chosen values
 * as a JSON array and fires 'input' and 'change' when they change.
 *
 * new Autocomplete(input, options) puts the input into a div.antilia-autocomplete, or uses the one
 * it is in already, with the chips of the chosen values, a text field and the list of
 * suggestions. Typing asks options.search, or else options.url, for the suggestions matching the
 * text ([{id, label, data}]); each row is options.template evaluated against its data by the
 * engine options.engine of templates(), {{@label}} being its label. {{@labelMatch}} is the label as
 * markup, escaped, and with options.highlightMatch the parts matching the words typed in a
 * <mark class="antilia-autocomplete-match">, regardless of case and accents; the row is
 * {{@labelMatch}} then unless options.template says otherwise. Attaching an input that is in a
 * wrapper already, for example one Ajax put in place of the previous one, rebuilds the rest.
 *
 * options.actions are buttons at the end of every row, such as an (i): their content is a template
 * evaluated against the row's data as the row is. One with a tooltip shows it, a template too,
 * while hovered, and F1 toggles the tooltip of the active row; the others are reported to
 * options.onAction and as an 'antilia-autocomplete-action' event of the input, whose detail is
 * {action, id, label}. Up and Down move from row to row, Enter chooses the active one.
 *
 * The templates are the developer's and written into the page as they are; the values are escaped
 * by {{ }}, never by {{{ }}}, so that only values that are markup on purpose go through that.
 *
 * With options.pick it is a find bar: a choice is not kept as a chip, the text field is emptied
 * for the next one, and the input holds the id of the value last picked ([id]) when it fires
 * 'change', for the page to add it to a list of its own.
 *
 * With options.freeText it is a search box: its value is the text typed, which the input holds
 * and the form sends, and the suggestions only complete it. Up and Down put the label of the row
 * they reach into the text field, Up above the first row and Escape the text typed back; choosing
 * a row, by Enter or a click, puts its label there. No row is active until Up or Down reaches one,
 * and Enter without one is left to the browser, which sends the form by its default button.
 * The text field fires 'change' on the input when the text changes, as a text field does when
 * the user leaves it, and 'input' as the user types.
 *
 * Every choice fires an 'antilia-autocomplete-choose' event on the input, after 'change', whose
 * detail is {id, label}, and calls options.onChoose: what follows a choice is the page's own, for
 * example sending the form, which submitForm() does as Enter does, or telling the server.
 *
 * The text field takes at most options.maxLength characters, or else the maxlength of the input,
 * and the attributes of a text field the input has (TEXT_ATTRIBUTES), such as spellcheck or
 * aria-describedby.
 *
 * The open list is drawn above every box that could cut it, such as the body of a dialog that
 * scrolls: in the top layer where the browser has popovers, fixed to the place of the field
 * otherwise. It follows the field as the page scrolls, and opens upwards when there is more room
 * above; the keys scroll the list only, never the dialog or the page.
 */

import { Chips } from './chips.js';
import { getHost, onRemoving, type Unsubscribe } from './host.js';
import { lookOf, partClasses, toggleParts, type Look, type LookPart } from './look.js';
import { Scrollbar, type ScrollbarHandle } from './scrollbar.js';
import { TemplateMarkup, templates, type CompiledTemplate } from './templates.js';

/** A chosen value. */
export interface AutocompleteValue {
	id: string | number;
	label: string;
}

/** A suggestion: a value, and the data its row is rendered from. */
export interface AutocompleteSuggestion extends AutocompleteValue {
	data?: unknown;
}

/**
 * A button at the end of every row of the suggestions.
 */
export interface AutocompleteAction {
	/** The name the action is reported with. */
	name: string;
	/** The content of the button, evaluated against the row's data as the row is: an icon. */
	template: string;
	/** What the button does, for screen readers and as its title; '{0}' stands for the label. */
	label?: string;
	/**
	 * The template of the tooltip of the button, evaluated against the row's data: the button
	 * shows it instead of being reported, while hovered or clicked, and F1 toggles it for the
	 * active row.
	 */
	tooltip?: string;
}

/** The detail of the 'antilia-autocomplete-action' event of the input. */
export interface AutocompleteActionDetail extends AutocompleteValue {
	action: string;
}

/** The event the input fires when an action of a row is clicked. */
export const ACTION_EVENT = 'antilia-autocomplete-action';

/** The event the input fires when a suggestion is chosen; its detail is {id, label}. */
export const CHOOSE_EVENT = 'antilia-autocomplete-choose';

/**
 * Where the suggestions come from, how they are shown, and the texts.
 */
export interface AutocompleteOptions {
	/** The URL answering ?term= with the suggestions as JSON, unless search is given. */
	url?: string;
	/** The look of the autocomplete; that of the element it is in when left out (see lookOf). */
	look?: Look;
	/** Finds the suggestions for a text, in place of url. */
	search?: (term: string) => Promise<AutocompleteSuggestion[]>;
	/** Whether many values can be chosen. */
	multiple?: boolean;
	/**
	 * Whether a choice is only reported, not kept: the input holds the id of the value picked and
	 * fires 'change', and the text field is empty again, as in a find bar.
	 */
	pick?: boolean;
	/**
	 * Whether it is a search box: the input holds the text typed, which a suggestion only
	 * completes, and Enter without an active suggestion sends the form. The text the input holds
	 * when the autocomplete is attached is the one shown.
	 */
	freeText?: boolean;
	/** Called after a suggestion was chosen, with it; after 'change' and the choose event. */
	onChoose?: (suggestion: AutocompleteSuggestion) => void;
	/**
	 * The template of a suggestion's row: '{{@label}}' by default, '{{@labelMatch}}' with
	 * highlightMatch.
	 */
	template?: string;
	/**
	 * Whether {{@labelMatch}} marks the parts of the label matching the words typed, each in a
	 * <mark class="antilia-autocomplete-match">, regardless of case and accents.
	 */
	highlightMatch?: boolean;
	/** The name of the template engine, the built-in one by default. */
	engine?: string;
	/** The buttons at the end of every row. */
	actions?: AutocompleteAction[];
	/** Called when an action without a tooltip is clicked, with the suggestion of its row. */
	onAction?: (action: string, suggestion: AutocompleteSuggestion) => void;
	/** The number of characters typed from which on suggestions are asked for. */
	minLength?: number;
	/**
	 * The most characters the text field takes, its maxlength; that of the input when left out.
	 * A longer text, one a script put there, is not searched for.
	 */
	maxLength?: number;
	disabled?: boolean;
	/** The values chosen to begin with. */
	chosen?: AutocompleteValue[];
	placeholder?: string;
	noMatch?: string;
	searching?: string;
	/** The label of the x of a chip, '{0}' standing for its text: 'Remove {0}'. */
	remove?: string;
}

const WRAPPER_CLASS = 'antilia-autocomplete';

/**
 * The attributes of the input that the text field takes, when the input has them: those of a text
 * field the page sets on the input it attaches the autocomplete to, the only element it renders.
 */
export const TEXT_ATTRIBUTES = ['spellcheck', 'autocapitalize', 'autocorrect', 'inputmode',
	'enterkeyhint', 'title', 'aria-describedby', 'aria-errormessage', 'aria-invalid',
	'aria-required'];

/** The class of the <mark> around a part of a label matching what was typed. */
export const MATCH_CLASS = 'antilia-autocomplete-match';

/** A character of a text, its index there, and what it is compared as: lower case, unaccented. */
interface FoldedChar {
	index: number;
	end: number;
	folded: string;
}

/**
 * @returns the characters of a text, each folded to lower case without its accents ('É' to 'e'):
 *          a combining accent of its own folds to nothing
 */
function foldChars(text: string): FoldedChar[] {
	const chars: FoldedChar[] = [];
	for (let index = 0; index < text.length;) {
		const char = String.fromCodePoint(text.codePointAt(index) as number);
		chars.push({
			index,
			end: index + char.length,
			folded: char.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
		});
		index += char.length;
	}
	return chars;
}

/**
 * Marks where the words of a term occur in a label, regardless of case and accents: 'pub' in
 * 'Published', 'jose' in 'José'.
 *
 * @param label the label
 * @param term what was typed, its words apart by spaces
 * @returns the label, escaped, each part matching a word in a <mark class=
 *          "antilia-autocomplete-match">
 */
export function markMatches(label: string, term: string): string {
	const escape = templates().escapeHtml;
	const text = String(label ?? '');
	const chars = foldChars(text);
	// the folded text, and for each of its characters the character of the label it comes from
	let folded = '';
	const source: number[] = [];
	chars.forEach((char, at) => {
		folded += char.folded;
		for (let i = 0; i < char.folded.length; i++) {
			source.push(at);
		}
	});
	const ranges: Array<[number, number]> = [];
	(term || '').split(/\s+/).map((word) => foldChars(word).map((char) => char.folded).join(''))
		.filter((word) => word.length > 0)
		.forEach((word) => {
			for (let at = folded.indexOf(word); at >= 0; at = folded.indexOf(word, at + word.length)) {
				let last = source[at + word.length - 1];
				// the accents written apart stay with their letter
				while (last + 1 < chars.length && chars[last + 1].folded === '') {
					last++;
				}
				ranges.push([chars[source[at]].index, chars[last].end]);
			}
		});
	ranges.sort((a, b) => a[0] - b[0]);
	let html = '';
	let done = 0;
	for (const [start, end] of ranges) {
		if (end <= done) {
			continue;
		}
		const from = Math.max(start, done);
		html += escape(text.substring(done, from));
		// a mark touching the one before it continues it
		if (from === done && html.endsWith('</mark>')) {
			html = html.substring(0, html.length - '</mark>'.length);
		} else {
			html += '<mark class="' + MATCH_CLASS + '">';
		}
		html += escape(text.substring(from, end)) + '</mark>';
		done = end;
	}
	return html + escape(text.substring(done));
}

/** How long typing pauses before the suggestions are asked for, in milliseconds. */
const DELAY = 200;

/** The space between the field and the open list, and between the list and the window's edge. */
const GAP = 4;
const MARGIN = 8;

/** The lowest height a list is shortened to when there is little room above and below. */
const MIN_LIST_HEIGHT = 64;

/** Whether the browser draws popovers in the top layer, above everything else. */
function hasPopovers(element: HTMLElement): boolean {
	return typeof element.showPopover === 'function' && typeof element.hidePopover === 'function';
}

/** The autocompletes by their wrapper. */
const instances = new WeakMap<Element, Autocomplete>();

/** The inputs whose form is sent when a suggestion is chosen. */
const submittingOnChoose = new WeakSet<HTMLInputElement>();

/**
 * Sends the form an element is in as Enter in one of its fields does: by a click on its default
 * button, the first of its submit buttons, unless that one is disabled; without one, by
 * requestSubmit(). Wicket's form with a default button renders a hidden one first, which clicks
 * it, Ajax or not.
 *
 * @param element an element of the form
 * @returns whether the form is sent
 */
export function submitForm(element: Element): boolean {
	const form = (element as HTMLInputElement).form ?? element.closest('form');
	if (!form) {
		return false;
	}
	const button = Array.from(form.elements).find((field) =>
		(field instanceof HTMLButtonElement && field.type === 'submit') ||
		(field instanceof HTMLInputElement && (field.type === 'submit' || field.type === 'image'))) as
		HTMLButtonElement | HTMLInputElement | undefined;
	if (button) {
		if (button.disabled) {
			return false;
		}
		button.click();
		return true;
	}
	form.requestSubmit();
	return true;
}

let counter = 0;

function create<K extends keyof HTMLElementTagNameMap>(tag: K, className?: string,
	text?: string): HTMLElementTagNameMap[K] {
	const element = document.createElement(tag);
	if (className) {
		element.className = className;
	}
	if (text !== undefined) {
		element.textContent = text;
	}
	return element;
}

/**
 * The autocomplete of a hidden input.
 */
export class Autocomplete {
	readonly input: HTMLInputElement;

	options: AutocompleteOptions;

	readonly multiple: boolean;

	/** Whether a choice is only reported, not kept. */
	readonly pick: boolean;

	/** Whether the value is the text typed, which the suggestions complete. */
	readonly freeText: boolean;

	/** The text typed, which Up and Down leave and Escape brings back, with freeText. */
	typed = '';

	/** Whether Up or Down reached the active row, rather than the mouse. */
	private keyed = false;

	/** The text a search box told by its last 'change', which it does not tell again. */
	private told = '';

	chosen: AutocompleteValue[];

	/** The value picked last, when choices are only reported. */
	picked: AutocompleteValue | null = null;

	wrapper!: HTMLElement;

	id!: string;

	field!: HTMLDivElement;

	chips!: HTMLSpanElement;

	text!: HTMLInputElement;

	menu!: HTMLDivElement;

	list!: HTMLUListElement;

	status!: HTMLDivElement;

	/** The tooltip of an action of a row. */
	tooltip!: HTMLDivElement;

	suggestions: AutocompleteSuggestion[] = [];

	active: HTMLElement | null = null;

	private row!: CompiledTemplate;

	private actions: Array<{ action: AutocompleteAction; content: CompiledTemplate;
		tooltip: CompiledTemplate | null }> = [];

	/** The row whose tooltip shows, and whether F1 or a click keeps it there. */
	private tipped: { item: HTMLElement; pinned: boolean } | null = null;

	private request = 0;

	private timer: number | undefined = undefined;

	private ownWrapper = false;

	/** The look of the autocomplete, whose classes the elements it makes get. */
	private look!: Look;

	private listeners: Array<[EventTarget, string, EventListener, boolean]> = [];

	private stopWatchingRemoval: Unsubscribe | null = null;

	private scrollbar: ScrollbarHandle | undefined = undefined;

	/** Whether the open list is shown as a popover, in the top layer. */
	private inTopLayer = false;

	/** Gives the list its scroll bars; Wicket gives those of Wicket.Scrollbar, if any. */
	static attachScrollbar: (list: HTMLElement, look?: Look) => ScrollbarHandle | undefined =
		(list, look) => Scrollbar.attach(list, { axis: 'y', look });

	/**
	 * @param input the hidden input
	 * @param options where the suggestions come from, how they are shown, and the texts
	 */
	constructor(input: HTMLInputElement, options?: AutocompleteOptions) {
		this.input = input;
		this.options = { ...options };
		this.freeText = !!this.options.freeText;
		this.pick = !!this.options.pick && !this.freeText;
		this.multiple = !!this.options.multiple && !this.pick && !this.freeText;
		this.chosen = this.pick || this.freeText ? [] : (this.options.chosen || []).slice();
		this.attach();
	}

	/**
	 * Draws the autocomplete of a hidden input.
	 *
	 * @param input the input or its id
	 * @param options where the suggestions come from, how they are shown, and the texts
	 * @returns the autocomplete, null when there is no such input
	 */
	static attach(input: HTMLInputElement | string, options?: AutocompleteOptions):
		Autocomplete | null {
		const element = typeof input === 'string' ? document.getElementById(input) : input;
		return element instanceof HTMLInputElement ? new Autocomplete(element, options) : null;
	}

	/**
	 * @param input the input or its id
	 * @returns the autocomplete of an input, if it has one
	 */
	static of(input: HTMLInputElement | string | null | undefined): Autocomplete | null {
		const element = typeof input === 'string' ? document.getElementById(input) : input;
		const wrapper = element?.parentElement;
		const autocomplete = wrapper ? instances.get(wrapper) : undefined;
		return autocomplete && autocomplete.input === element ? autocomplete : null;
	}

	/**
	 * @returns the classes of parts of the autocomplete in its look
	 */
	private css(...parts: LookPart[]): string {
		return partClasses(this.look, ...parts);
	}

	private attach(): void {
		const input = this.input;
		this.look = this.options.look ?? lookOf(input);
		let wrapper = input.parentElement;
		if (!wrapper || !wrapper.classList.contains(WRAPPER_CLASS)) {
			wrapper = create('div', this.css('autocomplete'));
			input.parentNode?.insertBefore(wrapper, input);
			wrapper.appendChild(input);
			this.ownWrapper = true;
		}
		instances.get(wrapper)?.detach();
		Array.from(wrapper.children).forEach((child) => {
			if (child !== input) {
				child.remove();
			}
		});
		instances.set(wrapper, this);
		this.wrapper = wrapper;
		this.id = input.id || ('antilia-autocomplete-' + (++counter));
		wrapper.classList.toggle('antilia-autocomplete-multiple', this.multiple);
		wrapper.classList.toggle('antilia-autocomplete-pick', this.pick);
		wrapper.classList.toggle('antilia-autocomplete-free-text', this.freeText);

		this.field = create('div', this.css('autocomplete-field'));
		this.chips = create('span', this.css('autocomplete-chips'));
		this.field.appendChild(this.chips);
		this.text = create('input', this.css('autocomplete-text'));
		this.text.type = 'text';
		this.text.autocomplete = 'off';
		this.text.setAttribute('role', 'combobox');
		this.text.setAttribute('aria-autocomplete', 'list');
		this.text.setAttribute('aria-expanded', 'false');
		this.text.setAttribute('aria-controls', this.id + '-list');
		const label = this.labelText();
		if (label) {
			this.text.setAttribute('aria-label', label);
		}
		TEXT_ATTRIBUTES.forEach((name) => {
			const value = input.getAttribute(name);
			if (value !== null) {
				this.text.setAttribute(name, value);
			}
		});
		this.field.appendChild(this.text);
		if (this.freeText) {
			this.text.value = this.typed = this.told = input.value;
		}
		wrapper.appendChild(this.field);

		this.menu = create('div', this.css('autocomplete-menu'));
		this.menu.hidden = true;
		if (hasPopovers(this.menu)) {
			this.menu.setAttribute('popover', 'manual');
		}
		this.list = create('ul', this.css('autocomplete-list'));
		this.list.id = this.id + '-list';
		this.list.setAttribute('role', 'listbox');
		// the list scrolls in the wrapper of the slim scroll bars of the core
		const listBox = create('div', this.css('scrollbar'));
		listBox.appendChild(this.list);
		this.menu.appendChild(listBox);
		this.status = create('div', this.css('autocomplete-status'));
		this.status.hidden = true;
		this.menu.appendChild(this.status);
		this.tooltip = create('div', this.css('autocomplete-tooltip'));
		this.tooltip.id = this.id + '-tooltip';
		this.tooltip.setAttribute('role', 'tooltip');
		this.tooltip.hidden = true;
		this.menu.appendChild(this.tooltip);
		wrapper.appendChild(this.menu);

		this.configure(this.options);
		this.bind();
		if (this.list.isConnected) {
			this.scrollbar = Autocomplete.attachScrollbar(this.list, this.look);
		}
		this.stopWatchingRemoval = onRemoving(wrapper, () => this.detach());
	}

	/**
	 * Takes other options, keeping the values chosen; options.chosen is left out.
	 *
	 * @param options where the suggestions come from, how they are shown, and the texts
	 */
	configure(options?: AutocompleteOptions): void {
		this.options = { ...options, multiple: this.multiple, pick: this.pick,
			freeText: this.freeText };
		const engine = templates().engine(this.options.engine);
		const compile = (template: string): CompiledTemplate => engine ?
			engine.compile(template) : () => '';
		this.row = engine ? engine.compile(this.options.template ||
			(this.options.highlightMatch ? '{{@labelMatch}}' : '{{@label}}')) :
			(_data, meta) => templates().escapeHtml(meta?.label);
		this.actions = (this.options.actions || []).map((action) => ({
			action,
			content: compile(action.template),
			tooltip: action.tooltip ? compile(action.tooltip) : null
		}));
		this.wrapper.classList.toggle('antilia-autocomplete-disabled', !!this.options.disabled);
		this.text.disabled = !!this.options.disabled;
		const maxLength = this.maxLength();
		if (maxLength > 0) {
			this.text.maxLength = maxLength;
		} else {
			this.text.removeAttribute('maxlength');
		}
		this.close();
		this.renderChosen();
	}

	/**
	 * @returns the most characters the text field takes: options.maxLength, or else the maxlength
	 *          of the input; 0 for no limit
	 */
	private maxLength(): number {
		const maxLength = this.options.maxLength ??
			parseInt(this.input.getAttribute('maxlength') ?? '', 10);
		return maxLength > 0 ? maxLength : 0;
	}

	/**
	 * Shows other chosen values, without firing a change: for a framework passing them down.
	 *
	 * @param chosen the chosen values
	 */
	setChosen(chosen: AutocompleteValue[]): void {
		if (this.pick || this.freeText) {
			return;
		}
		this.chosen = (chosen || []).slice();
		this.renderChosen();
	}

	/**
	 * Shows another text in a search box, without firing a change: for a framework passing it down.
	 *
	 * @param text the text
	 */
	setText(text: string): void {
		if (!this.freeText) {
			return;
		}
		this.close();
		this.text.value = this.typed = this.told = text ?? '';
		this.input.value = this.text.value;
	}

	/**
	 * Takes the autocomplete away and leaves the input alone; a wrapper the autocomplete made is
	 * taken away too.
	 */
	destroy(): void {
		this.detach();
		this.close();
		this.field.remove();
		this.menu.remove();
		this.wrapper.classList.remove('antilia-autocomplete-multiple', 'antilia-autocomplete-pick',
			'antilia-autocomplete-free-text', 'antilia-autocomplete-disabled',
			'antilia-autocomplete-open', 'antilia-autocomplete-up');
		if (instances.get(this.wrapper) === this) {
			instances.delete(this.wrapper);
		}
		if (this.ownWrapper && this.wrapper.parentNode) {
			this.wrapper.parentNode.insertBefore(this.input, this.wrapper);
			this.wrapper.remove();
		}
	}

	/**
	 * @returns the text of the labels of the input, without the autocomplete itself; a hidden
	 *          input has no labels of its own, so those naming its id are taken
	 */
	labelText(): string {
		const texts: string[] = [];
		const labels = this.input.labels?.length ? Array.from(this.input.labels) :
			this.input.id ? Array.from(document.querySelectorAll<HTMLLabelElement>('label[for="' +
				CSS.escape(this.input.id) + '"]')) : [];
		labels.forEach((label) => {
			const copy = label.cloneNode(true) as HTMLElement;
			copy.querySelectorAll('.' + WRAPPER_CLASS).forEach((element) => element.remove());
			const text = (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
			if (text) {
				texts.push(text);
			}
		});
		return texts.join(' ');
	}

	/**
	 * Shows the chosen values as chips and the text field, writes their ids into the input.
	 */
	private renderChosen(): void {
		this.chips.textContent = '';
		if (this.freeText) {
			this.text.hidden = false;
			this.text.placeholder = this.options.placeholder || '';
			this.input.value = this.text.value;
			return;
		}
		const removeLabel = this.options.disabled ? null : (this.options.remove || 'Remove {0}');
		this.chosen.forEach((value) => {
			const chip = Chips.create(value.label, removeLabel, this.look);
			chip.dataset.id = String(value.id);
			this.chips.appendChild(chip);
		});
		// one value: the chip stands in for the text field until it is removed
		const full = !this.multiple && this.chosen.length > 0;
		this.text.hidden = full;
		this.text.placeholder = this.chosen.length ? '' : (this.options.placeholder || '');
		// empty when nothing is chosen, so that the server tells a required one is missing
		const ids = this.pick ? (this.picked ? [this.picked.id] : []) :
			this.chosen.map((value) => value.id);
		this.input.value = ids.length ? JSON.stringify(ids) : '';
		// the chips taken away or passed down may have made the field lower
		if (this.isOpen()) {
			this.place();
		}
	}

	private listen<E extends Event>(target: EventTarget, type: string,
		listener: (event: E) => void, capture = false): void {
		if (capture) {
			target.addEventListener(type, listener as EventListener, true);
		} else {
			target.addEventListener(type, listener as EventListener);
		}
		this.listeners.push([target, type, listener as EventListener, capture]);
	}

	private bind(): void {
		this.listen(this.field, 'click', (event) => {
			const chip = Chips.removeTarget(event);
			if (chip) {
				this.remove(chip.dataset.id ?? '');
				return;
			}
			if (!this.text.hidden) {
				this.text.focus();
			}
		});
		this.listen(this.text, 'input', () => {
			if (this.freeText) {
				this.typed = this.text.value;
				this.input.value = this.text.value;
				this.input.dispatchEvent(new Event('input', { bubbles: true }));
			}
			this.schedule();
		});
		// the text the user leaves changed, as a text field tells
		this.listen(this.text, 'change', () => {
			if (this.freeText && this.input.value !== this.told) {
				this.told = this.input.value;
				this.input.dispatchEvent(new Event('change', { bubbles: true }));
			}
		});
		this.listen<KeyboardEvent>(this.text, 'keydown', (event) => this.onKey(event));
		// keeps the focus in the text field
		this.listen(this.list, 'mousedown', (event) => event.preventDefault());
		const itemOf = (event: Event) => (event.target as Element).closest<HTMLElement>(
			'.antilia-autocomplete-option');
		const buttonOf = (event: Event) => (event.target as Element).closest<HTMLElement>(
			'.antilia-autocomplete-action');
		this.listen(this.list, 'click', (event) => {
			const item = itemOf(event);
			if (!item) {
				return;
			}
			const button = buttonOf(event);
			if (button) {
				this.act(item, Number(button.dataset.action));
			} else {
				this.choose(Number(item.dataset.index));
			}
		});
		this.listen(this.list, 'mousemove', (event) => {
			const item = itemOf(event);
			if (item && item !== this.active) {
				this.activate(item, false);
			}
		});
		this.listen(this.list, 'mouseover', (event) => {
			const button = buttonOf(event);
			if (button?.classList.contains('antilia-autocomplete-info') && !this.tipped?.pinned) {
				this.showTooltip(itemOf(event)!, false);
			}
		});
		this.listen(this.list, 'mouseout', (event) => {
			const button = buttonOf(event);
			const to = (event as MouseEvent).relatedTarget as Node | null;
			if (button && !(to && button.contains(to)) && this.tipped && !this.tipped.pinned) {
				this.hideTooltip();
			}
		});
		// the list scrolls away from the row of the tooltip
		this.listen(this.list, 'scroll', () => {
			if (this.tipped) {
				this.placeTooltip(this.tipped.item);
			}
		});
		// a click on the label of the hidden input focuses the text field
		this.listen(this.input, 'focus', () => this.text.focus());
		const outside = (event: Event) => {
			if (!this.wrapper.contains(event.target as Node)) {
				this.close();
			}
		};
		this.listen(document, 'mousedown', outside);
		this.listen(document, 'focusin', outside);
		// the open list follows the field when the page or a box around it scrolls, but not when
		// the list itself scrolls
		this.listen(window, 'scroll', (event) => {
			if (this.isOpen() && !this.menu.contains(event.target as Node)) {
				this.place();
			}
		}, true);
		this.listen(window, 'resize', () => {
			if (this.isOpen()) {
				this.place();
			}
		});
	}

	/**
	 * Stops listening, leaving the elements in place.
	 */
	private detach(): void {
		this.listeners.forEach(([target, type, listener, capture]) => {
			if (capture) {
				target.removeEventListener(type, listener, true);
			} else {
				target.removeEventListener(type, listener);
			}
		});
		this.listeners = [];
		window.clearTimeout(this.timer);
		this.scrollbar?.destroy();
		this.scrollbar = undefined;
		this.stopWatchingRemoval?.();
		this.stopWatchingRemoval = null;
	}

	/**
	 * Asks for the suggestions once typing paused.
	 */
	private schedule(): void {
		window.clearTimeout(this.timer);
		const term = this.text.value.trim();
		const maxLength = this.maxLength();
		if (term.length < (this.options.minLength || 0) ||
			(maxLength > 0 && term.length > maxLength)) {
			this.close();
			return;
		}
		this.timer = window.setTimeout(() => this.search(term), DELAY);
	}

	private find(term: string): Promise<AutocompleteSuggestion[]> {
		if (this.options.search) {
			return this.options.search(term);
		}
		const url = this.options.url ?? '';
		return window.fetch(url + (url.indexOf('?') >= 0 ? '&' : '?') + 'term=' +
			encodeURIComponent(term), {
			credentials: 'same-origin',
			headers: { Accept: 'application/json' }
		}).then((response) => {
			if (!response.ok) {
				throw new Error('HTTP ' + response.status);
			}
			return response.json() as Promise<AutocompleteSuggestion[]>;
		});
	}

	/**
	 * Asks for the suggestions matching a text and shows them.
	 */
	search(term: string): Promise<void> {
		const request = ++this.request;
		this.showStatus(this.options.searching || 'Searching…');
		return this.find(term).then((suggestions) => {
			// only the answer to the latest request counts
			if (request === this.request && this.text.value.trim() === term) {
				this.show(suggestions, term);
			}
		}).catch((error) => {
			getHost().log.error('Wicket.Autocomplete: searching "' + term + '" failed', error);
			this.close();
		});
	}

	/**
	 * Lists the suggestions not chosen yet.
	 *
	 * @param suggestions the suggestions
	 * @param term what they were found for, which {{@labelMatch}} marks with highlightMatch: the
	 *            text typed if left out
	 */
	show(suggestions: AutocompleteSuggestion[], term: string = this.text.value.trim()): void {
		const chosenIds = this.chosen.map((value) => String(value.id));
		this.suggestions = (suggestions || []).filter((suggestion) =>
			chosenIds.indexOf(String(suggestion.id)) < 0);
		this.hideTooltip();
		this.list.textContent = '';
		this.active = null;
		this.suggestions.forEach((suggestion, index) => {
			const item = create('li', this.css('autocomplete-option'));
			item.id = this.id + '-option-' + index;
			item.dataset.index = String(index);
			item.setAttribute('role', 'option');
			const data = suggestion.data || {};
			const labelMatch = new TemplateMarkup(this.options.highlightMatch ?
				markMatches(suggestion.label, term) : templates().escapeHtml(suggestion.label ?? ''));
			const meta = { id: suggestion.id, label: suggestion.label, labelMatch, index };
			if (this.actions.length) {
				item.classList.add('antilia-autocomplete-has-actions');
				const content = create('span', this.css('autocomplete-content'));
				content.innerHTML = this.row(data, meta);
				item.appendChild(content);
				item.appendChild(this.renderActions(data, meta));
			} else {
				item.innerHTML = this.row(data, meta);
			}
			this.list.appendChild(item);
		});
		if (!this.suggestions.length) {
			this.showStatus(this.options.noMatch || 'No matches');
			return;
		}
		this.status.hidden = true;
		this.open();
		// in a search box, Enter sends the text typed until Up or Down reaches a row
		if (!this.freeText) {
			this.activate(this.list.firstElementChild as HTMLElement, true);
		}
	}

	/**
	 * @returns the buttons of the actions of a row
	 */
	private renderActions(data: unknown, meta: Record<string, unknown>): HTMLSpanElement {
		const buttons = create('span', this.css('autocomplete-actions'));
		this.actions.forEach(({ action, content }, index) => {
			const button = create('button', this.css('autocomplete-action'));
			button.type = 'button';
			// the focus stays in the text field: the keys are those of the text field
			button.tabIndex = -1;
			button.dataset.action = String(index);
			button.dataset.name = action.name;
			if (action.tooltip) {
				button.classList.add('antilia-autocomplete-info');
			}
			if (action.label) {
				const label = action.label.replace('{0}', String(meta.label));
				button.setAttribute('aria-label', label);
				button.title = label;
			}
			button.innerHTML = content(data, meta);
			buttons.appendChild(button);
		});
		return buttons;
	}

	/**
	 * Clicks an action of a row: shows its tooltip, or reports it.
	 *
	 * @param item the row
	 * @param index the index of the action
	 */
	private act(item: HTMLElement, index: number): void {
		const entry = this.actions[index];
		const suggestion = this.suggestions[Number(item.dataset.index)];
		if (!entry || !suggestion) {
			return;
		}
		if (entry.tooltip) {
			if (this.tipped?.item === item && this.tipped.pinned) {
				this.hideTooltip();
			} else {
				this.showTooltip(item, true);
			}
			return;
		}
		this.options.onAction?.(entry.action.name, suggestion);
		this.input.dispatchEvent(new CustomEvent<AutocompleteActionDetail>(ACTION_EVENT, {
			bubbles: true,
			detail: { action: entry.action.name, id: suggestion.id, label: suggestion.label }
		}));
	}

	/**
	 * @returns whether the tooltip of a row shows
	 */
	isTooltipShown(): boolean {
		return !this.tooltip.hidden;
	}

	/**
	 * Shows the tooltip of the first action of a row having one, next to the row.
	 *
	 * @param item the row
	 * @param pinned whether it stays when the mouse leaves its button
	 */
	private showTooltip(item: HTMLElement, pinned: boolean): void {
		const index = this.actions.findIndex((entry) => entry.tooltip);
		const suggestion = this.suggestions[Number(item.dataset.index)];
		if (index < 0 || !suggestion) {
			this.hideTooltip();
			return;
		}
		if (this.tipped?.item !== item) {
			this.tipped?.item.removeAttribute('aria-describedby');
			this.tooltip.innerHTML = this.actions[index].tooltip!(suggestion.data || {}, {
				id: suggestion.id,
				label: suggestion.label,
				index: Number(item.dataset.index)
			});
		}
		this.tipped = { item, pinned };
		item.setAttribute('aria-describedby', this.tooltip.id);
		this.tooltip.hidden = false;
		this.placeTooltip(item);
	}

	private hideTooltip(): void {
		this.tipped?.item.removeAttribute('aria-describedby');
		this.tipped = null;
		this.tooltip.hidden = true;
		this.tooltip.textContent = '';
	}

	/**
	 * Puts the tooltip beside the menu at the height of a row: right of it where there is room,
	 * else left of it, else below the row.
	 */
	private placeTooltip(item: HTMLElement): void {
		const style = this.tooltip.style;
		style.left = style.right = style.top = '';
		this.tooltip.classList.remove('antilia-autocomplete-tooltip-below');
		const menu = this.menu.getBoundingClientRect();
		const row = item.getBoundingClientRect();
		const width = this.tooltip.offsetWidth;
		const gap = 6;
		const top = Math.max(0, row.top - menu.top);
		if (menu.right + gap + width <= document.documentElement.clientWidth) {
			style.left = (menu.width + gap) + 'px';
			style.top = top + 'px';
		} else if (menu.left - gap - width >= 0) {
			style.right = (menu.width + gap) + 'px';
			style.top = top + 'px';
		} else {
			this.tooltip.classList.add('antilia-autocomplete-tooltip-below');
			style.top = (row.bottom - menu.top + gap) + 'px';
		}
	}

	private showStatus(text: string): void {
		this.status.textContent = text;
		this.status.hidden = false;
		this.open();
	}

	isOpen(): boolean {
		return !this.menu.hidden;
	}

	/**
	 * Shows the list, or places it again when it shows already: its rows or its status changed.
	 */
	private open(): void {
		this.menu.hidden = false;
		if (!this.inTopLayer && this.menu.isConnected && hasPopovers(this.menu)) {
			this.menu.showPopover();
			this.inTopLayer = true;
		}
		this.wrapper.classList.add('antilia-autocomplete-open');
		this.text.setAttribute('aria-expanded', 'true');
		this.place();
	}

	close(): void {
		window.clearTimeout(this.timer);
		this.request++;
		if (this.inTopLayer) {
			this.inTopLayer = false;
			try {
				this.menu.hidePopover();
			} catch {
				// the browser hid it already, as it does when the list is taken out of the page
			}
		}
		this.menu.hidden = true;
		this.wrapper.classList.remove('antilia-autocomplete-open', 'antilia-autocomplete-up');
		this.text.setAttribute('aria-expanded', 'false');
		this.text.removeAttribute('aria-activedescendant');
		this.hideTooltip();
		this.active = null;
	}

	/**
	 * Places the open list under the field, at least as wide as it, or above it when there is more
	 * room there; a list taller than the room on either side is shortened to fit. The list is fixed
	 * to the window, so no box around the field cuts it, such as the body of a dialog that scrolls.
	 */
	place(): void {
		const menu = this.menu;
		const field = this.field.getBoundingClientRect();
		menu.style.position = 'fixed';
		menu.style.minWidth = field.width + 'px';
		menu.style.top = (field.bottom + GAP) + 'px';
		// measured at the window's left edge, so that a field near its right edge does not narrow it
		menu.style.left = '0px';
		this.list.style.maxHeight = '';
		let box = menu.getBoundingClientRect();
		const below = window.innerHeight - field.bottom - GAP - MARGIN;
		const above = field.top - GAP - MARGIN;
		const up = box.height > below && above > below;
		const room = up ? above : below;
		if (box.height > room) {
			const list = this.list.getBoundingClientRect().height;
			this.list.style.maxHeight = Math.max(MIN_LIST_HEIGHT, list - (box.height - room)) + 'px';
			box = menu.getBoundingClientRect();
		}
		menu.style.top = (up ? field.top - GAP - box.height : field.bottom + GAP) + 'px';
		menu.style.left = Math.max(MARGIN, Math.min(field.left,
			window.innerWidth - box.width - MARGIN)) + 'px';
		this.wrapper.classList.toggle('antilia-autocomplete-up', up);
		if (this.tipped) {
			this.placeTooltip(this.tipped.item);
		}
	}

	/**
	 * Scrolls the list so that a row shows whole: the list only, never the dialog or the page it
	 * is in.
	 */
	private reveal(item: HTMLElement): void {
		const list = this.list.getBoundingClientRect();
		const row = item.getBoundingClientRect();
		if (row.top < list.top) {
			this.list.scrollTop -= list.top - row.top;
		} else if (row.bottom > list.bottom) {
			this.list.scrollTop += row.bottom - list.bottom;
		}
	}

	private activate(item: HTMLElement | null, scroll: boolean): void {
		this.keyed = false;
		if (this.active) {
			toggleParts(this.active, this.look, false, 'autocomplete-option-active');
		}
		this.active = item;
		if (!item) {
			this.text.removeAttribute('aria-activedescendant');
			return;
		}
		toggleParts(item, this.look, true, 'autocomplete-option-active');
		this.text.setAttribute('aria-activedescendant', item.id);
		if (scroll) {
			this.reveal(item);
		}
		// the tooltip F1 showed follows the active row
		if (this.tipped && this.tipped.item !== item) {
			if (this.tipped.pinned) {
				this.showTooltip(item, true);
			} else {
				this.hideTooltip();
			}
		}
	}

	private onKey(event: KeyboardEvent): void {
		const items = Array.from(this.list.children) as HTMLElement[];
		const index = this.active ? items.indexOf(this.active) : -1;
		const open = !this.menu.hidden && items.length > 0;
		switch (event.key) {
			case 'ArrowDown':
				event.preventDefault();
				if (open) {
					this.activateByKey(items[Math.min(index + 1, items.length - 1)]);
				} else {
					this.schedule();
				}
				break;
			case 'ArrowUp':
				if (open) {
					event.preventDefault();
					// in a search box, above the first row is the text typed
					this.activateByKey(this.freeText && index <= 0 ? null :
						items[Math.max(index - 1, 0)]);
				}
				break;
			case 'Enter':
				// in a search box, the row Up or Down reached: one under the mouse is not chosen
				if (open && this.active && (this.keyed || !this.freeText)) {
					event.preventDefault();
					this.choose(Number(this.active.dataset.index));
				} else if (this.freeText) {
					// the browser sends the form with the text typed
					this.close();
				} else {
					// never sends the form: the text is not a value until it is chosen
					event.preventDefault();
				}
				break;
			case 'F1':
				// shows the tooltip of the active row, not the help of the browser
				if (open && this.active && this.actions.some((entry) => entry.tooltip)) {
					event.preventDefault();
					if (this.tipped?.item === this.active && this.tipped.pinned) {
						this.hideTooltip();
					} else {
						this.showTooltip(this.active, true);
					}
				}
				break;
			case 'Escape':
				if (this.tipped) {
					// the tooltip first, the list then
					event.preventDefault();
					event.stopPropagation();
					this.hideTooltip();
				} else if (!this.menu.hidden) {
					event.preventDefault();
					event.stopPropagation();
					if (this.freeText && this.text.value !== this.typed) {
						this.showText(this.typed);
					}
					this.close();
				}
				break;
			case 'Backspace':
				// in the empty field, removes the last chosen value
				if (this.text.value === '' && this.chosen.length) {
					event.preventDefault();
					this.remove(this.chosen[this.chosen.length - 1].id);
				}
				break;
			case 'Tab':
				this.close();
				break;
		}
	}

	/**
	 * Activates a row reached by Up or Down; in a search box its label goes into the text field,
	 * and no row brings the text typed back.
	 */
	private activateByKey(item: HTMLElement | null): void {
		this.activate(item, true);
		this.keyed = !!item;
		if (this.freeText) {
			const suggestion = item ? this.suggestions[Number(item.dataset.index)] : undefined;
			this.showText(suggestion ? suggestion.label : this.typed);
		}
	}

	/**
	 * Shows a text in the text field of a search box, which the input holds then, without asking
	 * for suggestions.
	 */
	private showText(text: string): void {
		this.text.value = text;
		this.input.value = text;
	}

	/**
	 * Chooses a suggestion: a single autocomplete takes it instead of its value, a multiple one
	 * adds it, one only reporting choices tells it and is empty again, and a search box takes its
	 * label as its text.
	 */
	choose(index: number): void {
		const suggestion = this.suggestions[index];
		if (!suggestion) {
			return;
		}
		const value = { id: suggestion.id, label: suggestion.label };
		if (this.freeText) {
			this.text.value = this.typed = String(suggestion.label ?? '');
		} else {
			if (this.pick) {
				this.picked = value;
			} else {
				this.chosen = this.multiple ? this.chosen.concat([value]) : [value];
			}
			this.text.value = '';
		}
		this.close();
		this.renderChosen();
		this.changed();
		if (!this.text.hidden) {
			this.text.focus();
		}
		this.input.dispatchEvent(new CustomEvent<AutocompleteValue>(CHOOSE_EVENT, {
			bubbles: true, detail: value }));
		this.options.onChoose?.(suggestion);
	}

	/**
	 * Sends the form of an input when one of its suggestions is chosen, as Enter in a field of the
	 * form does: see submitForm().
	 *
	 * @param input the input or its id
	 */
	static submitOnChoose(input: HTMLInputElement | string): void {
		const element = typeof input === 'string' ? document.getElementById(input) : input;
		if (!(element instanceof HTMLInputElement) || submittingOnChoose.has(element)) {
			return;
		}
		submittingOnChoose.add(element);
		element.addEventListener(CHOOSE_EVENT, () => submitForm(element));
	}

	/**
	 * Removes a chosen value, as the x of its chip does.
	 */
	remove(id: string | number): void {
		if (this.options.disabled) {
			return;
		}
		const before = this.chosen.length;
		this.chosen = this.chosen.filter((value) => String(value.id) !== String(id));
		if (this.chosen.length === before) {
			return;
		}
		this.renderChosen();
		this.changed();
		this.text.focus();
	}

	private changed(): void {
		this.told = this.input.value;
		this.input.dispatchEvent(new Event('input', { bubbles: true }));
		this.input.dispatchEvent(new Event('change', { bubbles: true }));
	}
}
