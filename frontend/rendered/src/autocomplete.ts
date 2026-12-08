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
 * The auto-completes whose markup a server writes (contract/autocomplete.json), each in a wrapper with
 * data-antilia-autocomplete: its <input>, which the form sends; the field, with a chip for each choice and the box to
 * type in, which has no name; the list, empty and hidden, with its status; and in a <template> the parts this module
 * copies: an option, the mark of a match and a chip. As the user types, this module asks the server for the choices
 * that match at the URL of the wrapper's data-url, which the adapter makes, once the user stops for a moment, stops the
 * request of what was typed before, shows the choices in the list, under the field or above it, the parts of their
 * labels that match the words typed marked, and moves the active one by the keys and the pointer. An answer that is no
 * list of choices shows none, and the list shows at most as many as the wrapper's data-max says. A choice becomes a
 * chip, and goes into the <input>, which sends its input and change events as the browser's own would, so a form and
 * the server take it as from any field; the box's own events go no further than this module. Chips are auto-completes
 * of several whose choices the server wrote into the template, data-written, each the text of an <li>: this module
 * searches them itself, as the user types, or shows all of them by ArrowDown in the empty box; with data-free, what was
 * typed is the first choice, and Enter or a comma takes it. An auto-complete of several takes no more than
 * data-max-values. The <input> is kept out of sight and out of the keyboard's way, and a <label> that names it gives
 * the box its name and the focus.
 *
 * Optional: rows of data-antilia-field, actions and their tooltips, find bars (data-pick), search boxes (data-text)
 * and data-submit.
 *
 * It writes no markup: it sets attributes and classes, text with textContent, the labels of the choices among them,
 * the list's place through the CSSOM, and copies the template's parts. A MutationObserver on each auto-complete
 * restores, idempotently, what an update takes away: the list open, its choices and its active one, what was typed,
 * and its place. A change the server refuses leaves the auto-complete as the server last took it. Without script, the
 * auto-completes are their <input>s.
 */

import type { Adapter, Unsubscribe } from './adapter.js';
import { noServer } from './adapter.js';
import {
	CHIP,
	CHIP_REMOVE,
	CHIP_TEXT,
	type Changes,
	PAGE,
	changed,
	chipped,
	copied,
	fill,
	fold,
	follow,
	marked,
	named,
	place,
	set,
	settled,
	shown,
	stepped,
	style,
	viewOf
} from './shared/listbox.js';

/** The attribute of an auto-complete's wrapper. */
const HOST = 'data-antilia-autocomplete';

/** The attribute of the wrapper that holds the URL of the resource that answers with the choices. */
const URL_ATTRIBUTE = 'data-url';

/**
 * The flag of the wrapper whose choices the server wrote into the page, in its template, as chips have them: each the
 * text of an <li>, both its key and its label; and the flag of one that takes what was typed too.
 */
const WRITTEN = 'data-written';
const FREE = 'data-free';

/** The attribute of the wrapper that holds the most choices it takes. */
const MAX_VALUES = 'data-max-values';

/** The attribute of the wrapper that holds the fewest characters typed the choices are asked for from. */
const MIN_LENGTH = 'data-min-length';

/** The attribute of the wrapper that holds the most choices the list shows. */
const MAX = 'data-max';

/** The attributes of the wrapper that hold the texts of the empty box, of the search and of no match. */
const PLACEHOLDER = 'data-placeholder';
const SEARCHING = 'data-searching';
const NO_MATCH = 'data-no-match';

/** The attribute of the wrapper that holds the label of a chip's x, `{0}` standing for the chip's text. */
const REMOVE = 'data-remove';

/** The flag of the wrapper of an auto-complete of several choices. */
const MULTIPLE = 'data-multiple';

/** The flag of the wrapper whose list marks the parts of the labels that match what was typed. */
const HIGHLIGHT = 'data-highlight';

const FIND_BAR = 'data-pick';
const SEARCH_BOX = 'data-text';
const SUBMIT = 'data-submit';

const FIELD_ATTRIBUTE = 'data-antilia-field';
const LABEL_FIELD = '@label';
const LABEL_MATCH_FIELD = '@labelMatch';

const MAX_FIELDS = 32;
const MAX_FIELD = 1000;

const CONTENT = 'antilia-autocomplete-content';

const ACTION = 'antilia-autocomplete-action';
const ACTION_NAME = 'data-action';
const ACTION_LABEL = 'data-label';

const TOOLTIP = 'antilia-autocomplete-tooltip';
const TOOLTIP_BELOW = 'antilia-autocomplete-tooltip-below';

const TOOLTIP_GAP = 6;

const ACTION_EVENT = 'action';
const ACTION_DOM_EVENT = 'antilia-autocomplete-action';
const CHOOSE_EVENT = 'antilia-autocomplete-choose';

/** The class of the wrapper while its list is open. */
const OPEN = 'antilia-autocomplete-open';

/** The class of the <input> kept out of sight. */
const NATIVE = 'antilia-autocomplete-native';

/** The class of the field. */
const FIELD = 'antilia-autocomplete-field';

/** The class of the chips' box. */
const CHIPS = 'antilia-autocomplete-chips';

/** The class of the box to type in. */
const TEXT = 'antilia-autocomplete-text';

/** The class of the list's box. */
const MENU = 'antilia-autocomplete-menu';

/** The class of the listbox. */
const LIST = 'antilia-autocomplete-list';

/** The class of the status, which says that it searches or found nothing. */
const STATUS = 'antilia-autocomplete-status';

/** The list of the choices the server wrote, in the template. */
const SUGGESTIONS = 'ul[data-suggestions]';

/** The options of the listbox, each with its index among the choices. */
const OPTIONS = '[role="option"][data-index]';

/** The parts of the template, in its order. */
const PART_OPTION = 0;
const PART_MARK = 1;
const PART_CHIP = 2;

/** The milliseconds the user stops typing for before the choices are asked for. */
const DELAY = 200;

/** The milliseconds an answer takes before the status says that it searches. */
const SLOW = 300;

/** The most characters of what was typed the resource takes. */
const MAX_TERM = 200;

/** The choices the list shows when the wrapper says no number, and the most it shows whatever it says. */
const DEFAULT_MAX = 20;
const MOST = 1000;

/** The attributes an update may change that this module sets or reads. */
const WATCHED = [
	'hidden',
	'class',
	'style',
	'title',
	'value',
	'tabindex',
	'disabled',
	'placeholder',
	'aria-hidden',
	'aria-label',
	'aria-labelledby',
	'aria-expanded',
	'aria-selected',
	'aria-activedescendant',
	'data-id',
	'data-index',
	'id',
	HOST
];

/** A timer this module set, if any. */
type Timer = ReturnType<typeof setTimeout> | undefined;

/** A choice: its key, its label and the fields its row shows. */
interface Choice {
	id: string;
	label: string;
	fields?: Readonly<Record<string, string>>;
}

/** The tooltip shown: its choice, its action, and whether it is kept. */
interface Tipped {
	at: number;
	action: string;
	pinned: boolean;
}

/** The parts of an auto-complete. */
interface Parts {
	input: HTMLInputElement;
	field: HTMLElement;
	chips: HTMLElement;
	text: HTMLInputElement;
	menu: HTMLElement;
	list: HTMLElement;
	status: HTMLElement | null;
	tooltip: HTMLElement | null;
	template: HTMLTemplateElement | null;
}

/** What this module keeps of an auto-complete. */
interface Memory extends Changes {
	/** Whether its list is open. */
	open: boolean;
	/** The index of the active choice, or -1. */
	active: number;
	/** The choices the list shows, and what was typed they match. */
	choices: Choice[];
	term: string;
	/** What the box to type in holds. */
	text: string;
	/** What the status says. */
	status: 'none' | 'searching' | 'empty';
	/** The number of the last search: an answer to another is dropped. */
	sequence: number;
	/** The timers of the search to come and of the status that says it searches. */
	timer: Timer;
	slow: Timer;
	/** The search on its way, which a new one stops. */
	controller: AbortController | null;
	/** The value of the <input> as the server wrote it, and its chips. */
	renderedValue: string | null;
	rendered: Choice[];
	tipped: Tipped | null;
	/** Of a search box: the text typed, the text last told, and whether a key reached the active choice. */
	typed: string;
	told: string;
	keyed: boolean;
}

/** What this module keeps of the auto-completes of a page. */
interface Autocompletes {
	/** What it keeps of each, by the id of its element, or by the element without one. */
	memories: Map<string | HTMLElement, Memory>;
	/** The auto-complete whose list is open, if any: one at a time. */
	current: HTMLElement | null;
	/** The server's adapter, which makes the URLs of the searches. */
	adapter: Adapter;
}

/** What this module keeps of the auto-completes, by their pages. */
const pages = new WeakMap<Document, Autocompletes>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The listboxes this module drew, each with what it drew; and the tooltips. */
const drawn = new WeakMap<HTMLElement, string>();
const tips = new WeakMap<HTMLElement, string>();

/** What this module keeps of the auto-completes of the element's page. */
function stateOf(element: Element): Autocompletes {
	const page = element.ownerDocument;
	let state = pages.get(page);
	if (!state) {
		state = { memories: new Map(), current: null, adapter: noServer };
		pages.set(page, state);
	}
	return state;
}

function keyOf(host: HTMLElement): string | HTMLElement {
	return host.id || host;
}

/** The auto-complete kept by `key`, if it is in `page`. */
function hostBy(page: Document, key: string | HTMLElement): HTMLElement | null {
	if (typeof key !== 'string') {
		return key.isConnected ? key : null;
	}
	const host = page.getElementById(key);
	return host?.hasAttribute(HOST) ? host : null;
}

/** The auto-complete `element` is in, if any. */
function hostOf(element: Element | null): HTMLElement | null {
	return element?.closest<HTMLElement>(`[${HOST}]`) ?? null;
}

function partsOf(host: HTMLElement): Parts | null {
	const input = host.querySelector<HTMLInputElement>(`:scope > input.${NATIVE}`);
	const field = host.querySelector<HTMLElement>(`:scope > .${FIELD}`);
	const chips = field?.querySelector<HTMLElement>(`:scope > .${CHIPS}`) ?? null;
	const text = field?.querySelector<HTMLInputElement>(`:scope > input.${TEXT}`) ?? null;
	const menu = host.querySelector<HTMLElement>(`:scope > .${MENU}`);
	const list = menu?.querySelector<HTMLElement>(`.${LIST}`) ?? null;
	if (!input || !field || !chips || !text || !menu || !list) {
		return null;
	}
	return {
		input,
		field,
		chips,
		text,
		menu,
		list,
		status: menu.querySelector<HTMLElement>(`:scope > .${STATUS}`),
		tooltip: menu.querySelector<HTMLElement>(`:scope > .${TOOLTIP}[role="tooltip"]`),
		template: host.querySelector<HTMLTemplateElement>(':scope > template')
	};
}

function memoryOf(host: HTMLElement): Memory {
	const key = keyOf(host);
	const { memories } = stateOf(host);
	let memory = memories.get(key);
	if (!memory) {
		const parts = partsOf(host);
		memory = {
			open: false,
			active: -1,
			choices: [],
			term: '',
			text: parts?.text.value ?? '',
			status: 'none',
			sequence: 0,
			timer: undefined,
			slow: undefined,
			controller: null,
			renderedValue: null,
			rendered: [],
			tipped: null,
			typed: '',
			told: '',
			keyed: false,
			accepted: parts ? values(host, parts) : [],
			pending: 0,
			refused: false
		};
		memories.set(key, memory);
	}
	return memory;
}

/** The choices the chips of the auto-complete show, in their order. */
function chosen(parts: Parts): Choice[] {
	const choices: Choice[] = [];
	for (const chip of parts.chips.children) {
		const id = chip.classList.contains(CHIP) ? (chip.getAttribute('data-id') ?? '') : '';
		if (id !== '') {
			choices.push({ id, label: chip.querySelector(`.${CHIP_TEXT}`)?.textContent ?? '' });
		}
	}
	return choices;
}

/** The values a change sends: each choice as JSON, or a search box's text. */
function values(host: HTMLElement, parts: Parts): string[] {
	if (host.hasAttribute(SEARCH_BOX)) {
		return [parts.input.value];
	}
	return chosen(parts).map((choice) => JSON.stringify([choice.id, choice.label]));
}

/** The choices of `values`. */
function choicesOf(values: string[]): Choice[] {
	const choices: Choice[] = [];
	for (const value of values) {
		const parsed: unknown = JSON.parse(value);
		if (Array.isArray(parsed) && typeof parsed[0] === 'string' && typeof parsed[1] === 'string') {
			choices.push({ id: parsed[0], label: parsed[1] });
		}
	}
	return choices;
}

function same(one: Choice[], other: Choice[]): boolean {
	return (
		one.length === other.length &&
		one.every((choice, at) => choice.id === other[at].id && choice.label === other[at].label)
	);
}

/** Shows `choices` as the chips of the auto-complete, keeping those it shows already. */
function drawChips(host: HTMLElement, parts: Parts, choices: Choice[]): void {
	if (same(chosen(parts), choices)) {
		return;
	}
	const kept = new Map<string, Element>();
	for (const chip of parts.chips.children) {
		const id = chip.getAttribute('data-id');
		if (id !== null && !kept.has(id)) {
			kept.set(id, chip);
		}
	}
	const remove = host.getAttribute(REMOVE) ?? '';
	const chips: Element[] = [];
	for (const choice of choices) {
		const old = kept.get(choice.id);
		const chip = old && old.querySelector(`.${CHIP_TEXT}`)?.textContent === choice.label ? old : copied(parts.template, PART_CHIP);
		if (!chip) {
			return;
		}
		if (chip !== old) {
			chip.setAttribute('data-id', choice.id);
			chipped(chip as HTMLElement, choice.label, remove);
		}
		chips.push(chip);
	}
	parts.chips.replaceChildren(...chips);
}

/**
 * Writes `choices` into the <input>, as a JSON array of their keys and labels, or of their keys alone for choices the
 * server wrote, whose keys are their labels; nothing for none.
 */
function write(host: HTMLElement, parts: Parts, choices: Choice[]): void {
	const value =
		choices.length === 0
			? ''
			: JSON.stringify(
					host.hasAttribute(WRITTEN) ? choices.map(({ id }) => id) : choices.map(({ id, label }) => ({ id, label }))
				);
	if (parts.input.value !== value) {
		parts.input.value = value;
	}
}

/** What was typed as the resource takes it: without control characters, trimmed, and at most MAX_TERM characters. */
function termOf(text: string): string {
	return Array.from(text.replace(/\p{Cc}/gu, '').trim())
		.slice(0, MAX_TERM)
		.join('');
}

/** The number of characters of `text`. */
function length(text: string): number {
	return Array.from(text).length;
}

/** The fewest characters typed that search: data-min-length, else 0 for written choices and 1 for a resource. */
function minLength(host: HTMLElement): number {
	const said = host.getAttribute(MIN_LENGTH)?.trim() ?? '';
	const min = said === '' ? Number.NaN : Number(said);
	return Number.isInteger(min) && min >= 0 ? min : host.hasAttribute(WRITTEN) ? 0 : 1;
}

/** Whether the auto-complete holds as many choices as it takes. */
function full(host: HTMLElement, parts: Parts): boolean {
	const most = Number(host.getAttribute(MAX_VALUES));
	return host.hasAttribute(MULTIPLE) && Number.isInteger(most) && most > 0 && chosen(parts).length >= most;
}

function maxOf(host: HTMLElement): number {
	const max = Number(host.getAttribute(MAX));
	return Number.isInteger(max) && max > 0 ? Math.min(max, MOST) : DEFAULT_MAX;
}

/** The choices of an answer, at most `max`, each once: null when it is no list. */
function parsed(data: unknown, max: number): Choice[] | null {
	if (!Array.isArray(data)) {
		return null;
	}
	const choices: Choice[] = [];
	for (const each of data) {
		if (choices.length >= max) {
			break;
		}
		if (typeof each !== 'object' || each === null) {
			continue;
		}
		const { id, label, fields } = each as Record<string, unknown>;
		const key = typeof id === 'number' && Number.isFinite(id) ? String(id) : id;
		if (typeof key !== 'string' || key === '' || typeof label !== 'string') {
			continue;
		}
		if (!choices.some((choice) => choice.id === key)) {
			const texts = textsOf(fields);
			choices.push(texts ? { id: key, label, fields: texts } : { id: key, label });
		}
	}
	return choices;
}

/** The fields of an answer's choice, at most MAX_FIELDS, each cut to MAX_FIELD. */
function textsOf(fields: unknown): Record<string, string> | null {
	if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) {
		return null;
	}
	const texts = Object.create(null) as Record<string, string>;
	let count = 0;
	for (const [name, value] of Object.entries(fields)) {
		if (count >= MAX_FIELDS) {
			break;
		}
		const text = typeof value === 'number' && Number.isFinite(value) ? String(value) : value;
		if (typeof text === 'string') {
			texts[name] = text.length > MAX_FIELD ? Array.from(text).slice(0, MAX_FIELD).join('') : text;
			count += 1;
		}
	}
	return count > 0 ? texts : null;
}

/** The URL that asks the server for the choices of `term` that the auto-complete shows; null when it has none. */
function urlOf(host: HTMLElement, term: string): string | null {
	return stateOf(host).adapter.resourceUrl(host.getAttribute(URL_ATTRIBUTE) ?? '', { term });
}

/** Folds each character of `text` alone, as fold does, so that a match is found where it is in the label. */
function folded(text: string): string {
	return Array.from(text, fold).join('');
}

/** Where the words `words`, folded, are in `label`: the ranges of its characters, apart and in order. */
function ranges(label: string, words: string[]): [number, number][] {
	if (words.length === 0) {
		return [];
	}
	let text = '';
	const starts: number[] = [];
	const ends: number[] = [];
	let at = 0;
	for (const char of label) {
		const piece = fold(char);
		const end = at + char.length;
		if (piece === '' && ends.length > 0) {
			// A mark that folds to nothing, as an accent apart, goes with the character before it.
			ends[ends.length - 1] = end;
		}
		for (let unit = 0; unit < piece.length; unit += 1) {
			starts.push(at);
			ends.push(end);
		}
		text += piece;
		at = end;
	}
	const found: [number, number][] = [];
	for (const word of words) {
		for (let from = text.indexOf(word); from >= 0; from = text.indexOf(word, from + word.length)) {
			found.push([starts[from], ends[from + word.length - 1]]);
		}
	}
	found.sort((one, other) => one[0] - other[0] || one[1] - other[1]);
	const merged: [number, number][] = [];
	for (const range of found) {
		const last = merged[merged.length - 1];
		if (last && range[0] <= last[1]) {
			last[1] = Math.max(last[1], range[1]);
		} else {
			merged.push([range[0], range[1]]);
		}
	}
	return merged;
}

/** The nodes of `label`, the parts of it where `words` are in copies of the template's mark. */
function highlighted(page: Document, template: HTMLTemplateElement | null, label: string, words: string[]): Node[] {
	const nodes: Node[] = [];
	let at = 0;
	for (const [start, end] of ranges(label, words)) {
		if (start > at) {
			nodes.push(page.createTextNode(label.slice(at, start)));
		}
		const mark = copied(template, PART_MARK);
		if (mark) {
			mark.textContent = label.slice(start, end);
			nodes.push(mark);
		} else {
			nodes.push(page.createTextNode(label.slice(start, end)));
		}
		at = end;
	}
	if (at < label.length || nodes.length === 0) {
		nodes.push(page.createTextNode(label.slice(at)));
	}
	return nodes;
}

/** The texts of the choices the server wrote into the template of the auto-complete, each once. */
function suggestionsOf(parts: Parts): string[] {
	const list = parts.template?.content.querySelector(SUGGESTIONS);
	const texts = new Set<string>();
	for (const item of list?.children ?? []) {
		texts.add(item.textContent ?? '');
	}
	texts.delete('');
	return [...texts];
}

/**
 * The choices the server wrote that have the words of `term`, regardless of case and accents, in their order, none of
 * those chosen, at most as many as the list shows; what was typed first, if it takes it and it is none of them.
 */
function found(host: HTMLElement, parts: Parts, term: string): Choice[] {
	const words = folded(term).split(/\s+/).filter((word) => word !== '');
	const taken = new Set(chosen(parts).map((choice) => choice.id));
	const choices: Choice[] = [];
	for (const text of suggestionsOf(parts)) {
		const label = folded(text);
		if (!taken.has(text) && words.every((word) => label.includes(word))) {
			choices.push({ id: text, label: text });
		}
	}
	if (host.hasAttribute(FREE) && term !== '' && !taken.has(term) && !choices.some((choice) => choice.id === term)) {
		choices.unshift({ id: term, label: term });
	}
	return choices.slice(0, maxOf(host));
}

/** Shows the choices the server wrote that match `term`, at once: the list closes when there are none to show. */
function searchWritten(host: HTMLElement, parts: Parts, term: string): void {
	const memory = memoryOf(host);
	if (full(host, parts)) {
		close(host, false);
		return;
	}
	memory.choices = found(host, parts, term);
	memory.term = term;
	memory.active = memory.choices.length > 0 ? 0 : -1;
	if (memory.choices.length === 0 && term === '') {
		close(host, false);
		return;
	}
	memory.status = memory.choices.length > 0 ? 'none' : 'empty';
	opened(host);
}

/** The listbox's options. */
function items(parts: Parts): HTMLElement[] {
	return Array.from(parts.list.querySelectorAll<HTMLElement>(OPTIONS));
}

function wordsOf(host: HTMLElement, memory: Memory): string[] {
	return host.hasAttribute(HIGHLIGHT) ? folded(memory.term).split(/\s+/).filter((word) => word !== '') : [];
}

/** Puts the texts of `choice` in place of the field elements of `copy`, joined into one text node. */
function fillFields(page: Document, template: HTMLTemplateElement | null, copy: Element, choice: Choice,
	words: string[]): void {
	for (const field of Array.from(copy.querySelectorAll(`[${FIELD_ATTRIBUTE}]`))) {
		const name = field.getAttribute(FIELD_ATTRIBUTE) ?? '';
		const fields = choice.fields;
		if (name === LABEL_FIELD) {
			field.replaceWith(page.createTextNode(choice.label));
		} else if (name === LABEL_MATCH_FIELD) {
			field.replaceWith(...highlighted(page, template, choice.label, words));
		} else {
			field.replaceWith(page.createTextNode(fields && Object.hasOwn(fields, name) ? fields[name] : ''));
		}
	}
	copy.normalize();
}

function labelActions(item: Element, label: string): void {
	for (const button of Array.from(item.querySelectorAll(`.${ACTION}[${ACTION_LABEL}]`))) {
		const said = fill(button.getAttribute(ACTION_LABEL) ?? '', label);
		button.removeAttribute(ACTION_LABEL);
		button.setAttribute('aria-label', said);
		button.setAttribute('title', said);
	}
}

/** Shows the choices the module keeps in the listbox, unless it shows them already; a redraw hides the tooltip. */
function drawList(host: HTMLElement, parts: Parts, memory: Memory): void {
	const words = wordsOf(host, memory);
	const key = JSON.stringify([words, memory.choices]);
	const { list } = parts;
	if (drawn.get(list) === key && list.childElementCount === memory.choices.length) {
		return;
	}
	const page = host.ownerDocument;
	const base = list.id.replace(/-list$/, '');
	const options: HTMLElement[] = [];
	for (const [at, choice] of memory.choices.entries()) {
		const item = copied(parts.template, PART_OPTION);
		if (!item) {
			return;
		}
		item.id = `${base}-option-${at}`;
		item.setAttribute('data-index', String(at));
		item.setAttribute('data-id', choice.id);
		item.setAttribute('aria-selected', 'false');
		if (item.querySelector(`[${FIELD_ATTRIBUTE}]`)) {
			fillFields(page, parts.template, item, choice, words);
		} else {
			(item.querySelector(`:scope > .${CONTENT}`) ?? item).append(...highlighted(page, parts.template, choice.label,
				words));
		}
		labelActions(item, choice.label);
		options.push(item);
	}
	list.replaceChildren(...options);
	drawn.set(list, key);
	memory.tipped = null;
}

function tipOf(parts: Parts, name: string): Element | null {
	for (const each of parts.template?.content.children ?? []) {
		if (name !== '' && each.classList.contains(TOOLTIP) && each.getAttribute(ACTION_NAME) === name) {
			return each;
		}
	}
	return null;
}

function firstTip(parts: Parts, item: Element | undefined): string | null {
	for (const button of item?.querySelectorAll(`.${ACTION}[${ACTION_NAME}]`) ?? []) {
		const name = button.getAttribute(ACTION_NAME) ?? '';
		if (tipOf(parts, name)) {
			return name;
		}
	}
	return null;
}

/** Puts the tooltip right of the list's box, else left of it, else below `item`. */
function placeTip(menu: HTMLElement, tooltip: HTMLElement, item: HTMLElement): void {
	if (tooltip.classList.contains(TOOLTIP_BELOW)) {
		tooltip.classList.remove(TOOLTIP_BELOW);
	}
	const box = menu.getBoundingClientRect();
	const row = item.getBoundingClientRect();
	const width = tooltip.offsetWidth;
	const after = box.right + TOOLTIP_GAP + width <= menu.ownerDocument.documentElement.clientWidth;
	const before = !after && box.left - TOOLTIP_GAP - width >= 0;
	const beside = `${box.width + TOOLTIP_GAP}px`;
	style(tooltip, 'left', after ? beside : null);
	style(tooltip, 'right', before ? beside : null);
	style(tooltip, 'top', `${after || before ? Math.max(0, row.top - box.top) : row.bottom - box.top + TOOLTIP_GAP}px`);
	if (!after && !before) {
		tooltip.classList.add(TOOLTIP_BELOW);
	}
}

function hideTip(tooltip: HTMLElement): void {
	if (!tooltip.hidden) {
		tooltip.hidden = true;
	}
	if (tooltip.hasChildNodes()) {
		tooltip.replaceChildren();
	}
	tips.delete(tooltip);
	for (const name of ['left', 'right', 'top']) {
		style(tooltip, name, null);
	}
	if (tooltip.classList.contains(TOOLTIP_BELOW)) {
		tooltip.classList.remove(TOOLTIP_BELOW);
	}
}

/** Shows the kept tooltip beside its row while the list is open, else hides it. */
function drawTip(host: HTMLElement, parts: Parts, memory: Memory, options: HTMLElement[], open: boolean): void {
	const { tooltip } = parts;
	if (!tooltip) {
		memory.tipped = null;
		return;
	}
	const tipped = memory.tipped;
	const item = tipped && open ? options[tipped.at] : undefined;
	const choice = tipped ? memory.choices[tipped.at] : undefined;
	const template = tipped ? tipOf(parts, tipped.action) : null;
	const shown = tipped && item && choice && template ? item : null;
	for (const each of options) {
		set(each, 'aria-describedby', each === shown && tooltip.id !== '' ? tooltip.id : null);
	}
	if (!tipped || !shown || !choice || !template) {
		memory.tipped = null;
		hideTip(tooltip);
		return;
	}
	const words = wordsOf(host, memory);
	const key = JSON.stringify([tipped.action, choice, words]);
	if (tips.get(tooltip) !== key) {
		const page = host.ownerDocument;
		const copy = page.importNode(template, true);
		fillFields(page, parts.template, copy, choice, words);
		tooltip.replaceChildren(...Array.from(copy.childNodes));
		tips.set(tooltip, key);
	}
	if (tooltip.hidden) {
		tooltip.hidden = false;
	}
	placeTip(parts.menu, tooltip, shown);
}

/** A kept tooltip follows the choice made active; another hides. */
function follows(memory: Memory, at: number): void {
	const tipped = memory.tipped;
	if (tipped && at >= 0 && tipped.at !== at) {
		memory.tipped = tipped.pinned ? { ...tipped, at } : null;
	}
}

/** Shows the auto-complete as this module keeps it: its chips, what was typed, its list open or closed, and placed. */
function restore(host: HTMLElement): void {
	const parts = partsOf(host);
	if (!parts) {
		return;
	}
	const memory = memoryOf(host);
	const { input, text, menu, list, status } = parts;
	if (memory.renderedValue !== input.defaultValue) {
		// The server wrote the auto-complete: its chips are those it took, and those a form reset gives back.
		memory.renderedValue = input.defaultValue;
		memory.rendered = chosen(parts);
		if (host.hasAttribute(SEARCH_BOX)) {
			memory.text = memory.typed = memory.told = input.defaultValue;
			input.value = memory.text;
		}
		if (memory.pending === 0) {
			memory.accepted = values(host, parts);
		}
	}
	set(input, 'tabindex', '-1');
	set(input, 'aria-hidden', 'true');
	named(Array.from(input.labels ?? []), host, [text, list]);
	const choices = chosen(parts);
	const hidden = !host.hasAttribute(MULTIPLE) && choices.length > 0;
	if (text.hidden !== hidden) {
		text.hidden = hidden;
	}
	set(text, 'placeholder', choices.length > 0 ? '' : (host.getAttribute(PLACEHOLDER) ?? ''));
	if (hidden && memory.text !== '') {
		memory.text = '';
	}
	if (text.value !== memory.text) {
		text.value = memory.text;
	}
	if (host.hasAttribute(SEARCH_BOX) && input.value !== memory.text) {
		input.value = memory.text;
	}
	const open = memory.open && !text.disabled && !hidden && host.isConnected;
	if (!open && memory.open) {
		memory.open = false;
		const state = stateOf(host);
		if (state.current === host) {
			state.current = null;
		}
	}
	if (host.classList.contains(OPEN) !== open) {
		host.classList.toggle(OPEN, open);
	}
	set(text, 'aria-expanded', open ? 'true' : 'false');
	if (open) {
		drawList(host, parts, memory);
	}
	if (status) {
		const says =
			!open || memory.status === 'none'
				? null
				: (host.getAttribute(memory.status === 'searching' ? SEARCHING : NO_MATCH) ?? '');
		if (says !== null && status.textContent !== says) {
			status.textContent = says;
		}
		if (status.hidden !== (says === null)) {
			status.hidden = says === null;
		}
	}
	shown(parts.field, menu, list, open);
	const options = items(parts);
	const active = open && memory.active >= 0 ? (options[memory.active] ?? null) : null;
	marked(host, options, active);
	for (const item of options) {
		set(item, 'aria-selected', item === active ? 'true' : 'false');
	}
	set(text, 'aria-activedescendant', active?.id || null);
	drawTip(host, parts, memory, options, open);
	settled(host);
}

/** Stops the search to come or on its way, and the status that says it searches. */
function cancel(memory: Memory): void {
	clearTimeout(memory.timer);
	clearTimeout(memory.slow);
	memory.timer = undefined;
	memory.slow = undefined;
	memory.controller?.abort();
	memory.controller = null;
	memory.sequence += 1;
}

/** Opens the list of the auto-complete, while the focus is in its box, and shows it as the module keeps it. */
function opened(host: HTMLElement): void {
	const parts = partsOf(host);
	if (!parts) {
		return;
	}
	const memory = memoryOf(host);
	const state = stateOf(host);
	if (host.ownerDocument.activeElement === parts.text && !parts.text.disabled && !parts.text.hidden) {
		if (state.current && state.current !== host) {
			close(state.current, false);
		}
		memory.open = true;
		state.current = host;
	}
	restore(host);
	if (memory.open && memory.active >= 0) {
		items(parts)[memory.active]?.scrollIntoView({ block: 'nearest' });
	}
}

/** Closes the list of the auto-complete, stopping its search, and gives the focus back to its field if `focus`. */
function close(host: HTMLElement, focus: boolean): void {
	const memory = memoryOf(host);
	cancel(memory);
	memory.open = false;
	memory.active = -1;
	memory.status = 'none';
	memory.tipped = null;
	memory.keyed = false;
	const state = stateOf(host);
	if (state.current === host) {
		state.current = null;
	}
	restore(host);
	const parts = focus ? partsOf(host) : null;
	if (parts) {
		focusField(parts);
	}
}

/** Gives the focus to the box to type in, or, while it is hidden, to the x of the chip. */
function focusField(parts: Parts): void {
	if (parts.text.disabled) {
		return;
	}
	if (!parts.text.hidden) {
		parts.text.focus({ preventScroll: true });
		return;
	}
	const xs = parts.chips.querySelectorAll<HTMLElement>(`.${CHIP_REMOVE}`);
	xs[xs.length - 1]?.focus({ preventScroll: true });
}

/** Asks for the choices that match `term`, the search before it stopped. */
function search(host: HTMLElement, term: string): void {
	const memory = memoryOf(host);
	const parts = partsOf(host);
	cancel(memory);
	if (memory.tipped) {
		memory.tipped = null;
		restore(host);
	}
	if (parts && !parts.text.disabled && host.hasAttribute(WRITTEN)) {
		searchWritten(host, parts, term);
		return;
	}
	const url = urlOf(host, term);
	if (!parts || parts.text.disabled || url === null) {
		return;
	}
	const key = keyOf(host);
	const page = host.ownerDocument;
	const sequence = memory.sequence;
	const controller = new AbortController();
	memory.controller = controller;
	const live = (): HTMLElement | null =>
		memory.sequence === sequence && pages.get(page)?.memories.get(key) === memory ? hostBy(page, key) : null;
	memory.slow = setTimeout(() => {
		memory.slow = undefined;
		const now = live();
		if (now) {
			memory.status = 'searching';
			opened(now);
		}
	}, SLOW);
	fetch(url, {
		signal: controller.signal,
		credentials: 'same-origin',
		cache: 'no-store',
		headers: { Accept: 'application/json' }
	})
		.then((response) => {
			const type = response.headers.get('Content-Type') ?? '';
			if (!response.ok || !/^application\/json\b/i.test(type)) {
				throw new Error(`the choices were not answered: ${response.status}`);
			}
			return response.json() as Promise<unknown>;
		})
		.then((data) => {
			const now = live();
			if (!now) {
				return;
			}
			const found = parsed(data, maxOf(now));
			if (found === null) {
				throw new Error('the choices are no list');
			}
			clearTimeout(memory.slow);
			memory.slow = undefined;
			memory.controller = null;
			const nowParts = partsOf(now);
			const taken = nowParts && now.hasAttribute(MULTIPLE) ? chosen(nowParts).map((choice) => choice.id) : [];
			memory.choices = found.filter((choice) => !taken.includes(choice.id));
			memory.term = term;
			// A search box has no active choice until a key reaches one.
			memory.active = memory.choices.length > 0 && !now.hasAttribute(SEARCH_BOX) ? 0 : -1;
			memory.keyed = false;
			memory.status = memory.choices.length > 0 ? 'none' : 'empty';
			opened(now);
		})
		.catch(() => {
			const now = live();
			if (!now) {
				return;
			}
			memory.choices = [];
			close(now, false);
		});
}

/** What was typed changed: the list closes when it is too short, else the choices are asked for once it rests. */
function typed(host: HTMLElement, parts: Parts): void {
	const memory = memoryOf(host);
	memory.text = parts.text.value;
	if (host.hasAttribute(SEARCH_BOX)) {
		memory.typed = memory.text;
		memory.keyed = false;
		if (parts.input.value !== memory.text) {
			parts.input.value = memory.text;
		}
		parts.input.dispatchEvent(new Event('input', { bubbles: true }));
	}
	const term = termOf(memory.text);
	if (length(term) < minLength(host)) {
		close(host, false);
		return;
	}
	if (host.hasAttribute(WRITTEN)) {
		search(host, term);
		return;
	}
	cancel(memory);
	const page = host.ownerDocument;
	memory.timer = setTimeout(() => {
		memory.timer = undefined;
		const now = hostBy(page, keyOf(host));
		if (now && pages.get(page)?.memories.get(keyOf(now)) === memory) {
			search(now, term);
		}
	}, DELAY);
}

/** Makes the choice at `at` active; a search box shows its label, or the text typed for none. */
function activate(host: HTMLElement, parts: Parts, at: number): void {
	const memory = memoryOf(host);
	memory.active = at;
	follows(memory, at);
	if (host.hasAttribute(SEARCH_BOX)) {
		memory.keyed = at >= 0;
		memory.text = memory.choices[at]?.label ?? memory.typed;
	}
	restore(host);
	items(parts)[at]?.scrollIntoView({ block: 'nearest' });
}

/** Moves the active choice by `by`, or to the first or the last. */
function move(host: HTMLElement, parts: Parts, by: number | 'first' | 'last'): void {
	const memory = memoryOf(host);
	const count = memory.choices.length;
	if (count > 0) {
		activate(host, parts, stepped(count, memory.active, by));
	}
}

/** Chooses the choice at `at` of the list. */
function choose(host: HTMLElement, parts: Parts, at: number): void {
	const choice = memoryOf(host).choices[at];
	if (choice) {
		take(host, parts, choice);
	}
}

/** Chooses what was typed, if anything, as chips that take it do. */
function takeTyped(host: HTMLElement, parts: Parts): void {
	const term = termOf(parts.text.value);
	if (term !== '') {
		take(host, parts, { id: term, label: term });
	}
}

/** Tells the <input> of the choice, and sends the form with data-submit. */
function chose(host: HTMLElement, parts: Parts, choice: Choice): void {
	parts.input.dispatchEvent(new CustomEvent(CHOOSE_EVENT, {
		bubbles: true,
		detail: { id: choice.id, label: choice.label }
	}));
	if (host.hasAttribute(SUBMIT)) {
		submit(parts.input);
	}
}

/** Sends the form as Enter does: by its first submit button unless disabled, else requestSubmit(). */
function submit(input: HTMLInputElement): void {
	const form = input.form ?? input.closest('form');
	if (!form) {
		return;
	}
	const button = Array.from(form.elements).find((field) =>
		field.localName === 'button'
			? (field as HTMLButtonElement).type === 'submit'
			: field.localName === 'input' && ['submit', 'image'].includes((field as HTMLInputElement).type)
	) as HTMLButtonElement | HTMLInputElement | undefined;
	if (!button) {
		form.requestSubmit();
	} else if (!button.disabled) {
		button.click();
	}
}

/** Tells the change of a search box's text, once. */
function tell(host: HTMLElement, parts: Parts): void {
	const memory = memoryOf(host);
	if (parts.input.value !== memory.told) {
		memory.told = parts.input.value;
		parts.input.dispatchEvent(new Event('change', { bubbles: true }));
	}
}

/** Takes `choice`; a find bar is empty again, a search box takes its label. */
function take(host: HTMLElement, parts: Parts, choice: Choice): void {
	const memory = memoryOf(host);
	if (parts.text.disabled) {
		return;
	}
	if (host.hasAttribute(SEARCH_BOX)) {
		memory.text = memory.typed = choice.label;
		close(host, false);
		memory.told = parts.input.value;
		changed(parts.input);
		focusField(parts);
		chose(host, parts, choice);
		return;
	}
	if (host.hasAttribute(FIND_BAR)) {
		memory.text = '';
		close(host, false);
		write(host, parts, [choice]);
		changed(parts.input);
		focusField(parts);
		chose(host, parts, choice);
		parts.input.value = '';
		return;
	}
	const multiple = host.hasAttribute(MULTIPLE);
	const before = chosen(parts);
	const after = multiple
		? before.some((each) => each.id === choice.id) || full(host, parts)
			? before
			: [...before, choice]
		: [choice];
	memory.text = '';
	close(host, false);
	drawChips(host, parts, after);
	write(host, parts, after);
	restore(host);
	const changes = !same(before, after);
	if (changes) {
		changed(parts.input);
	}
	focusField(parts);
	if (changes) {
		chose(host, parts, choice);
	}
}

/** The action button of an open list `target` is in, if any. */
function actionOf(target: EventTarget | null): { host: HTMLElement; parts: Parts; name: string; at: number } | null {
	const button = target instanceof Element ? target.closest(`.${ACTION}[${ACTION_NAME}]`) : null;
	const item = button?.closest<HTMLElement>(OPTIONS);
	const host = item ? hostOf(item) : null;
	const parts = host && partsOf(host);
	if (!button || !item || !host || !parts || !parts.list.contains(item) || !memoryOf(host).open) {
		return null;
	}
	return { host, parts, name: button.getAttribute(ACTION_NAME) ?? '', at: Number(item.getAttribute('data-index')) };
}

/** Toggles the tooltip of the action, or tells the server and the <input> of one without a tooltip. */
function act(host: HTMLElement, parts: Parts, name: string, at: number): void {
	const memory = memoryOf(host);
	const choice = memory.choices[at];
	if (!choice) {
		return;
	}
	if (tipOf(parts, name)) {
		const tipped = memory.tipped;
		memory.tipped =
			tipped?.at === at && tipped.action === name && tipped.pinned ? null : { at, action: name, pinned: true };
		restore(host);
		return;
	}
	stateOf(host).adapter.fire(host, ACTION_EVENT, { action: name, id: choice.id });
	parts.input.dispatchEvent(new CustomEvent(ACTION_DOM_EVENT, {
		bubbles: true,
		detail: { action: name, id: choice.id, label: choice.label }
	}));
}

/** Leaves out the choice of key `id`, as its chip's x. */
function leaveOut(host: HTMLElement, parts: Parts, id: string): void {
	if (parts.text.disabled) {
		return;
	}
	const before = chosen(parts);
	const after = before.filter((choice) => choice.id !== id);
	if (after.length === before.length) {
		return;
	}
	drawChips(host, parts, after);
	write(host, parts, after);
	restore(host);
	changed(parts.input);
	focusField(parts);
}

/** The keys of the box to type in. */
function textKey(event: KeyboardEvent, host: HTMLElement, parts: Parts): void {
	const memory = memoryOf(host);
	const open = memory.open;
	switch (event.key) {
		case 'ArrowDown':
			if (open) {
				move(host, parts, 1);
				break;
			}
			if (length(termOf(parts.text.value)) < minLength(host)) {
				return;
			}
			memory.text = parts.text.value;
			search(host, termOf(memory.text));
			break;
		case 'ArrowUp':
			if (!open) {
				return;
			}
			if (event.altKey) {
				close(host, false);
			} else if (host.hasAttribute(SEARCH_BOX) && memory.active <= 0) {
				// Above the first choice of a search box is the text typed.
				activate(host, parts, -1);
			} else {
				move(host, parts, -1);
			}
			break;
		case 'PageDown':
		case 'PageUp':
			if (!open) {
				return;
			}
			move(host, parts, event.key === 'PageDown' ? PAGE : -PAGE);
			break;
		case 'Enter':
			// While the list is open, Enter chooses, and sends no form; nor with what was typed into chips, which it
			// takes where they take it.
			if (open && memory.active >= 0 && (memory.keyed || !host.hasAttribute(SEARCH_BOX))) {
				choose(host, parts, memory.active);
				break;
			}
			if (host.hasAttribute(SEARCH_BOX)) {
				// Enter in a search box without a choice a key reached is the browser's.
				tell(host, parts);
				if (open) {
					close(host, false);
				}
				return;
			}
			if (host.hasAttribute(WRITTEN) && termOf(parts.text.value) !== '') {
				if (host.hasAttribute(FREE)) {
					takeTyped(host, parts);
				}
				break;
			}
			if (!open) {
				return;
			}
			break;
		case ',':
			// A comma ends a value typed into chips that take it, and goes into none.
			if (!host.hasAttribute(FREE)) {
				return;
			}
			takeTyped(host, parts);
			break;
		case 'F1': {
			// F1 toggles the tooltip of the active choice.
			const name = open && memory.active >= 0 ? firstTip(parts, items(parts)[memory.active]) : null;
			if (name === null) {
				return;
			}
			const tipped = memory.tipped;
			memory.tipped =
				tipped?.at === memory.active && tipped.pinned ? null : { at: memory.active, action: name, pinned: true };
			restore(host);
			break;
		}
		case 'Escape':
			// Escape hides the tooltip first, then closes the list, which closes no dialog around it.
			if (memory.tipped) {
				memory.tipped = null;
				restore(host);
				break;
			}
			if (!open) {
				return;
			}
			if (host.hasAttribute(SEARCH_BOX)) {
				memory.text = memory.typed;
			}
			close(host, false);
			break;
		case 'Tab':
			if (open) {
				close(host, false);
			}
			return;
		case 'Backspace': {
			const last = chosen(parts).at(-1);
			if (!host.hasAttribute(MULTIPLE) || parts.text.value !== '' || !last) {
				return;
			}
			leaveOut(host, parts, last.id);
			break;
		}
		default:
			return;
	}
	event.preventDefault();
}

/** The keys of the box to type in and of the chips' x. */
function onKeydown(event: KeyboardEvent): void {
	if (event.defaultPrevented || event.isComposing) {
		return;
	}
	const target = event.target instanceof Element ? event.target : null;
	const host = hostOf(target);
	const parts = host && partsOf(host);
	if (!host || !parts || !target || parts.text.disabled) {
		return;
	}
	if (target === parts.text) {
		textKey(event, host, parts);
		return;
	}
	const x = target.classList.contains(CHIP_REMOVE) && parts.chips.contains(target) ? target : null;
	const id = x?.closest(`.${CHIP}`)?.getAttribute('data-id');
	if (id && ['Enter', ' ', 'Backspace', 'Delete'].includes(event.key)) {
		event.preventDefault();
		leaveOut(host, parts, id);
	}
}

/**
 * The box to type in is this module's own: its input and change events are not the auto-complete's, so they go no
 * further than the document, where a server's client would send them as the auto-complete's events.
 */
function onTextEvent(event: Event): void {
	const target = event.target;
	const host = target instanceof HTMLInputElement && target.classList.contains(TEXT) ? hostOf(target) : null;
	const parts = host && partsOf(host);
	if (!host || !parts || target !== parts.text) {
		return;
	}
	event.stopPropagation();
	if (event.type === 'input') {
		typed(host, parts);
	} else if (host.hasAttribute(SEARCH_BOX)) {
		tell(host, parts);
	}
}

/** A click removes a chip, acts, chooses an option, or gives the box the focus. */
function onClick(event: MouseEvent): void {
	const action = actionOf(event.target);
	if (action) {
		event.preventDefault();
		act(action.host, action.parts, action.name, action.at);
		return;
	}
	const target = event.target instanceof Element ? event.target : null;
	const host = hostOf(target);
	const parts = host && partsOf(host);
	if (!host || !parts || !target) {
		return;
	}
	const x = target.closest(`.${CHIP_REMOVE}`);
	if (x && parts.chips.contains(x)) {
		event.preventDefault();
		const id = x.closest(`.${CHIP}`)?.getAttribute('data-id');
		if (id) {
			leaveOut(host, parts, id);
		}
		return;
	}
	const item = target.closest<HTMLElement>(OPTIONS);
	if (item && parts.list.contains(item)) {
		event.preventDefault();
		if (memoryOf(host).open) {
			choose(host, parts, Number(item.getAttribute('data-index')));
		}
		return;
	}
	if (parts.field.contains(target) && target !== parts.text) {
		focusField(parts);
	}
}

/** The focus stays in the box to type in while a choice is pressed. */
function onMouseDown(event: MouseEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	const host = hostOf(target);
	const parts = host && partsOf(host);
	if (parts && target && parts.menu.contains(target)) {
		event.preventDefault();
	}
}

/** The pointer makes the choice it rests on the active one. */
function onPointerMove(event: PointerEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	const item = target?.closest<HTMLElement>(OPTIONS);
	const host = item ? hostOf(item) : null;
	const parts = host && partsOf(host);
	if (!host || !parts || !item || !parts.list.contains(item) || !memoryOf(host).open) {
		return;
	}
	const at = Number(item.getAttribute('data-index'));
	const memory = memoryOf(host);
	if (memory.active !== at) {
		memory.active = at;
		memory.keyed = false;
		follows(memory, at);
		restore(host);
	}
}

/** Hovering an action shows its tooltip, unless one is kept. */
function onMouseOver(event: MouseEvent): void {
	const action = actionOf(event.target);
	const memory = action && memoryOf(action.host);
	if (!action || !memory || memory.tipped?.pinned || !tipOf(action.parts, action.name)) {
		return;
	}
	if (memory.tipped?.at !== action.at || memory.tipped.action !== action.name) {
		memory.tipped = { at: action.at, action: action.name, pinned: false };
		restore(action.host);
	}
}

/** Leaving an action hides the tooltip it showed, unless it is kept. */
function onMouseOut(event: MouseEvent): void {
	const action = actionOf(event.target);
	const memory = action && memoryOf(action.host);
	const button = event.target instanceof Element ? event.target.closest(`.${ACTION}`) : null;
	const to = event.relatedTarget;
	if (!action || !memory?.tipped || memory.tipped.pinned || (to instanceof Node && button?.contains(to))) {
		return;
	}
	memory.tipped = null;
	restore(action.host);
}

/** The focus that leaves an auto-complete closes its list; the focus a <label> gives its <input> goes to its box. */
function onFocusIn(event: FocusEvent): void {
	const target = event.target;
	if (target instanceof HTMLInputElement && target.classList.contains(NATIVE)) {
		const host = hostOf(target);
		const parts = host && partsOf(host);
		if (parts && target === parts.input) {
			focusField(parts);
		}
		return;
	}
	const current = pages.get(event.currentTarget as Document)?.current;
	if (current && !(target instanceof Node && current.contains(target))) {
		close(current, false);
	}
}

/**
 * A form reset gives its <input>s back the value the server wrote without an event: their auto-completes show the
 * chips the server wrote, and nothing typed.
 */
function onReset(event: Event): void {
	const form = event.target;
	if (!(form instanceof HTMLFormElement)) {
		return;
	}
	viewOf(form).setTimeout(() => {
		for (const host of form.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
			const parts = partsOf(host);
			if (!parts) {
				continue;
			}
			const memory = memoryOf(host);
			memory.text = host.hasAttribute(SEARCH_BOX) ? parts.input.defaultValue : '';
			memory.typed = memory.told = memory.text;
			drawChips(host, parts, memory.rendered);
			close(host, false);
		}
	});
}

/** The listeners of the document, by their events, those that listen as the event goes down marked. */
const LISTENERS: ReadonlyArray<[string, (event: never) => void, boolean]> = [
	['keydown', onKeydown, false],
	['input', onTextEvent, true],
	['change', onTextEvent, true],
	['click', onClick, false],
	['mousedown', onMouseDown, false],
	['pointermove', onPointerMove, false],
	['mouseover', onMouseOver, false],
	['mouseout', onMouseOut, false],
	['focusin', onFocusIn, false],
	['reset', onReset, false]
];

/**
 * Starts the auto-completes of the document, those an update of the page brings too; once for a document.
 *
 * @param adapter the server's, which makes the URLs the choices are asked for at, and tells of the elements an update
 *        puts into the page or takes out, and of the changes the server takes or refuses
 * @param page the document
 * @returns stops them, and the searches on their way
 */
export function startAutocompletes(adapter: Adapter, page: Document = document): Unsubscribe {
	const running = started.get(page);
	if (running) {
		return running;
	}
	const state: Autocompletes = { memories: new Map(), current: null, adapter };
	pages.set(page, state);
	for (const [type, listener, capture] of LISTENERS) {
		page.addEventListener(type, listener as EventListener, capture);
	}
	const unfollow = follow(
		{
			host: HOST,
			watched: WATCHED,
			restore,
			updated(host, records) {
				const memory = memoryOf(host);
				const parts = partsOf(host);
				// The server wrote other chips: they are those it took.
				if (
					parts &&
					memory.pending === 0 &&
					records.some((record) => parts.chips.contains(record.target) || record.target === parts.input)
				) {
					memory.accepted = values(host, parts);
				}
			},
			keyOf,
			isOpen: (key) => state.memories.get(key)?.open ?? false,
			forget: (key) => {
				const memory = state.memories.get(key);
				if (memory) {
					cancel(memory);
				}
				state.memories.delete(key);
			},
			current: () => state.current,
			setCurrent: (host) => {
				state.current = host;
			},
			close,
			place: (host) => {
				const parts = partsOf(host);
				if (parts) {
					place(parts.field, parts.menu, parts.list);
					const tipped = memoryOf(host).tipped;
					const item = tipped ? items(parts)[tipped.at] : undefined;
					if (parts.tooltip && !parts.tooltip.hidden && item) {
						placeTip(parts.menu, parts.tooltip, item);
					}
				}
			},
			changes: memoryOf,
			values: (host) => {
				const parts = partsOf(host);
				return parts ? values(host, parts) : null;
			},
			refused(host, accepted) {
				const parts = partsOf(host);
				if (!parts) {
					return;
				}
				if (host.hasAttribute(SEARCH_BOX)) {
					const memory = memoryOf(host);
					memory.text = memory.typed = memory.told = accepted[0] ?? '';
					restore(host);
					return;
				}
				const choices = choicesOf(accepted);
				drawChips(host, parts, choices);
				write(host, parts, choices);
				restore(host);
			}
		},
		adapter,
		page
	);
	const stop = (): void => {
		if (started.get(page) === stop) {
			started.delete(page);
			pages.delete(page);
			for (const [type, listener, capture] of LISTENERS) {
				page.removeEventListener(type, listener as EventListener, capture);
			}
			unfollow();
			for (const memory of state.memories.values()) {
				cancel(memory);
			}
		}
	};
	started.set(page, stop);
	return stop;
}
