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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ACTION_EVENT, ANTILIA_LOOK, Autocomplete, CHOOSE_EVENT, markMatches, registerHandlebars,
	Scrollbar, submitForm, Templates, type AutocompleteAction, type AutocompleteSuggestion } from
	'../src/index.js';

const FRUITS: AutocompleteSuggestion[] = ['Apple', 'Apricot', 'Banana'].map((label) => ({
	id: label.toLowerCase(), label, data: { name: label }
}));

function search(term: string): Promise<AutocompleteSuggestion[]> {
	return Promise.resolve(FRUITS.filter((fruit) => fruit.label.toLowerCase()
		.startsWith(term.toLowerCase())));
}

function input(): HTMLInputElement {
	document.body.innerHTML = '<label for="f">Fruit</label><input type="hidden" id="f">';
	return document.getElementById('f') as HTMLInputElement;
}

async function type(instance: Autocomplete, text: string): Promise<void> {
	instance.text.value = text;
	instance.text.dispatchEvent(new Event('input'));
	await vi.advanceTimersByTimeAsync(250);
}

function key(target: Element, name: string): void {
	target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
}

function chips(instance: Autocomplete): string[] {
	return Array.from(instance.chips.querySelectorAll('.antilia-chip-text'),
		(chip) => chip.textContent ?? '');
}

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
	document.body.innerHTML = '';
});

describe('markMatches', () => {
	const mark = (text: string) => '<mark class="antilia-autocomplete-match">' + text + '</mark>';

	it('marks the words typed, regardless of case and accents', () => {
		expect(markMatches('Published', 'pub')).toBe(mark('Pub') + 'lished');
		expect(markMatches('José Pérez', 'jose PE')).toBe(mark('José') + ' ' + mark('Pé') + 'rez');
		expect(markMatches('Jose\u0301', 'jose')).toBe(mark('Jose\u0301'));
		expect(markMatches('Ærø', 'ærø')).toBe(mark('Ærø'));
	});

	it('marks every place a word occurs, joining those that touch', () => {
		expect(markMatches('Banana', 'an')).toBe('B' + mark('anan') + 'a');
		expect(markMatches('Gran Canaria', 'can gran')).toBe(mark('Gran') + ' ' + mark('Can') +
			'aria');
	});

	it('escapes the label, the parts marked too', () => {
		expect(markMatches('<b>Tom & Jerry</b>', 'tom &')).toBe('&lt;b&gt;' + mark('Tom') + ' ' +
			mark('&amp;') + ' Jerry&lt;/b&gt;');
		expect(markMatches('<b>', 'b')).toBe('&lt;' + mark('b') + '&gt;');
	});

	it('marks nothing without a term or a match', () => {
		expect(markMatches('A & B', '')).toBe('A &amp; B');
		expect(markMatches('A & B', '  ')).toBe('A &amp; B');
		expect(markMatches('Apple', 'x')).toBe('Apple');
	});
});

describe('Autocomplete', () => {
	it('marks the letters typed in {{@labelMatch}}, the row unless a template is given',
		async () => {
			const instance = new Autocomplete(input(), { search, highlightMatch: true });

			await type(instance, 'AP');

			expect(Array.from(instance.list.children, (item) => item.innerHTML))
				.toEqual(['<mark class="antilia-autocomplete-match">Ap</mark>ple', '<mark class="antilia-autocomplete-match">Ap</mark>ricot']);

			instance.configure({ search, highlightMatch: true,
				template: '<i>{{@labelMatch}}</i> {{{@labelMatch}}} {{@label}}' });
			await type(instance, 'ba');
			expect(instance.list.children[0].innerHTML).toBe('<i><mark class="antilia-autocomplete-match">Ba</mark>nana</i> ' +
				'<mark class="antilia-autocomplete-match">Ba</mark>nana Banana');
		});

	it('writes {{@labelMatch}} as the label escaped, without highlightMatch', async () => {
		const instance = new Autocomplete(input(), {
			search: () => Promise.resolve([{ id: 1, label: 'Tom & <Jerry>' }]),
			template: '<i>{{@labelMatch}}</i>'
		});

		await type(instance, 'tom');

		expect(instance.list.children[0].innerHTML).toBe('<i>Tom &amp; &lt;Jerry&gt;</i>');
		expect(instance.list.children[0].querySelector('mark')).toBeNull();
	});

	it('writes {{@labelMatch}} as markup with Handlebars too', async () => {
		registerHandlebars({
			compile: (template) => (_data, options) => template.replace('{{@labelMatch}}',
				// Handlebars' escapeExpression writes what has a toHTML() as it is
				String(((options?.data as Record<string, { toHTML(): string }>).labelMatch)
					.toHTML()))
		}, Templates, 'fake-handlebars');
		const instance = new Autocomplete(input(), { search, highlightMatch: true,
			engine: 'fake-handlebars', template: '<i>{{@labelMatch}}</i>' });

		await type(instance, 'apr');

		expect(instance.list.children[0].innerHTML).toBe('<i><mark class="antilia-autocomplete-match">Apr</mark>icot</i>');
		delete Templates.engines['fake-handlebars'];
	});

	it('lists the suggestions of search, rendered with the template', async () => {
		const instance = new Autocomplete(input(), { search, template: '<b>{{name}}</b> {{@id}}' });

		await type(instance, 'ap');

		expect(instance.isOpen()).toBe(true);
		expect(Array.from(instance.list.children, (item) => item.innerHTML))
			.toEqual(['<b>Apple</b> apple', '<b>Apricot</b> apricot']);
		expect(instance.text.getAttribute('aria-label')).toBe('Fruit');
	});

	it('chooses with the keyboard, writes the ids and fires change', async () => {
		const element = input();
		const instance = new Autocomplete(element, { search, multiple: true });
		const changes: string[] = [];
		element.addEventListener('change', () => changes.push(element.value));

		await type(instance, 'ap');
		key(instance.text, 'ArrowDown');
		key(instance.text, 'Enter');
		await type(instance, 'b');
		key(instance.text, 'Enter');

		expect(chips(instance)).toEqual(['Apricot', 'Banana']);
		expect(changes).toEqual(['["apricot"]', '["apricot","banana"]']);
		expect(instance.isOpen()).toBe(false);
	});

	it('leaves out the suggestions chosen already and says when nothing matches', async () => {
		const instance = new Autocomplete(input(), { search, multiple: true, noMatch: 'Nothing',
			chosen: [{ id: 'apple', label: 'Apple' }] });

		await type(instance, 'ap');
		expect(Array.from(instance.list.children, (item) => item.textContent)).toEqual(['Apricot']);

		await type(instance, 'x');
		expect(instance.status.textContent).toBe('Nothing');
	});

	it('takes one value in place of the text field, until it is removed', () => {
		const element = input();
		const instance = new Autocomplete(element, { chosen: [{ id: 1, label: 'One' }],
			remove: 'Drop {0}' });
		expect(instance.text.hidden).toBe(true);
		expect(element.value).toBe('[1]');

		instance.chips.querySelector<HTMLElement>('.antilia-chip-remove')!.click();

		expect(instance.text.hidden).toBe(false);
		expect(element.value).toBe('');
	});

	it('removes the last value with Backspace in the empty field', () => {
		const instance = new Autocomplete(input(), { multiple: true,
			chosen: [{ id: 1, label: 'One' }, { id: 2, label: 'Two' }] });

		key(instance.text, 'Backspace');

		expect(chips(instance)).toEqual(['One']);
	});

	it('only reports a pick, as a find bar, and keeps no chip', async () => {
		const element = input();
		const instance = new Autocomplete(element, { search, pick: true, multiple: true,
			chosen: [{ id: 'banana', label: 'Banana' }] });
		const picked: unknown[] = [];
		element.addEventListener('change', () => picked.push(element.value));

		expect(chips(instance)).toEqual([]);
		expect(element.value).toBe('');
		await type(instance, 'ap');
		key(instance.text, 'Enter');

		expect(picked).toEqual(['["apple"]']);
		expect(instance.picked).toEqual({ id: 'apple', label: 'Apple' });
		expect(chips(instance)).toEqual([]);
		expect(instance.text.value).toBe('');
		expect(instance.text.hidden).toBe(false);
		expect(instance.wrapper.classList.contains('antilia-autocomplete-pick')).toBe(true);

		// still suggested: the page decides what it leaves out
		await type(instance, 'ap');
		expect(instance.suggestions.map((suggestion) => suggestion.id)).toEqual(['apple', 'apricot']);
		key(instance.text, 'ArrowDown');
		key(instance.text, 'Enter');
		expect(picked).toEqual(['["apple"]', '["apricot"]']);

		// nothing to remove, and nothing to show
		key(instance.text, 'Backspace');
		instance.setChosen([{ id: 'x', label: 'X' }]);
		expect(picked).toHaveLength(2);
		expect(chips(instance)).toEqual([]);
	});

	it('is a search box with freeText: it holds the text typed, which Up and Down complete',
		async () => {
			const element = input();
			element.value = 'pear';
			const instance = new Autocomplete(element, { search, freeText: true, multiple: true,
				pick: true, placeholder: 'Search' });
			const inputs: string[] = [];
			element.addEventListener('input', () => inputs.push(element.value));

			expect(instance.text.value).toBe('pear');
			expect(instance.multiple).toBe(false);
			expect(instance.pick).toBe(false);
			expect(instance.wrapper.classList.contains('antilia-autocomplete-free-text')).toBe(true);
			expect(instance.text.placeholder).toBe('Search');

			await type(instance, 'ap');
			expect(element.value).toBe('ap');
			expect(inputs).toEqual(['ap']);
			expect(instance.isOpen()).toBe(true);
			// no row active until the keys reach one: Enter sends the text typed
			expect(instance.active).toBeNull();

			const shown = () => [instance.text.value, element.value];
			key(instance.text, 'ArrowDown');
			expect(shown()).toEqual(['Apple', 'Apple']);
			key(instance.text, 'ArrowDown');
			expect(shown()).toEqual(['Apricot', 'Apricot']);
			key(instance.text, 'ArrowUp');
			expect(shown()).toEqual(['Apple', 'Apple']);
			// above the first row, the text typed
			key(instance.text, 'ArrowUp');
			expect(shown()).toEqual(['ap', 'ap']);
			expect(instance.active).toBeNull();
			key(instance.text, 'ArrowDown');
			key(instance.text, 'Escape');
			expect(shown()).toEqual(['ap', 'ap']);
			expect(instance.isOpen()).toBe(false);

			// the rows the keys reach ask for no suggestions, and are no input of the user
			expect(inputs).toEqual(['ap']);
			expect(chips(instance)).toEqual([]);
		});

	it('puts a suggestion chosen into the search box, firing change and the choose event',
		async () => {
			const element = input();
			const onChoose = vi.fn();
			const instance = new Autocomplete(element, { search, freeText: true, onChoose });
			const events: string[] = [];
			element.addEventListener('change', () => events.push('change ' + element.value));
			element.addEventListener(CHOOSE_EVENT, (event) => events.push('choose ' +
				JSON.stringify((event as CustomEvent).detail)));

			await type(instance, 'ap');
			key(instance.text, 'ArrowDown');
			key(instance.text, 'ArrowDown');
			key(instance.text, 'Enter');

			expect([instance.text.value, element.value, instance.typed])
				.toEqual(['Apricot', 'Apricot', 'Apricot']);
			expect(events).toEqual(['change Apricot', 'choose {"id":"apricot","label":"Apricot"}']);
			expect(onChoose).toHaveBeenCalledWith(FRUITS[1]);
			expect(instance.isOpen()).toBe(false);

			await type(instance, 'b');
			(instance.list.children[0] as HTMLElement).click();
			expect(element.value).toBe('Banana');
			expect(events.slice(2)).toEqual(['change Banana',
				'choose {"id":"banana","label":"Banana"}']);
		});

	it('leaves Enter to the browser in a search box, unless the keys reached a row', async () => {
		const enter = (target: Element) => {
			const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true,
				cancelable: true });
			target.dispatchEvent(event);
			return event.defaultPrevented;
		};
		const instance = new Autocomplete(input(), { search, freeText: true });

		await type(instance, 'ap');
		// the row under the mouse is active, but not the one Enter chooses
		instance.list.children[1].dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
		expect(instance.active).toBe(instance.list.children[1]);
		expect(enter(instance.text)).toBe(false);
		expect(instance.text.value).toBe('ap');
		expect(instance.isOpen()).toBe(false);

		await type(instance, 'ap');
		key(instance.text, 'ArrowDown');
		expect(enter(instance.text)).toBe(true);
		expect(instance.text.value).toBe('Apple');

		// the other autocompletes never send the form by Enter
		document.body.innerHTML = '';
		const other = new Autocomplete(input(), { search });
		expect(enter(other.text)).toBe(true);
		await type(other, 'zz');
		expect(enter(other.text)).toBe(true);
	});

	it('tells a search box\'s text the user leaves changed, and shows a text passed down',
		async () => {
			const element = input();
			const instance = new Autocomplete(element, { search, freeText: true });
			const changes: string[] = [];
			element.addEventListener('change', () => changes.push(element.value));

			await type(instance, 'kiwi');
			instance.text.dispatchEvent(new Event('change'));
			expect(changes).toEqual(['kiwi']);
			// told once: leaving the field after a choice tells nothing new
			await type(instance, 'ba');
			key(instance.text, 'ArrowDown');
			key(instance.text, 'Enter');
			instance.text.dispatchEvent(new Event('change'));
			expect(changes).toEqual(['kiwi', 'Banana']);

			instance.setText('lime');
			instance.setChosen([{ id: 'x', label: 'X' }]);
			expect([instance.text.value, element.value, instance.typed])
				.toEqual(['lime', 'lime', 'lime']);
			expect(chips(instance)).toEqual([]);
			expect(changes).toEqual(['kiwi', 'Banana']);

			// the others have no text of their own to show
			document.body.innerHTML = '';
			const other = new Autocomplete(input(), { chosen: [{ id: 1, label: 'One' }] });
			other.setText('two');
			expect(other.input.value).toBe('[1]');
		});

	it('sends a form as Enter does: by its default button, unless that one is disabled', () => {
		document.body.innerHTML = '<form id="a"><input id="t"><button type="button">-</button>' +
			'<button id="go">Go</button><input type="submit" value="Later"></form>' +
			'<form id="b"><input id="u"><input type="submit" disabled><button>Go</button></form>' +
			'<form id="c"><input id="v"></form><input id="w">';
		const clicked: string[] = [];
		document.querySelectorAll('form').forEach((form) => form.addEventListener('submit',
			(event) => {
				event.preventDefault();
				clicked.push(form.id + ' ' + ((event as SubmitEvent).submitter?.id ?? ''));
			}));
		const requestSubmit = vi.spyOn(HTMLFormElement.prototype, 'requestSubmit')
			.mockImplementation(function (this: HTMLFormElement) {
				clicked.push(this.id + ' requestSubmit');
			});

		expect(submitForm(document.getElementById('t')!)).toBe(true);
		expect(submitForm(document.getElementById('u')!)).toBe(false);
		expect(submitForm(document.getElementById('v')!)).toBe(true);
		expect(submitForm(document.getElementById('w')!)).toBe(false);

		expect(clicked).toEqual(['a go', 'c requestSubmit']);
		requestSubmit.mockRestore();
	});

	it('sends the form when a suggestion is chosen, with submitOnChoose', async () => {
		document.body.innerHTML = '<form><input type="hidden" id="f"><button>Go</button></form>';
		const element = document.getElementById('f') as HTMLInputElement;
		const sent: string[] = [];
		document.querySelector('form')!.addEventListener('submit', (event) => {
			event.preventDefault();
			sent.push(element.value);
		});
		Autocomplete.submitOnChoose('f');
		// once only, however often a page asks
		Autocomplete.submitOnChoose(element);
		Autocomplete.submitOnChoose('missing');
		const instance = new Autocomplete(element, { search, freeText: true });

		await type(instance, 'ba');
		key(instance.text, 'ArrowDown');
		key(instance.text, 'Enter');

		expect(sent).toEqual(['Banana']);
	});

	it('asks the url with the term when no search is given', async () => {
		const fetch = vi.fn().mockResolvedValue({ ok: true, json: () => Promise.resolve(FRUITS) });
		vi.stubGlobal('fetch', fetch);
		const instance = new Autocomplete(input(), { url: '/fruits?lang=en' });

		await type(instance, 'b a');

		expect(fetch.mock.calls[0][0]).toBe('/fruits?lang=en&term=b%20a');
		vi.unstubAllGlobals();
	});

	it('takes at most maxLength characters, and searches for no longer text', async () => {
		const spy = vi.fn(search);
		const instance = new Autocomplete(input(), { search: spy, maxLength: 3 });
		expect(instance.text.maxLength).toBe(3);

		await type(instance, 'apr');
		expect(spy).toHaveBeenCalledWith('apr');
		// a longer text, one a script put there
		await type(instance, 'apri');
		expect(spy).toHaveBeenCalledTimes(1);

		instance.configure({ search: spy });
		expect(instance.text.hasAttribute('maxlength')).toBe(false);
		await type(instance, 'apric');
		expect(spy).toHaveBeenLastCalledWith('apric');
	});

	it('gives the text field the maxlength and the attributes of a text field of the input', () => {
		const element = input();
		element.setAttribute('maxlength', '20');
		element.setAttribute('spellcheck', 'false');
		element.setAttribute('autocapitalize', 'off');
		element.setAttribute('aria-describedby', 'hint');
		element.setAttribute('required', 'required');
		const instance = new Autocomplete(element, { search });

		expect(instance.text.maxLength).toBe(20);
		expect(instance.text.getAttribute('spellcheck')).toBe('false');
		expect(instance.text.getAttribute('autocapitalize')).toBe('off');
		expect(instance.text.getAttribute('aria-describedby')).toBe('hint');
		// an empty text field of a multiple one with chips would stop the form
		expect(instance.text.hasAttribute('required')).toBe(false);
		expect(instance.text.hasAttribute('inputmode')).toBe(false);

		// the option wins
		instance.configure({ search, maxLength: 5 });
		expect(instance.text.maxLength).toBe(5);
	});

	it('shows other chosen values without firing change, and is taken away by destroy', () => {
		const element = input();
		const instance = new Autocomplete(element, { multiple: true });
		const change = vi.fn();
		element.addEventListener('change', change);

		instance.setChosen([{ id: 'x', label: 'X' }]);
		expect(chips(instance)).toEqual(['X']);
		expect(change).not.toHaveBeenCalled();
		expect(Autocomplete.of('f')).toBe(instance);

		instance.destroy();
		expect(element.parentElement).toBe(document.body);
		expect(Autocomplete.of('f')).toBeNull();
	});

	it('scrolls its list of suggestions with the slim scroll bars', () => {
		const instance = new Autocomplete(input(), { search });

		expect(instance.list.parentElement?.className).toBe('antilia-scrollbar');
		expect(Scrollbar.of(instance.list)?.options).toEqual({ axis: 'y', look: ANTILIA_LOOK });

		instance.destroy();
		expect(Scrollbar.of(instance.list)).toBeUndefined();
	});

	describe('the actions of the rows', () => {
		const ACTIONS: AutocompleteAction[] = [
			{ name: 'info', template: '<i>i</i>', label: 'About {0}', tooltip: 'All about {{name}}' },
			{ name: 'eat', template: 'Eat {{name}}' }
		];

		it('puts the buttons of the actions at the end of every row', async () => {
			const instance = new Autocomplete(input(), { search, actions: ACTIONS });

			await type(instance, 'ap');

			const item = instance.list.children[0];
			expect(item.querySelector('.antilia-autocomplete-content')?.textContent).toBe('Apple');
			const buttons = Array.from(item.querySelectorAll('button'));
			expect(buttons.map((button) => button.innerHTML)).toEqual(['<i>i</i>', 'Eat Apple']);
			expect(buttons[0].getAttribute('aria-label')).toBe('About Apple');
			expect(buttons[0].tabIndex).toBe(-1);
			expect(buttons[0].classList.contains('antilia-autocomplete-info')).toBe(true);
		});

		it('reports an action without choosing its row', async () => {
			const element = input();
			const onAction = vi.fn();
			const instance = new Autocomplete(element, { search, actions: ACTIONS, onAction });
			const events: unknown[] = [];
			element.addEventListener(ACTION_EVENT, (event) =>
				events.push((event as CustomEvent).detail));
			const change = vi.fn();
			element.addEventListener('change', change);

			await type(instance, 'ap');
			instance.list.children[1].querySelectorAll('button')[1].click();

			expect(onAction).toHaveBeenCalledWith('eat', FRUITS[1]);
			expect(events).toEqual([{ action: 'eat', id: 'apricot', label: 'Apricot' }]);
			expect(change).not.toHaveBeenCalled();
			expect(instance.isOpen()).toBe(true);
		});

		it('toggles the tooltip of the active row with F1, which follows the arrows', async () => {
			const instance = new Autocomplete(input(), { search, actions: ACTIONS });
			await type(instance, 'ap');

			const f1 = new KeyboardEvent('keydown', { key: 'F1', cancelable: true });
			instance.text.dispatchEvent(f1);
			expect(f1.defaultPrevented).toBe(true);
			expect(instance.isTooltipShown()).toBe(true);
			expect(instance.tooltip.innerHTML).toBe('All about Apple');
			expect(instance.list.children[0].getAttribute('aria-describedby'))
				.toBe(instance.tooltip.id);

			key(instance.text, 'ArrowDown');
			expect(instance.tooltip.innerHTML).toBe('All about Apricot');
			expect(instance.list.children[0].hasAttribute('aria-describedby')).toBe(false);

			key(instance.text, 'F1');
			expect(instance.isTooltipShown()).toBe(false);

			// Escape hides the tooltip first, then the list
			key(instance.text, 'F1');
			key(instance.text, 'Escape');
			expect(instance.isTooltipShown()).toBe(false);
			expect(instance.isOpen()).toBe(true);
			key(instance.text, 'Escape');
			expect(instance.isOpen()).toBe(false);
		});

		it('shows the tooltip while its button is hovered, and on a click', async () => {
			const instance = new Autocomplete(input(), { search, actions: ACTIONS });
			const change = vi.fn();
			instance.input.addEventListener('change', change);
			await type(instance, 'ap');
			const info = instance.list.children[1].querySelector('button')!;

			info.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
			expect(instance.tooltip.innerHTML).toBe('All about Apricot');
			info.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
			expect(instance.isTooltipShown()).toBe(false);

			info.click();
			info.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
			expect(instance.isTooltipShown()).toBe(true);
			expect(change).not.toHaveBeenCalled();
			info.click();
			expect(instance.isTooltipShown()).toBe(false);
		});

		it('leaves F1 to the browser when no action has a tooltip', async () => {
			const instance = new Autocomplete(input(), { search, actions: [ACTIONS[1]] });
			await type(instance, 'ap');

			const f1 = new KeyboardEvent('keydown', { key: 'F1', cancelable: true });
			instance.text.dispatchEvent(f1);

			expect(f1.defaultPrevented).toBe(false);
			expect(instance.isTooltipShown()).toBe(false);
		});
	});

	describe('the open list in a box that clips it', () => {
		/** An autocomplete in the body of a dialog, which scrolls and cuts what overflows it. */
		function inDialog(): HTMLInputElement {
			document.body.innerHTML = '<div class="modal-dialog-body" id="body" ' +
				'style="overflow: auto; height: 60px"><label for="f">Fruit</label>' +
				'<input type="hidden" id="f"></div>';
			return document.getElementById('f') as HTMLInputElement;
		}

		function box(element: Element, top: number, left: number, width: number,
			height: number): void {
			vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => ({
				top, left, width, height, bottom: top + height, right: left + width, x: left, y: top,
				toJSON: () => ({})
			}) as DOMRect);
		}

		function scroll(target: EventTarget): void {
			target.dispatchEvent(new Event('scroll'));
		}

		it('opens fixed under its field, at least as wide, so the box does not cut it', async () => {
			const instance = new Autocomplete(inDialog(), { search });
			box(instance.field, 100, 50, 200, 30);
			box(instance.menu, 0, 0, 260, 120);

			await type(instance, 'ap');

			const style = instance.menu.style;
			expect(style.position).toBe('fixed');
			expect(style.minWidth).toBe('200px');
			expect(style.top).toBe('134px');
			expect(style.left).toBe('50px');
			expect(instance.wrapper.classList.contains('antilia-autocomplete-up')).toBe(false);
			// still in the autocomplete, so that a click on a row is not one outside it
			expect(instance.wrapper.contains(instance.menu)).toBe(true);
			expect(instance.list.children.length).toBe(2);
		});

		it('opens upwards when there is more room above, and stays in the window', async () => {
			const instance = new Autocomplete(inDialog(), { search });
			box(instance.field, window.innerHeight - 60, window.innerWidth - 100, 90, 30);
			box(instance.menu, 0, 0, 300, 200);

			await type(instance, 'ap');

			expect(instance.wrapper.classList.contains('antilia-autocomplete-up')).toBe(true);
			expect(instance.menu.style.top).toBe((window.innerHeight - 60 - 4 - 200) + 'px');
			expect(instance.menu.style.left).toBe((window.innerWidth - 300 - 8) + 'px');

			key(instance.text, 'Escape');
			expect(instance.isOpen()).toBe(false);
			expect(instance.wrapper.classList.contains('antilia-autocomplete-up')).toBe(false);
		});

		it('shortens its list when there is room for it neither above nor below', async () => {
			const instance = new Autocomplete(inDialog(), { search });
			box(instance.field, 40, 0, 100, 20);
			box(instance.menu, 0, 0, 100, window.innerHeight);
			box(instance.list, 0, 0, 100, window.innerHeight - 10);

			await type(instance, 'ap');

			const room = window.innerHeight - 60 - 4 - 8;
			expect(instance.list.style.maxHeight).toBe((window.innerHeight - 10 -
				(window.innerHeight - room)) + 'px');
		});

		it('follows its field when the dialog or the page scrolls, not when its list does',
			async () => {
				const instance = new Autocomplete(inDialog(), { search });
				await type(instance, 'ap');
				const place = vi.spyOn(instance, 'place');

				scroll(instance.list);
				expect(place).not.toHaveBeenCalled();
				scroll(document.getElementById('body')!);
				scroll(document);
				window.dispatchEvent(new Event('resize'));
				expect(place).toHaveBeenCalledTimes(3);

				// placed again as it searches and as its rows change
				await type(instance, 'b');
				expect(place).toHaveBeenCalledTimes(5);

				key(instance.text, 'Escape');
				scroll(document.getElementById('body')!);
				expect(place).toHaveBeenCalledTimes(5);

				instance.destroy();
				window.dispatchEvent(new Event('resize'));
				expect(place).toHaveBeenCalledTimes(5);
			});

		it('scrolls only its list to the row the keys reach, never the dialog', async () => {
			const scrollIntoView = vi.fn();
			Object.assign(Element.prototype, { scrollIntoView });
			try {
				const instance = new Autocomplete(inDialog(), { search });
				await type(instance, 'ap');
				box(instance.list, 100, 0, 200, 30);
				box(instance.list.children[0], 100, 0, 200, 25);
				box(instance.list.children[1], 125, 0, 200, 25);

				key(instance.text, 'ArrowDown');
				expect(instance.list.scrollTop).toBe(20);
				box(instance.list.children[0], 80, 0, 200, 25);
				key(instance.text, 'ArrowUp');
				expect(instance.list.scrollTop).toBe(0);
				expect(scrollIntoView).not.toHaveBeenCalled();

				key(instance.text, 'Enter');
				expect(chips(instance)).toEqual(['Apple']);
			} finally {
				delete (Element.prototype as Partial<Element>).scrollIntoView;
			}
		});

		it('keeps the tooltip of an action beside the list it follows', async () => {
			const instance = new Autocomplete(inDialog(), { search, actions: [
				{ name: 'info', template: 'i', tooltip: 'All about {{name}}' }] });
			await type(instance, 'ap');
			key(instance.text, 'F1');
			expect(instance.tooltip.style.top).not.toBe('10px');
			box(instance.menu, 40, 10, 200, 100);
			box(instance.list.children[0], 50, 10, 200, 20);

			scroll(document.getElementById('body')!);

			expect(instance.isTooltipShown()).toBe(true);
			expect(instance.tooltip.style.top).toBe('10px');
		});

		it('shows its list as a popover, in the top layer, where the browser has them',
			async () => {
				const show = vi.fn();
				const hide = vi.fn();
				Object.assign(HTMLElement.prototype, { showPopover: show, hidePopover: hide });
				try {
					const instance = new Autocomplete(inDialog(), { search });
					expect(instance.menu.getAttribute('popover')).toBe('manual');

					// once, though the list shows first that it is searching, then the rows
					await type(instance, 'ap');
					expect(show).toHaveBeenCalledTimes(1);
					await type(instance, 'b');
					expect(show).toHaveBeenCalledTimes(1);

					key(instance.text, 'Enter');
					expect(chips(instance)).toEqual(['Banana']);
					expect(instance.isOpen()).toBe(false);
					expect(hide).toHaveBeenCalledTimes(1);
					instance.close();
					expect(hide).toHaveBeenCalledTimes(1);

					// shown again, then hidden by destroy
					await type(instance, 'ap');
					expect(show).toHaveBeenCalledTimes(2);
					instance.destroy();
					expect(hide).toHaveBeenCalledTimes(2);

					// one the browser hid already closes all the same
					const hidden = new Autocomplete(inDialog(), { search });
					await type(hidden, 'ap');
					hide.mockImplementationOnce(() => {
						throw new DOMException('Not showing', 'InvalidStateError');
					});
					key(hidden.text, 'Escape');
					expect(hidden.isOpen()).toBe(false);
					expect(show).toHaveBeenCalledTimes(3);

					// the list of one taken out of the page while it searched is not shown
					const removed = new Autocomplete(inDialog(), { search });
					removed.wrapper.remove();
					removed.show(FRUITS);
					expect(show).toHaveBeenCalledTimes(3);
				} finally {
					delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
					delete (HTMLElement.prototype as Partial<HTMLElement>).hidePopover;
				}
			});
	});

	it('escapes the values of the suggestions, in rows, tooltips, labels and chips', async () => {
		const evil = '<img src=x onerror="alert(1)">';
		const element = input();
		const instance = new Autocomplete(element, {
			search: () => Promise.resolve([{ id: evil, label: evil, data: { name: evil } }]),
			template: '{{name}} {{@label}} {{@id}}',
			actions: [{ name: 'info', template: '{{name}}', label: 'About {0}',
				tooltip: '{{name}}' }]
		});

		await type(instance, 'x');
		key(instance.text, 'F1');

		expect(instance.list.querySelector('img')).toBeNull();
		expect(instance.tooltip.querySelector('img')).toBeNull();
		expect(instance.list.querySelector('button')!.getAttribute('aria-label'))
			.toBe('About ' + evil);
		key(instance.text, 'Enter');
		expect(instance.chips.querySelector('img')).toBeNull();
		expect(chips(instance)).toEqual([evil]);
		expect(JSON.parse(element.value)).toEqual([evil]);
	});
});
