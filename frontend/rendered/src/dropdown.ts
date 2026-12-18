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
 * The drop-downs whose markup a server writes (contract/dropdown.json), each in a wrapper with data-antilia-dropdown:
 * its <select>, which the form sends; the button that shows the choice; the list, hidden, with its filter when it is
 * long; and in a <template> the parts this module copies as the choice changes: the value, the placeholder, a chip and
 * the chip of the others. This module opens the list by the button, its keys and the pointer, places it under the
 * button or above it, filters it, and moves its active option; a choice goes into the <select>, which sends its input
 * and change events as the browser's own would, so a form and the server take it as from any <select>. The <select>
 * is kept out of sight and out of the keyboard's way, and a <label> that names it gives the button its name and the
 * focus.
 *
 * It writes no markup: it sets attributes and classes, text with textContent, the list's place through the CSSOM,
 * and copies the template's parts. A MutationObserver on each drop-down restores, idempotently, what an update takes
 * away: the list open, its active option, its filter and its place. A change the server refuses leaves the drop-down
 * as the server last took it. Without script, the drop-downs are their <select>s.
 */

import type { Adapter, Unsubscribe } from './adapter.js';
import {
	CHIP,
	CHIP_MORE,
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
	printable,
	set,
	settled,
	shown,
	stepped,
	viewOf
} from './shared/listbox.js';

/** The attribute of a drop-down's wrapper. */
const HOST = 'data-antilia-dropdown';

/** The attribute of the wrapper that holds the text of the chip of the others, `{0}` standing for their number. */
const MORE = 'data-more';

/** The attribute of the wrapper that holds the label of a chip's x, `{0}` standing for the chip's text. */
const REMOVE = 'data-remove';

/** The class of the wrapper while its list is open. */
const OPEN = 'antilia-dropdown-open';

/** The class of the <select> kept out of sight. */
const NATIVE = 'antilia-dropdown-native';

/** The class of the button. */
const TOGGLE = 'antilia-dropdown-toggle';

/** The class of what the button shows. */
const VALUE = 'antilia-dropdown-value';

/** The class of the placeholder the button shows. */
const PLACEHOLDER = 'antilia-dropdown-placeholder';

/** The class of the list's box. */
const MENU = 'antilia-dropdown-menu';

/** The class of the filter. */
const FILTER = 'antilia-dropdown-filter';

/** The class of the listbox. */
const LIST = 'antilia-dropdown-list';

/** The class of a group of options. */
const GROUP = 'antilia-dropdown-group';

/** The class of the text of an option. */
const TEXT = 'antilia-dropdown-text';

/** The class of the text shown when the filter matches nothing. */
const EMPTY = 'antilia-dropdown-empty';

/** The class of the option of no choice, whose <option>'s value is empty: chosen, the button shows the placeholder. */
const NONE = 'antilia-dropdown-option-none';

/** The options of the listbox, each with the index of its <option>. */
const OPTIONS = '[role="option"][data-index]';

/** The number of chosen options the button shows a chip of, as the server does. */
const CHIPS = 3;

/** The parts of the template, in its order. */
const PART_VALUE = 0;
const PART_PLACEHOLDER = 1;
const PART_CHIP = 2;
const PART_MORE = 3;

/** The milliseconds within which keys typed one after the other go into the same search. */
const TYPEAHEAD = 600;

/** The attributes an update may change that this module sets or reads. */
const WATCHED = [
	'hidden',
	'class',
	'style',
	'title',
	'tabindex',
	'disabled',
	'selected',
	'aria-hidden',
	'aria-label',
	'aria-labelledby',
	'aria-expanded',
	'aria-selected',
	'aria-activedescendant',
	'data-index',
	'id',
	HOST
];

/** The parts of a drop-down. */
interface Parts {
	select: HTMLSelectElement;
	toggle: HTMLButtonElement;
	menu: HTMLElement;
	filter: HTMLInputElement | null;
	list: HTMLElement;
	empty: HTMLElement | null;
	template: HTMLTemplateElement | null;
}

/** A chosen option the button shows: its index, its text, and whether it is disabled, so its chip has no x. */
type Label = [index: number, text: string, locked: boolean];

/** What this module keeps of a drop-down. */
interface Memory extends Changes {
	/** Whether its list is open. */
	open: boolean;
	/** The index of the active option's <option>, or -1. */
	active: number;
	/** What the filter holds. */
	query: string;
	/** What was typed to search the options, and when last. */
	typed: string;
	typedAt: number;
}

/** What this module keeps of the drop-downs of a page. */
interface Dropdowns {
	/** What it keeps of each, by the id of its element, or by the element without one. */
	memories: Map<string | HTMLElement, Memory>;
	/** The drop-down whose list is open, if any: one at a time. */
	current: HTMLElement | null;
}

/** What this module keeps of the drop-downs, by their pages. */
const pages = new WeakMap<Document, Dropdowns>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** What this module keeps of the drop-downs of the element's page. */
function stateOf(element: Element): Dropdowns {
	const page = element.ownerDocument;
	let state = pages.get(page);
	if (!state) {
		state = { memories: new Map(), current: null };
		pages.set(page, state);
	}
	return state;
}

function keyOf(host: HTMLElement): string | HTMLElement {
	return host.id || host;
}

/** The drop-down `element` is in, if any. */
function hostOf(element: Element | null): HTMLElement | null {
	return element?.closest<HTMLElement>(`[${HOST}]`) ?? null;
}

function partsOf(host: HTMLElement): Parts | null {
	const select = host.querySelector<HTMLSelectElement>(`:scope > select.${NATIVE}`);
	const toggle = host.querySelector<HTMLButtonElement>(`:scope > button.${TOGGLE}`);
	const menu = host.querySelector<HTMLElement>(`:scope > .${MENU}`);
	const list = menu?.querySelector<HTMLElement>(`.${LIST}`) ?? null;
	if (!select || !toggle || !menu || !list) {
		return null;
	}
	return {
		select,
		toggle,
		menu,
		list,
		filter: menu.querySelector<HTMLInputElement>(`:scope > input.${FILTER}`),
		empty: menu.querySelector<HTMLElement>(`:scope > .${EMPTY}`),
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
			query: '',
			typed: '',
			typedAt: 0,
			accepted: parts ? values(parts.select) : [],
			pending: 0,
			refused: false
		};
		memories.set(key, memory);
	}
	return memory;
}

/** The values of the chosen options of `select`. */
function values(select: HTMLSelectElement): string[] {
	return Array.from(select.selectedOptions, (option) => option.value);
}

/** The indexes of the chosen options of `select`. */
function chosen(select: HTMLSelectElement): number[] {
	const indexes: number[] = [];
	Array.from(select.options).forEach((option, index) => {
		if (option.selected) {
			indexes.push(index);
		}
	});
	return indexes;
}

/** The listbox's options. */
function items(parts: Parts): HTMLElement[] {
	return Array.from(parts.list.querySelectorAll<HTMLElement>(OPTIONS));
}

function indexOf(item: Element): number {
	return Number(item.getAttribute('data-index'));
}

function itemAt(parts: Parts, index: number): HTMLElement | null {
	return items(parts).find((item) => indexOf(item) === index) ?? null;
}

/** The text of the listbox's option, as the server wrote it. */
function textOf(item: Element | null): string {
	return item?.querySelector(`.${TEXT}`)?.textContent ?? '';
}

/** Whether the option at `index`, shown by `item`, is disabled on its own or by its group: its choice stays as it is. */
function locked(parts: Parts, index: number, item: Element | null): boolean {
	return item?.getAttribute('aria-disabled') === 'true' || parts.select.options[index]?.disabled === true;
}

/** Whether the option can be the active one and chosen: shown by the filter, and not disabled. */
function usable(parts: Parts, item: HTMLElement): boolean {
	const index = indexOf(item);
	return !item.hidden && parts.select.options[index] !== undefined && !locked(parts, index, item);
}

/**
 * Whether what the button shows, `value`, is the choice `labels`: the placeholder for none, the label of one, or the
 * chips of several.
 */
function shows(host: HTMLElement, value: HTMLElement, labels: Label[], multiple: boolean): boolean {
	const placeholder = value.classList.contains(PLACEHOLDER);
	if (labels.length === 0) {
		return placeholder;
	}
	if (placeholder) {
		return false;
	}
	if (!multiple) {
		return value.childElementCount === 0 && value.textContent === labels[0][1];
	}
	const chips = Array.from(value.children);
	const wanted = labels.slice(0, CHIPS);
	const more = labels.length - wanted.length;
	if (chips.length !== wanted.length + (more > 0 ? 1 : 0)) {
		return false;
	}
	const same = wanted.every(([index, label, fixed], at) => {
		const chip = chips[at];
		return (
			!chip.classList.contains(CHIP_MORE) &&
			chip.getAttribute('data-index') === String(index) &&
			chip.querySelector(`.${CHIP_TEXT}`)?.textContent === label &&
			!(fixed && chip.querySelector(`.${CHIP_REMOVE}`))
		);
	});
	if (!same || more === 0) {
		return same;
	}
	const last = chips[chips.length - 1];
	return (
		last.classList.contains(CHIP_MORE) &&
		last.querySelector(`.${CHIP_TEXT}`)?.textContent === fill(host.getAttribute(MORE) ?? '', String(more))
	);
}

/** What the button shows of the choice `labels`, copied from the template's parts. */
function drawn(host: HTMLElement, parts: Parts, labels: Label[], multiple: boolean): HTMLElement | null {
	if (labels.length === 0) {
		return copied(parts.template, PART_PLACEHOLDER);
	}
	const value = copied(parts.template, PART_VALUE);
	if (!value) {
		return null;
	}
	if (!multiple) {
		value.textContent = labels[0][1];
		return value;
	}
	const remove = host.getAttribute(REMOVE) ?? '';
	for (const [index, label, fixed] of labels.slice(0, CHIPS)) {
		const chip = copied(parts.template, PART_CHIP);
		if (!chip) {
			return null;
		}
		chip.setAttribute('data-index', String(index));
		chipped(chip, label, remove);
		if (fixed) {
			chip.querySelector(`.${CHIP_REMOVE}`)?.remove();
		}
		value.append(chip);
	}
	if (labels.length > CHIPS) {
		const more = copied(parts.template, PART_MORE);
		const text = more?.querySelector(`.${CHIP_TEXT}`);
		if (more && text) {
			text.textContent = fill(host.getAttribute(MORE) ?? '', String(labels.length - CHIPS));
			value.append(more);
		}
	}
	return value;
}

/** Shows the choice of the <select> in the button and in the listbox. */
function draw(host: HTMLElement, parts: Parts): void {
	const { select, toggle } = parts;
	const indexes = chosen(select);
	const byIndex = new Map<number, HTMLElement>();
	for (const item of items(parts)) {
		byIndex.set(indexOf(item), item);
		set(item, 'aria-selected', indexes.includes(indexOf(item)) ? 'true' : 'false');
	}
	const labels: Label[] = [];
	for (const index of indexes) {
		const item = byIndex.get(index) ?? null;
		const label = textOf(item);
		if (label !== '' && !item?.classList.contains(NONE)) {
			labels.push([index, label, locked(parts, index, item)]);
		}
	}
	set(toggle, 'title', labels.length > 0 ? labels.map(([, label]) => label).join(', ') : null);
	const value = toggle.querySelector<HTMLElement>(`:scope > .${VALUE}`);
	if (value && shows(host, value, labels, select.multiple)) {
		return;
	}
	const next = drawn(host, parts, labels, select.multiple);
	if (!next) {
		return;
	}
	if (value) {
		value.replaceWith(next);
	} else {
		toggle.prepend(next);
	}
}

/** Shows the options whose text holds `query`, the groups that keep one, and the text when none does. */
function filter(parts: Parts, query: string): void {
	const needle = fold(query.trim());
	let any = false;
	for (const item of items(parts)) {
		const match = needle === '' || fold(textOf(item)).includes(needle);
		if (item.hidden === match) {
			item.hidden = !match;
		}
		any ||= match;
	}
	for (const group of parts.list.querySelectorAll<HTMLElement>(`.${GROUP}`)) {
		const shown = Array.from(group.querySelectorAll<HTMLElement>(OPTIONS)).some((item) => !item.hidden);
		if (group.hidden === shown) {
			group.hidden = !shown;
		}
	}
	if (parts.empty && parts.empty.hidden === !any) {
		parts.empty.hidden = any;
	}
}

/** Shows the drop-down as this module keeps it: its list open or closed, filtered and placed, its active option. */
function restore(host: HTMLElement): void {
	const parts = partsOf(host);
	if (!parts) {
		return;
	}
	const memory = memoryOf(host);
	const { select, toggle, menu, filter: field, list } = parts;
	set(select, 'tabindex', '-1');
	set(select, 'aria-hidden', 'true');
	named(Array.from(select.labels ?? []), host, [toggle, list]);
	draw(host, parts);
	const open = memory.open && !toggle.disabled && host.isConnected;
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
	set(toggle, 'aria-expanded', open ? 'true' : 'false');
	if (field && field.value !== (open ? memory.query : '')) {
		field.value = open ? memory.query : '';
	}
	filter(parts, open ? memory.query : '');
	shown(toggle, menu, list, open);
	const item = open && memory.active >= 0 ? itemAt(parts, memory.active) : null;
	const active = item && usable(parts, item) ? item : null;
	marked(host, items(parts), active);
	const holder = field ?? list;
	set(holder, 'aria-activedescendant', active?.id || null);
	if (field) {
		set(list, 'aria-activedescendant', null);
	}
	settled(host);
}

/** Makes the option at `index` the active one, and shows it. */
function activate(host: HTMLElement, parts: Parts, index: number): void {
	memoryOf(host).active = index;
	restore(host);
	itemAt(parts, index)?.scrollIntoView({ block: 'nearest' });
}

/** The index of the option the list opens at: the chosen one, else the first or the last it can choose. */
function openingAt(parts: Parts, last: boolean): number {
	const options = items(parts).filter((item) => usable(parts, item));
	const chosenItem = options.find((item) => parts.select.options[indexOf(item)]?.selected);
	const item = chosenItem ?? (last ? options[options.length - 1] : options[0]);
	return item ? indexOf(item) : -1;
}

/** Opens the list of the drop-down, its option at `index` active, and gives the focus to its filter or its list. */
function open(host: HTMLElement, parts: Parts, index: number): void {
	if (parts.toggle.disabled) {
		return;
	}
	const state = stateOf(host);
	if (state.current && state.current !== host) {
		close(state.current, false);
	}
	const memory = memoryOf(host);
	memory.open = true;
	memory.query = '';
	state.current = host;
	activate(host, parts, index);
	(parts.filter ?? parts.list).focus({ preventScroll: true });
}

/** Closes the list of the drop-down, and gives the focus back to its button if `focus`. */
function close(host: HTMLElement, focus: boolean): void {
	const memory = memoryOf(host);
	memory.open = false;
	memory.query = '';
	memory.active = -1;
	const state = stateOf(host);
	if (state.current === host) {
		state.current = null;
	}
	restore(host);
	if (focus) {
		partsOf(host)?.toggle.focus({ preventScroll: true });
	}
}

/** Chooses the option at `index`: the one choice, which closes the list; or one more of several, or one less. */
function pick(host: HTMLElement, parts: Parts, index: number): void {
	const { select } = parts;
	const option = select.options[index];
	const item = itemAt(parts, index);
	if (!option || !item || !usable(parts, item)) {
		return;
	}
	const before = values(select).join('\0');
	if (select.multiple) {
		option.selected = !option.selected;
	} else {
		option.selected = true;
	}
	const after = values(select).join('\0');
	draw(host, parts);
	if (before !== after) {
		changed(select);
	}
	if (select.multiple) {
		activate(host, parts, index);
	} else {
		close(host, true);
	}
}

/** Leaves out the chosen option at `index` of a drop-down of several, as its chip's x; not a disabled one. */
function leaveOut(host: HTMLElement, parts: Parts, index: number): void {
	const option = parts.select.options[index];
	if (!option?.selected || parts.toggle.disabled || locked(parts, index, itemAt(parts, index))) {
		return;
	}
	option.selected = false;
	draw(host, parts);
	changed(parts.select);
	restore(host);
}

/** Moves the active option by `by` among those it can choose, or to the first or the last. */
function move(host: HTMLElement, parts: Parts, by: number | 'first' | 'last'): void {
	const options = items(parts).filter((item) => usable(parts, item));
	if (options.length === 0) {
		return;
	}
	const memory = memoryOf(host);
	const at = options.findIndex((item) => indexOf(item) === memory.active);
	activate(host, parts, indexOf(options[stepped(options.length, at, by)]));
}

/** Makes the next option whose text starts with what was typed the active one, opening the list. */
function typeahead(host: HTMLElement, parts: Parts, key: string): void {
	const memory = memoryOf(host);
	const now = Date.now();
	memory.typed = now - memory.typedAt > TYPEAHEAD ? key : memory.typed + key;
	memory.typedAt = now;
	const typed = fold(memory.typed);
	const repeated = typed.length > 1 && [...typed].every((char) => char === typed[0]);
	const needle = repeated ? typed[0] : typed;
	const options = items(parts).filter((item) => usable(parts, item));
	const at = options.findIndex((item) => indexOf(item) === memory.active);
	const from = repeated || typed.length === 1 ? at + 1 : Math.max(at, 0);
	const ordered = [...options.slice(from), ...options.slice(0, from)];
	const found = ordered.find((item) => fold(textOf(item)).startsWith(needle));
	if (!memory.open) {
		open(host, parts, found ? indexOf(found) : openingAt(parts, false));
	} else if (found) {
		activate(host, parts, indexOf(found));
	}
}

/** The keys of the button, while the list is closed. */
function buttonKey(event: KeyboardEvent, host: HTMLElement, parts: Parts): void {
	const { select } = parts;
	switch (event.key) {
		case 'ArrowDown':
			open(host, parts, openingAt(parts, false));
			break;
		case 'ArrowUp':
			open(host, parts, openingAt(parts, true));
			break;
		case 'Backspace':
		case 'Delete': {
			const indexes = chosen(select).filter((index) => !locked(parts, index, itemAt(parts, index)));
			if (!select.multiple || indexes.length === 0) {
				return;
			}
			leaveOut(host, parts, indexes[indexes.length - 1]);
			break;
		}
		default:
			if (!printable(event)) {
				return;
			}
			if (parts.filter) {
				open(host, parts, openingAt(parts, false));
				typed(host, parts, event.key);
			} else {
				typeahead(host, parts, event.key);
			}
	}
	event.preventDefault();
}

/** Puts `text` into the filter of an open list, as if typed. */
function typed(host: HTMLElement, parts: Parts, text: string): void {
	if (!parts.filter) {
		return;
	}
	parts.filter.value = text;
	searched(host, parts);
}

/** The filter changed: the list shows what matches it, and its first option is the active one. */
function searched(host: HTMLElement, parts: Parts): void {
	const memory = memoryOf(host);
	memory.query = parts.filter?.value ?? '';
	filter(parts, memory.query);
	const first = items(parts).find((item) => usable(parts, item));
	activate(host, parts, first ? indexOf(first) : -1);
}

/** The keys of the open list, in its filter or on its listbox. */
function listKey(event: KeyboardEvent, host: HTMLElement, parts: Parts, inFilter: boolean): void {
	const memory = memoryOf(host);
	switch (event.key) {
		case 'ArrowDown':
			move(host, parts, 1);
			break;
		case 'ArrowUp':
			if (event.altKey) {
				close(host, true);
			} else {
				move(host, parts, -1);
			}
			break;
		case 'PageDown':
			move(host, parts, PAGE);
			break;
		case 'PageUp':
			move(host, parts, -PAGE);
			break;
		case 'Home':
		case 'End':
			// In the filter, they move its caret.
			if (inFilter) {
				return;
			}
			move(host, parts, event.key === 'Home' ? 'first' : 'last');
			break;
		case 'Enter':
			if (memory.active >= 0) {
				pick(host, parts, memory.active);
			}
			break;
		case ' ':
			// In the filter, a space is typed.
			if (inFilter) {
				return;
			}
			if (memory.active >= 0) {
				pick(host, parts, memory.active);
			}
			break;
		case 'Escape':
			close(host, true);
			break;
		case 'Tab':
			// The focus goes on from the button, as the list closes: to the field after it, or before it.
			parts.toggle.focus({ preventScroll: true });
			close(host, false);
			return;
		default:
			if (inFilter || !printable(event)) {
				return;
			}
			typeahead(host, parts, event.key);
	}
	event.preventDefault();
}

/** The keys of the drop-downs. */
function onKeydown(event: KeyboardEvent): void {
	if (event.defaultPrevented || event.isComposing) {
		return;
	}
	const target = event.target;
	const host = target instanceof Element ? hostOf(target) : null;
	const parts = host && partsOf(host);
	if (!host || !parts || parts.toggle.disabled) {
		return;
	}
	const memory = memoryOf(host);
	if (memory.open && (target === parts.filter || target === parts.list)) {
		listKey(event, host, parts, target === parts.filter);
	} else if (target === parts.toggle && !memory.open) {
		buttonKey(event, host, parts);
	}
}

/**
 * The filter is this module's own: its input and change events are not the drop-down's, so they go no further than the
 * document, where a server's client would send them as the drop-down's events, with no value.
 */
function onFilterEvent(event: Event): void {
	const target = event.target;
	const host = target instanceof HTMLInputElement && target.classList.contains(FILTER) ? hostOf(target) : null;
	const parts = host && partsOf(host);
	if (!host || !parts || target !== parts.filter) {
		return;
	}
	event.stopPropagation();
	if (event.type === 'input' && memoryOf(host).open) {
		searched(host, parts);
	}
}

/** A click on the button opens or closes the list, on a chip's x leaves out its choice, on an option chooses it. */
function onClick(event: MouseEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	const host = hostOf(target);
	const parts = host && partsOf(host);
	if (!host || !parts || !target) {
		return;
	}
	if (parts.toggle.contains(target)) {
		event.preventDefault();
		const x = target.closest(`.${CHIP_REMOVE}`);
		const chip = x?.closest(`.${CHIP}`);
		if (x && chip && parts.select.multiple) {
			leaveOut(host, parts, Number(chip.getAttribute('data-index')));
			return;
		}
		if (memoryOf(host).open) {
			close(host, true);
		} else {
			open(host, parts, openingAt(parts, false));
		}
		return;
	}
	const item = target.closest<HTMLElement>(OPTIONS);
	if (item && parts.list.contains(item) && memoryOf(host).open) {
		event.preventDefault();
		pick(host, parts, indexOf(item));
	}
}

/** The focus stays in the filter or the list while an option is pressed. */
function onMouseDown(event: MouseEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	const host = hostOf(target);
	const parts = host && partsOf(host);
	if (parts && target && parts.menu.contains(target) && target !== parts.filter) {
		event.preventDefault();
	}
}

/** The pointer makes the option it rests on the active one. */
function onPointerMove(event: PointerEvent): void {
	const target = event.target instanceof Element ? event.target : null;
	const item = target?.closest<HTMLElement>(OPTIONS);
	const host = item ? hostOf(item) : null;
	const parts = host && partsOf(host);
	if (!host || !parts || !item || !memoryOf(host).open || !usable(parts, item)) {
		return;
	}
	if (memoryOf(host).active !== indexOf(item)) {
		memoryOf(host).active = indexOf(item);
		restore(host);
	}
}

/**
 * A <label> pressed passes a click on to its <select>, on which browsers open their own list of it, over the drop-down
 * and taking the keys: the <select> opens nothing, and the focus the <label> gave it goes to the drop-down's button.
 */
function onSelectClick(event: MouseEvent): void {
	const target = event.target;
	if (target instanceof HTMLSelectElement && target.classList.contains(NATIVE) && hostOf(target)) {
		event.preventDefault();
	}
}

/** The focus that leaves a drop-down closes its list; the focus a <label> gives its <select> goes to its button. */
function onFocusIn(event: FocusEvent): void {
	const target = event.target;
	if (target instanceof HTMLSelectElement && target.classList.contains(NATIVE)) {
		const parts = hostOf(target) && partsOf(hostOf(target) as HTMLElement);
		if (parts && !parts.toggle.disabled) {
			parts.toggle.focus({ preventScroll: true });
		}
		return;
	}
	const current = pages.get(event.currentTarget as Document)?.current;
	if (current && !(target instanceof Node && current.contains(target))) {
		close(current, false);
	}
}

/** A form reset gives its <select>s back their chosen options without an event: their drop-downs show them. */
function onReset(event: Event): void {
	const form = event.target;
	if (!(form instanceof HTMLFormElement)) {
		return;
	}
	viewOf(form).setTimeout(() => {
		for (const host of form.querySelectorAll<HTMLElement>(`[${HOST}]`)) {
			restore(host);
		}
	});
}

/** The listeners of the document, by their events, those that listen as the event goes down marked. */
const LISTENERS: ReadonlyArray<[string, (event: never) => void, boolean]> = [
	['keydown', onKeydown, false],
	['input', onFilterEvent, true],
	['change', onFilterEvent, true],
	['click', onClick, false],
	['click', onSelectClick, true],
	['mousedown', onMouseDown, false],
	['pointermove', onPointerMove, false],
	['focusin', onFocusIn, false],
	['reset', onReset, false]
];

/**
 * Starts the drop-downs of the document, those an update of the page brings too; once for a document.
 *
 * @param adapter the server's, which tells of the elements an update puts into the page or takes out, and of the
 *        changes the server takes or refuses
 * @param page the document
 * @returns stops them
 */
export function startDropdowns(adapter: Adapter, page: Document = document): Unsubscribe {
	const running = started.get(page);
	if (running) {
		return running;
	}
	const state: Dropdowns = { memories: new Map(), current: null };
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
				// The server wrote other choices, or other chosen ones: they are those it took.
				if (parts && memory.pending === 0 && records.some((record) => parts.select.contains(record.target))) {
					memory.accepted = Array.from(parts.select.options)
						.filter((option) => option.defaultSelected)
						.map((option) => option.value);
				}
			},
			keyOf,
			isOpen: (key) => state.memories.get(key)?.open ?? false,
			forget: (key) => {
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
					place(parts.toggle, parts.menu, parts.list);
				}
			},
			changes: memoryOf,
			values: (host) => {
				const parts = partsOf(host);
				return parts ? values(parts.select) : null;
			},
			refused(host, accepted) {
				const parts = partsOf(host);
				if (!parts) {
					return;
				}
				for (const option of parts.select.options) {
					option.selected = accepted.includes(option.value);
				}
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
		}
	};
	started.set(page, stop);
	return stop;
}
