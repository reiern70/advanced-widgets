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

import { afterEach, describe, expect, it, vi } from 'vitest';

import { ANTILIA_LOOK, CREATE_SEPARATOR, Dropdown, dropdown, Scrollbar, setHost, standaloneHost, type Host } from '../src/index.js';

const FRUITS = ['Apple', 'Banana', 'Cherry'];

function page(html: string): void {
	document.body.innerHTML = html;
}

function select(options: string[] = FRUITS, attributes = ''): HTMLSelectElement {
	page(`<label for="s">Fruit</label><select id="s" ${attributes}>` +
		options.map((text) => `<option value="${text}">${text}</option>`).join('') + '</select>');
	return document.getElementById('s') as HTMLSelectElement;
}

function key(target: Element, name: string): void {
	target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
}

function texts(dropdown: Dropdown): string[] {
	return dropdown.visibleItems().map((item) => item.textContent ?? '');
}

afterEach(() => {
	setHost();
	document.body.innerHTML = '';
});

describe('Dropdown', () => {
	it('wraps the select and hides it, keeping it in the page', () => {
		const element = select();
		const instance = new Dropdown(element);

		expect(element.parentElement?.className).toBe('antilia-dropdown');
		expect(element.classList.contains('antilia-dropdown-native')).toBe(true);
		expect(element.getAttribute('aria-hidden')).toBe('true');
		expect(element.tabIndex).toBe(-1);
		expect(instance.toggle.textContent).toBe('Apple');
		expect(instance.toggle.getAttribute('aria-label')).toBe('Fruit');
		expect(texts(instance)).toEqual(FRUITS);
		expect(Dropdown.of('s')).toBe(instance);
	});

	it('uses the wrapper the select is in already, and leaves it on destroy', () => {
		page('<div class="antilia-dropdown" id="w"><select id="s"><option>A</option></select></div>');
		const element = document.getElementById('s') as HTMLSelectElement;
		const instance = new Dropdown(element);

		expect(element.parentElement?.id).toBe('w');
		instance.destroy();

		expect(document.getElementById('w')?.children.length).toBe(1);
		expect(element.parentElement?.id).toBe('w');
		expect(element.hasAttribute('aria-hidden')).toBe(false);
		expect(Dropdown.of(element)).toBeNull();
	});

	it('takes away the wrapper it made on destroy', () => {
		const element = select();
		new Dropdown(element).destroy();

		expect(element.parentElement).toBe(document.body);
		expect(document.querySelector('.antilia-dropdown')).toBeNull();
		expect(element.hasAttribute('class')).toBe(false);
	});

	it('chooses with the keyboard and fires input and change', () => {
		const element = select();
		const instance = new Dropdown(element, { placeholder: 'Choose' });
		const events: string[] = [];
		element.addEventListener('input', () => events.push('input'));
		element.addEventListener('change', () => events.push('change'));

		key(instance.toggle, 'ArrowDown');
		expect(instance.isOpen()).toBe(true);
		key(instance.list, 'ArrowDown');
		key(instance.list, 'Enter');

		expect(element.value).toBe('Banana');
		expect(instance.isOpen()).toBe(false);
		expect(instance.toggle.textContent).toBe('Banana');
		expect(events).toEqual(['input', 'change']);
	});

	it('closes with Escape without choosing', () => {
		const element = select();
		const instance = new Dropdown(element);
		instance.open();
		key(instance.list, 'ArrowDown');
		key(instance.list, 'Escape');

		expect(instance.isOpen()).toBe(false);
		expect(element.value).toBe('Apple');
	});

	it('filters from the threshold on', () => {
		const instance = new Dropdown(select(), { filterThreshold: 3, noMatch: 'Nothing' });
		instance.open();
		const filter = instance.filter!;
		filter.value = 'an';
		filter.dispatchEvent(new Event('input'));

		expect(texts(instance)).toEqual(['Banana']);
		filter.value = 'xyz';
		filter.dispatchEvent(new Event('input'));
		expect(texts(instance)).toEqual([]);
		expect(instance.empty.hidden).toBe(false);
		expect(instance.empty.textContent).toBe('Nothing');
	});

	it('has no filter below the threshold', () => {
		expect(new Dropdown(select()).filter).toBeNull();
	});

	function creating(): Dropdown {
		page('<select id="s"><option value="">None</option><option value="a">Apple</option>' +
			'<option value="b">Banana</option>' +
			'<option value="new" data-create="Create &quot;{0}&quot;">+ New fruit…</option></select>');
		return new Dropdown(document.getElementById('s') as HTMLSelectElement, { noMatch: 'Nothing' });
	}

	function type(instance: Dropdown, text: string): void {
		instance.filter!.value = text;
		instance.filter!.dispatchEvent(new Event('input'));
	}

	it('keeps its create option out of the filter, offering to create what was typed', () => {
		const instance = creating();

		expect(instance.filter).not.toBeNull();
		expect(instance.createItem?.hasAttribute('data-create')).toBe(true);
		instance.open();
		expect(texts(instance)).toEqual(['None', 'Apple', 'Banana', '+ New fruit…']);

		type(instance, 'an');
		expect(texts(instance)).toEqual(['Banana', 'Create "an"']);
		type(instance, ' Cherry $& ');
		expect(texts(instance)).toEqual(['Create "Cherry $&"']);
		expect(instance.empty.hidden).toBe(true);
		type(instance, 'banana');
		expect(texts(instance)).toEqual(['Banana']);
		type(instance, '');
		expect(texts(instance)).toEqual(['None', 'Apple', 'Banana', '+ New fruit…']);
	});

	it('posts the text typed with the value of its create option, and changes on each', () => {
		const instance = creating();
		const element = instance.select;
		let changes = 0;
		element.addEventListener('change', () => changes++);

		instance.open();
		type(instance, 'Cherry');
		key(instance.filter!, 'Enter');
		expect(element.value).toBe('new' + CREATE_SEPARATOR + 'Cherry');
		expect(instance.isOpen()).toBe(false);
		expect(instance.toggle.textContent).toBe('+ New fruit…');

		instance.open();
		type(instance, 'Date');
		key(instance.filter!, 'Enter');
		expect(element.value).toBe('new' + CREATE_SEPARATOR + 'Date');

		instance.open();
		instance.choose(instance.createItem!);
		expect(element.value).toBe('new');
		expect(changes).toBe(3);

		instance.refresh();
		instance.open();
		type(instance, 'Fig');
		instance.choose(instance.createItem!);
		expect(element.value).toBe('new' + CREATE_SEPARATOR + 'Fig');
	});

	it('has the default text of a create option without its own, and none in a multiple select', () => {
		page('<select id="s"><option>Apple</option><option data-create>New</option></select>');
		const single = new Dropdown(document.getElementById('s') as HTMLSelectElement);
		single.open();
		type(single, 'Kiwi');
		expect(texts(single)).toEqual(['Create "Kiwi"']);

		page('<select id="m" multiple><option>Apple</option><option data-create>New</option></select>');
		const multiple = new Dropdown(document.getElementById('m') as HTMLSelectElement);
		expect(multiple.createItem).toBeNull();
		expect(multiple.filter).toBeNull();
	});

	it('toggles options of a multiple select and shows them as chips', () => {
		const element = select(['A', 'B', 'C', 'D', 'E'], 'multiple');
		const instance = new Dropdown(element, { more: '+{0} more' });
		instance.open();
		instance.items.forEach((item) => instance.choose(item));

		expect(Array.from(element.selectedOptions).map((option) => option.value))
			.toEqual(['A', 'B', 'C', 'D', 'E']);
		expect(instance.isOpen()).toBe(true);
		const chips = Array.from(instance.value.children).map((chip) => chip.textContent);
		expect(chips).toEqual(['A', 'B', 'C', '+2 more']);
		expect(instance.toggle.title).toBe('A, B, C, D, E');

		instance.choose(instance.items[0]);
		expect(element.options[0].selected).toBe(false);
	});

	it('deselects an option with the x of its chip or Backspace, firing change', () => {
		const element = select(['A', 'B', 'C'], 'multiple');
		element.options[0].selected = true;
		element.options[2].selected = true;
		const instance = new Dropdown(element, { remove: 'Drop {0}' });
		const changes: string[][] = [];
		element.addEventListener('change', () => changes.push(Array.from(element.selectedOptions,
			(option) => option.value)));

		const remove = instance.value.querySelector<HTMLElement>('.antilia-chip-remove')!;
		expect(remove.getAttribute('aria-label')).toBe('Drop A');
		remove.click();
		expect(instance.isOpen()).toBe(false);
		key(instance.toggle, 'Backspace');

		expect(changes).toEqual([['C'], []]);
		expect(instance.value.querySelector('.antilia-chip')).toBeNull();
	});

	it('shows chips without an x while the select is disabled', () => {
		const element = select(['A', 'B'], 'multiple disabled');
		element.options[1].selected = true;
		const instance = new Dropdown(element);

		expect(instance.value.querySelector('.antilia-chip-text')?.textContent).toBe('B');
		expect(instance.value.querySelector('.antilia-chip-remove')).toBeNull();
	});

	it('shows a choice made by someone else on change and on update()', () => {
		const element = select();
		const instance = new Dropdown(element);
		element.value = 'Cherry';
		element.dispatchEvent(new Event('change'));
		expect(instance.toggle.textContent).toBe('Cherry');

		element.value = 'Banana';
		instance.update();
		expect(instance.toggle.textContent).toBe('Banana');
	});

	it('draws added options and other texts on refresh() and configure()', () => {
		const element = select();
		const instance = new Dropdown(element);
		element.add(new Option('Date', 'Date'));
		instance.refresh();
		expect(texts(instance)).toEqual([...FRUITS, 'Date']);

		instance.configure({ filterThreshold: 0, filter: 'Search' });
		expect(instance.filter?.placeholder).toBe('Search');
		instance.configure({});
		expect(instance.filter).toBeNull();
	});

	it('tells on its toggle that the select is wrong, required or described, also on refresh()', () => {
		const element = select(FRUITS, 'aria-invalid="true" aria-required="true" aria-describedby="help"');
		const instance = new Dropdown(element);
		const toggle = element.parentElement?.querySelector('.antilia-dropdown-toggle') as HTMLElement;

		expect(toggle.getAttribute('aria-invalid')).toBe('true');
		expect(toggle.getAttribute('aria-required')).toBe('true');
		expect(toggle.getAttribute('aria-describedby')).toBe('help');

		element.removeAttribute('aria-invalid');
		element.removeAttribute('aria-describedby');
		instance.refresh();

		expect(toggle.hasAttribute('aria-invalid')).toBe(false);
		expect(toggle.getAttribute('aria-required')).toBe('true');
		expect(toggle.hasAttribute('aria-describedby')).toBe(false);
		instance.destroy();
	});

	it('does not open while the select is disabled', () => {
		const instance = new Dropdown(select(FRUITS, 'disabled'));
		instance.toggle.click();

		expect(instance.isOpen()).toBe(false);
		expect(instance.toggle.disabled).toBe(true);
		expect(instance.wrapper.classList.contains('antilia-dropdown-disabled')).toBe(true);
	});

	it('closes on a click outside', () => {
		const instance = new Dropdown(select());
		instance.open();
		document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));

		expect(instance.isOpen()).toBe(false);
	});

	it('rebuilds when a new select is attached in the same wrapper', () => {
		const element = select();
		const first = new Dropdown(element);
		const second = Dropdown.attach('s')!;

		expect(Dropdown.of('s')).toBe(second);
		expect(second.wrapper).toBe(first.wrapper);
		expect(first.wrapper.querySelectorAll('.antilia-dropdown-toggle').length).toBe(1);
	});

	it('stops listening when the host removes the element', () => {
		let removing: ((element: Element) => void) | undefined;
		const host: Host = {
			...standaloneHost,
			onNodeRemoving(listener) {
				removing = listener;
				return () => {
					removing = undefined;
				};
			}
		};
		setHost(host);
		const instance = new Dropdown(select());
		const spy = vi.spyOn(instance, 'open');

		removing!(document.body);
		instance.toggle.click();

		expect(spy).not.toHaveBeenCalled();
		expect(removing).toBeUndefined();
	});

	it('is a Svelte action', () => {
		const element = select();
		const action = dropdown(element, { placeholder: 'Choose' });
		action.update({ filterThreshold: 0 });
		expect(Dropdown.of(element)?.filter).not.toBeNull();

		action.destroy();
		expect(Dropdown.of(element)).toBeNull();
	});

	it('scrolls its list with the slim scroll bars, the filter above them', () => {
		const instance = new Dropdown(select(), { filterThreshold: 0 });

		expect(instance.list.parentElement).toBe(instance.listBox);
		expect(instance.listBox.className).toBe('antilia-scrollbar');
		expect(instance.filter?.nextElementSibling).toBe(instance.listBox);
		expect(Scrollbar.of(instance.list)?.options).toEqual({ axis: 'y', look: ANTILIA_LOOK });

		instance.destroy();
		expect(Scrollbar.of(instance.list)).toBeUndefined();
	});

	it('draws the optgroups as labelled groups, and hides those the filter empties', () => {
		page('<select id="s"><option value="">None</option>' +
			'<optgroup label="Common"><option>Month</option><option>Hour</option></optgroup>' +
			'<optgroup label="Others" disabled><option>Carat</option></optgroup>' +
			'<option>Loose</option></select>');
		const instance = new Dropdown(document.getElementById('s') as HTMLSelectElement,
			{ filterThreshold: 0 });

		expect(instance.groups.length).toBe(2);
		const [common, others] = instance.groups;
		expect(common.getAttribute('role')).toBe('group');
		const label = document.getElementById(common.getAttribute('aria-labelledby')!);
		expect(label?.textContent).toBe('Common');
		expect(label?.className).toBe('antilia-dropdown-group-label');
		expect(Array.from(common.querySelectorAll('[role="option"]')).map((item) => item.textContent))
			.toEqual(['Month', 'Hour']);
		expect(others.querySelector('[role="option"]')?.getAttribute('aria-disabled')).toBe('true');
		expect(Array.from(instance.list.children).map((child) => child.className)).toEqual([
			'antilia-dropdown-option antilia-dropdown-option-none', 'antilia-dropdown-group',
			'antilia-dropdown-group', 'antilia-dropdown-option']);
		expect(texts(instance)).toEqual(['None', 'Month', 'Hour', 'Loose']);

		instance.open();
		instance.filter!.value = 'hou';
		instance.filter!.dispatchEvent(new Event('input'));
		expect(common.hidden).toBe(false);
		expect(others.hidden).toBe(true);
		expect(texts(instance)).toEqual(['Hour']);

		key(instance.filter!, 'Enter');
		expect(instance.select.value).toBe('Hour');
	});

	it('shows the whole text of its choice in the title of its button', () => {
		const instance = new Dropdown(select(['A very long option that the button cuts', 'B']));

		expect(instance.toggle.title).toBe('A very long option that the button cuts');
	});

	function box(element: Element, top: number, left: number, width: number, height: number): void {
		vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() => ({
			top, left, width, height, bottom: top + height, right: left + width, x: left, y: top,
			toJSON: () => ({})
		}) as DOMRect);
	}

	it('opens fixed under its button, at least as wide, so no box around cuts it', () => {
		const instance = new Dropdown(select());
		box(instance.toggle, 100, 50, 200, 30);
		box(instance.menu, 0, 0, 260, 120);

		instance.open();

		const style = instance.menu.style;
		expect(style.position).toBe('fixed');
		expect(style.minWidth).toBe('200px');
		expect(style.top).toBe('134px');
		expect(style.left).toBe('50px');
		expect(instance.wrapper.classList.contains('antilia-dropdown-up')).toBe(false);
	});

	it('opens upwards when there is more room above, and stays in the window', () => {
		const instance = new Dropdown(select());
		box(instance.toggle, window.innerHeight - 60, window.innerWidth - 100, 90, 30);
		box(instance.menu, 0, 0, 300, 200);

		instance.open();

		expect(instance.wrapper.classList.contains('antilia-dropdown-up')).toBe(true);
		expect(instance.menu.style.top).toBe((window.innerHeight - 60 - 4 - 200) + 'px');
		expect(instance.menu.style.left).toBe((window.innerWidth - 300 - 8) + 'px');

		instance.close(false);
		expect(instance.wrapper.classList.contains('antilia-dropdown-up')).toBe(false);
	});

	it('shortens its list when there is room for it neither above nor below', () => {
		const instance = new Dropdown(select());
		box(instance.toggle, 40, 0, 100, 20);
		box(instance.menu, 0, 0, 100, window.innerHeight);
		box(instance.list, 0, 0, 100, window.innerHeight - 10);

		instance.open();

		const room = window.innerHeight - 60 - 4 - 8;
		expect(instance.list.style.maxHeight).toBe((window.innerHeight - 10 - (window.innerHeight - room))
			+ 'px');
	});

	it('follows its button when the page scrolls, not when its list does', () => {
		const instance = new Dropdown(select());
		instance.open();
		const place = vi.spyOn(instance, 'place');

		instance.list.dispatchEvent(new Event('scroll'));
		expect(place).not.toHaveBeenCalled();
		document.body.dispatchEvent(new Event('scroll'));
		window.dispatchEvent(new Event('resize'));
		expect(place).toHaveBeenCalledTimes(2);

		instance.close(false);
		document.body.dispatchEvent(new Event('scroll'));
		expect(place).toHaveBeenCalledTimes(2);
	});

	it('shows its list as a popover, in the top layer, where the browser has them', () => {
		const show = vi.fn();
		const hide = vi.fn();
		Object.assign(HTMLElement.prototype, { showPopover: show, hidePopover: hide });
		try {
			const instance = new Dropdown(select());
			expect(instance.menu.getAttribute('popover')).toBe('manual');

			instance.open();
			expect(show).toHaveBeenCalledTimes(1);
			instance.close(false);
			expect(hide).toHaveBeenCalledTimes(1);
			instance.close(false);
			expect(hide).toHaveBeenCalledTimes(1);
		} finally {
			delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
			delete (HTMLElement.prototype as Partial<HTMLElement>).hidePopover;
		}
	});
});
