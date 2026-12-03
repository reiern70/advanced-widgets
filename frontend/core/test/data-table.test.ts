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

import { DynamicDataTable, registerHandlebars, ResizableColumns, setHost, standaloneHost,
	Templates, type DataTableConfig, type DataTableData } from '../src/index.js';

const HEAD = '<thead><tr class="ant-data-table-headers"><th>Name</th><th>City</th></tr></thead>';

function rows(from: number, count: number): DataTableData['rows'] {
	return Array.from({ length: count }, (_value, i) => ({
		key: 'k' + (from + i), number: from + i,
		data: { name: 'User ' + (from + i), city: 'City <' + (from + i) + '>' }
	}));
}

function config(overrides: Partial<DataTableConfig> = {}): DataTableConfig {
	document.body.innerHTML = '<table id="table">' + HEAD + '<tbody></tbody></table>';
	return {
		id: 'table',
		engine: 'builtin',
		columns: [
			{ template: '<a data-dt-action="open">{{name}}</a> #{{@number}}' },
			{ template: '{{city}}', cssClass: 'city' }
		],
		...overrides
	};
}

function cells(): string[][] {
	return Array.from(document.querySelectorAll('#table tbody tr'), (tr) =>
		Array.from(tr.querySelectorAll('td'), (td) => td.textContent ?? ''));
}

afterEach(() => {
	Object.values(DynamicDataTable.instances).forEach((table) => table.destroy());
	setHost();
	delete Templates.engines.handlebars;
	document.body.innerHTML = '';
});

describe('DynamicDataTable', () => {
	it('renders the rows its load gives with the templates of the columns, escaped', async () => {
		const load = vi.fn((more: boolean) => Promise.resolve<DataTableData>({
			rows: rows(more ? 3 : 1, 2), itemCount: 4, currentPage: 0 }));
		const table = new DynamicDataTable(config({ load }), () => undefined);
		await vi.waitFor(() => expect(cells().length).toBe(2));

		expect(load).toHaveBeenCalledWith(false);
		expect(cells()).toEqual([['User 1 #1', 'City <1>'], ['User 2 #2', 'City <2>']]);
		expect(document.querySelector('#table tbody td.city')?.innerHTML).toBe('City &lt;1&gt;');
		expect(document.querySelector('#table tbody tr')?.id).toBe('table-row-k1');
		expect(table.itemCount).toBe(4);

		await table.loadMore();
		expect(load).toHaveBeenLastCalledWith(true);
		expect(cells().map((row) => row[0])).toEqual(['User 1 #1', 'User 2 #2', 'User 3 #3',
			'User 4 #4']);
	});

	it('scrolling infinitely, watches the last row of the first rows it loads', async () => {
		const observed: Element[] = [];
		const Observer = vi.fn(function (this: object) {
			Object.assign(this, { observe: (element: Element) => observed.push(element),
				disconnect: () => observed.splice(0) });
		});
		vi.stubGlobal('IntersectionObserver', Observer);
		try {
			const navigation = vi.fn();
			new DynamicDataTable(config({ infinite: true, load: () => Promise.resolve({
				rows: rows(1, 2), itemCount: 4 }) }), () => undefined, navigation);
			await vi.waitFor(() => expect(cells().length).toBe(2));

			expect(observed.map((element) => element.id)).toEqual(['table-row-k2']);
			expect(navigation).toHaveBeenCalledTimes(1);
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('fetches the rows from its data URL, the next page with more=true', async () => {
		const fetch = vi.spyOn(window, 'fetch').mockImplementation((url) => Promise.resolve(
			new Response(JSON.stringify({ rows: rows(String(url).includes('more') ? 3 : 1, 2),
				itemCount: 4 }))));
		const table = new DynamicDataTable(config({ dataUrl: '/rows?page=0' }), () => undefined);
		await vi.waitFor(() => expect(cells().length).toBe(2));
		await table.loadMore();

		expect(fetch.mock.calls.map((call) => call[0])).toEqual(['/rows?page=0',
			'/rows?page=0&more=true']);
		expect(cells().length).toBe(4);
		fetch.mockRestore();
	});

	it('fills the footer cells of the columns with a footer template with the footer data that comes with the rows', async () => {
		const load = vi.fn((more: boolean) => Promise.resolve<DataTableData>({
			rows: rows(more ? 3 : 1, 2), itemCount: 4, currentPage: 0,
			footer: { total: more ? '<4>' : '<2>' } }));
		const cfg = config({ load, bodyHeight: { value: 200, unit: 'px' }, columns: [
			{ template: '{{name}}' },
			{ template: '{{city}}', footerTemplate: '<b>{{total}}</b> cities' }
		] });
		document.querySelector('#table')!.insertAdjacentHTML('beforeend',
			'<tfoot><tr class="ant-data-table-footer"><td>keep</td><td></td></tr></tfoot>');
		const footer = () => Array.from(document.querySelectorAll('#table > tfoot td'),
			(td) => td.innerHTML);
		const table = new DynamicDataTable(cfg, () => undefined);
		await vi.waitFor(() => expect(footer()[1]).toBe('<b>&lt;2&gt;</b> cities'));
		expect(footer()[0]).toBe('keep');

		await table.loadMore();
		expect(footer()[1]).toBe('<b>&lt;4&gt;</b> cities');

		table.update({ rows: rows(1, 2), itemCount: 2 });
		expect(footer()[1]).toBe('<b>&lt;4&gt;</b> cities');

		table.update({ rows: rows(1, 2), itemCount: 2, footer: null });
		expect(footer()[1]).toBe('<b></b> cities');
	});

	it('ignores the footer data without a footer row', () => {
		const table = new DynamicDataTable(config({ columns: [
			{ template: '{{name}}', footerTemplate: '{{total}}' },
			{ template: '{{city}}' }
		] }), () => undefined, null, null, { rows: rows(1, 2), itemCount: 2, footer: { total: 3 } });

		expect(table.footerRow()).toBeNull();
		expect(cells()).toEqual([['User 1', 'City <1>'], ['User 2', 'City <2>']]);
	});

	it('reports the action of a clicked element with the key of its row', () => {
		const action = vi.fn();
		new DynamicDataTable(config(), action, null, null, { rows: rows(1, 2), itemCount: 2 });

		document.querySelectorAll<HTMLElement>('#table [data-dt-action]')[1].click();

		expect(action).toHaveBeenCalledWith('open', 'k2');
	});

	it('repaints a row in place, keeping its number', () => {
		const table = new DynamicDataTable(config(), () => undefined, null, null,
			{ rows: rows(1, 3), itemCount: 3 });

		table.renderRow('k2', { name: 'Changed', city: 'Here' });

		expect(cells()).toEqual([['User 1 #1', 'City <1>'], ['Changed #2', 'Here'],
			['User 3 #3', 'City <3>']]);
	});

	it('removes the elements of the actions left out of a row', () => {
		const data = rows(1, 2);
		data[1].hiddenActions = ['open'];
		const table = new DynamicDataTable(config(), () => undefined, null, null,
			{ rows: data, itemCount: 2 });
		const shown = () => Array.from(document.querySelectorAll('#table tbody tr'),
			(tr) => tr.querySelector('[data-dt-action="open"]') !== null);

		expect(shown()).toEqual([true, false]);
		expect(cells()[1]).toEqual([' #2', 'City <2>']);

		table.renderRow('k1', data[0].data, { hiddenActions: ['open', 'other'] });
		table.renderRow('k2', data[1].data);

		expect(shown()).toEqual([false, true]);
	});

	it('disables the elements of the actions disabled on a row, with the reason, and ignores clicks on them', () => {
		const action = vi.fn();
		const data = rows(1, 3);
		data[1].disabledActions = { open: 'Already opened' };
		data[2].disabledActions = { open: '' };
		const table = new DynamicDataTable(config(), action, null, null,
			{ rows: data, itemCount: 3 });
		const links = () => Array.from(
			document.querySelectorAll<HTMLElement>('#table [data-dt-action="open"]'));

		expect(links().map((link) => link.getAttribute('aria-disabled'))).toEqual([null, 'true',
			'true']);
		expect(links().map((link) => link.classList.contains('ant-data-table-action-disabled')))
			.toEqual([false, true, true]);
		expect(links()[1].title).toBe('Already opened');
		expect(links()[1].getAttribute('aria-description')).toBe('Already opened');
		expect(links()[2].hasAttribute('title')).toBe(false);

		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		links()[1].dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
		expect(action).not.toHaveBeenCalled();

		table.renderRow('k2', data[1].data);
		links()[1].click();
		expect(action).toHaveBeenCalledWith('open', 'k2');
	});

	it('shows the value of a cell linked to an action as text on the rows the action is unavailable on', () => {
		const action = vi.fn();
		const data = rows(1, 3);
		data[1].hiddenActions = ['open'];
		data[2].disabledActions = { open: 'Closed' };
		new DynamicDataTable(config({ columns: [
			{ template: '<button data-dt-action="open" data-dt-unavailable="text">{{name}}</button>' },
			{ template: '{{city}}' }
		] }), action, null, null, { rows: data, itemCount: 3 });

		const links = Array.from(document.querySelectorAll<HTMLElement>('#table [data-dt-action]'));
		expect(links.length).toBe(1);
		expect(cells().map((row) => row[0])).toEqual(['User 1', 'User 2', 'User 3']);
		expect(document.querySelectorAll('#table tbody tr')[2].querySelector('td')!.innerHTML)
			.toBe('User 3');

		links[0].click();
		expect(action).toHaveBeenCalledWith('open', 'k1');
	});

	it('disables the actions rows rendered on the server name as disabled', () => {
		const cfg = config({ serverRows: true });
		document.querySelector('#table tbody')!.innerHTML =
			'<tr data-key="k1" data-number="1"><td><a data-dt-action="open">Open</a></td></tr>' +
			'<tr data-key="k2" data-number="2" data-dt-disabled-actions=\'{"open":"Gone"}\'>' +
			'<td><a data-dt-action="open">Open</a></td></tr>';
		new DynamicDataTable(cfg, () => undefined);

		const links = Array.from(document.querySelectorAll<HTMLElement>('#table [data-dt-action]'));
		expect(links.map((link) => link.getAttribute('aria-disabled'))).toEqual([null, 'true']);
		expect(links[1].title).toBe('Gone');
	});

	it('selects rows with their checkboxes and shows it in the header checkbox', () => {
		const action = vi.fn();
		const cfg = config({ columns: [{ template: '<input type="checkbox" ' +
			'class="ant-data-table-select" data-dt-action="select" ' +
			'data-dt-action-unchecked="deselect">' }] });
		document.querySelector('#table thead tr th')!.innerHTML =
			'<input type="checkbox" class="ant-data-table-select-page" data-dt-action="all">';
		const table = new DynamicDataTable(cfg, action, null, null,
			{ rows: rows(1, 2), itemCount: 2 });
		const boxes = document.querySelectorAll<HTMLInputElement>('#table tbody input');
		const page = document.querySelector<HTMLInputElement>('#table thead input')!;

		boxes[0].click();
		expect(action).toHaveBeenLastCalledWith('select', 'k1');
		expect(page.indeterminate).toBe(true);
		expect(Array.from(table.selectedKeys)).toEqual(['k1']);

		page.click();
		expect(action).toHaveBeenLastCalledWith('all', null);
		expect(Array.from(boxes, (box) => box.checked)).toEqual([true, true]);
		expect(document.querySelectorAll('#table tbody tr.selected').length).toBe(2);

		boxes[1].click();
		expect(action).toHaveBeenLastCalledWith('deselect', 'k2');
	});

	it('deselects rows, those it does not show too', () => {
		const table = new DynamicDataTable(config({ selection: 'many', selectedKeys: ['k1', 'k2', 'k9'],
			columns: [{ template: '<input type="checkbox" class="ant-data-table-select" ' +
				'data-dt-action="select" data-dt-action-unchecked="deselect">' }] }), vi.fn(), null, null,
		{ rows: rows(1, 2), itemCount: 2 });
		const boxes = document.querySelectorAll<HTMLInputElement>('#table tbody .ant-data-table-select');
		expect(Array.from(boxes, (box) => box.checked)).toEqual([true, true]);

		expect(table.deselect(['k1', 'k9'])).toBe(true);
		expect(Array.from(table.selectedKeys)).toEqual(['k2']);
		expect(Array.from(boxes, (box) => box.checked)).toEqual([false, true]);
		expect(boxes[0].closest('tr')!.className).not.toContain('selected');
		expect(boxes[1].closest('tr')!.className).toContain('selected');

		expect(table.deselect(['k1', 'k8'])).toBe(false);
	});

	it('checks a checkbox of a boolean of the row as its template says, and sends its actions', () => {
		const action = vi.fn();
		const data = rows(1, 2);
		(data[0].data as Record<string, unknown>).done = true;
		(data[1].data as Record<string, unknown>).done = false;
		const cfg = config({ selection: 'one', columns: [
			{ template: '<input type="checkbox" class="ant-data-table-select" ' +
				'data-dt-action="select" data-dt-action-unchecked="deselect">' },
			{ template: '<input type="checkbox" class="ant-data-table-check" ' +
				'data-dt-action="done" data-dt-action-unchecked="done-unchecked" ' +
				'data-dt-checked="{{done}}">' }
		] });
		const table = new DynamicDataTable(cfg, action, null, null, { rows: data, itemCount: 2 });
		const select = document.querySelectorAll<HTMLInputElement>('#table tbody .ant-data-table-select');
		const done = document.querySelectorAll<HTMLInputElement>('#table tbody .ant-data-table-check');

		expect(Array.from(done, (box) => box.checked)).toEqual([true, false]);

		select[0].click();
		expect(Array.from(table.selectedKeys)).toEqual(['k1']);

		done[1].click();
		expect(action).toHaveBeenLastCalledWith('done', 'k2');
		expect(done[1].checked).toBe(true);
		expect(select[0].checked).toBe(true);
		expect(Array.from(table.selectedKeys)).toEqual(['k1']);

		done[0].click();
		expect(action).toHaveBeenLastCalledWith('done-unchecked', 'k1');
		expect(done[0].checked).toBe(false);
	});

	it('leaves a checkbox disabled on its row as it is', () => {
		const action = vi.fn();
		const data = rows(1, 1);
		(data[0].data as Record<string, unknown>).done = true;
		data[0].disabledActions = { done: 'Locked' };
		new DynamicDataTable(config({ columns: [{ template: '<input type="checkbox" ' +
			'data-dt-action="done" data-dt-action-unchecked="done-unchecked" ' +
			'data-dt-checked="{{done}}">' }] }), action, null, null, { rows: data, itemCount: 1 });
		const box = document.querySelector<HTMLInputElement>('#table tbody input')!;

		box.click();

		expect(box.checked).toBe(true);
		expect(box.title).toBe('Locked');
		expect(action).not.toHaveBeenCalled();
	});

	it('hands the messages pushed for it to the handlers of their types', () => {
		const listeners: Array<(message: unknown) => void> = [];
		setHost({ ...standaloneHost, onMessage(listener) {
			listeners.push(listener);
			return () => undefined;
		} });
		const refresh = vi.fn();
		new DynamicDataTable(config({ push: true }), () => undefined, null, { refresh },
			{ rows: [], itemCount: 0 });

		listeners.forEach((listener) => listener('{"tableId":"other","typeId":"refresh"}'));
		listeners.forEach((listener) => listener('not JSON'));
		listeners.forEach((listener) => listener('{"tableId":"table","typeId":"refresh"}'));

		expect(refresh).toHaveBeenCalledTimes(1);
		expect(refresh.mock.calls[0][0]).toEqual({ tableId: 'table', typeId: 'refresh' });
	});

	it('stops when an update of the page removes it', () => {
		const removing: Array<(element: Element) => void> = [];
		setHost({ ...standaloneHost, onNodeRemoving(listener) {
			removing.push(listener);
			return () => undefined;
		} });
		new DynamicDataTable(config(), () => undefined, null, null, { rows: [], itemCount: 0 });

		removing.forEach((listener) => listener(document.body));

		expect(DynamicDataTable.instances).toEqual({});
	});

	it('scrolls the rows in a body of a height, and puts them back when it stops', () => {
		const table = new DynamicDataTable(config({ bodyHeight: { value: 200, unit: 'px' },
			filler: true }), () => undefined, null, null, { rows: rows(1, 2), itemCount: 2 });
		const body = document.querySelector<HTMLElement>('#table .ant-data-table-body')!;
		expect(body.style.height).toBe('200px');
		expect(body.querySelectorAll('tr').length).toBe(2);

		table.destroy();

		const table2 = document.querySelector('#table')!;
		expect(table2.querySelector('.ant-data-table-body')).toBeNull();
		expect(table2.querySelectorAll(':scope > tbody').length).toBe(1);
		expect(table2.querySelectorAll(':scope > tbody > tr').length).toBe(2);
	});

	it('starts again without the widths of its resizable columns when they stop being resizable', () => {
		const first = config({ bodyHeight: { value: 200, unit: 'px' }, resize: {},
			layout: { adjustToParent: true } });
		const resizable = new DynamicDataTable(first, () => undefined, null, null,
			{ rows: rows(1, 2), itemCount: 2 });
		ResizableColumns.attach('table', { mode: 'stretch', widths: [100, 300] });
		const element = document.querySelector<HTMLTableElement>('#table')!;
		expect(element.classList.contains('antilia-resizable-columns')).toBe(true);

		resizable.destroy();
		expect(ResizableColumns.instances.table).toBeUndefined();
		expect(element.querySelectorAll(':scope > colgroup').length).toBe(0);
		expect(element.classList.contains('antilia-resizable-columns')).toBe(false);
		expect(element.style.width).toBe('');

		new DynamicDataTable({ ...first, resize: undefined,
			layout: { adjustToParent: true, proportions: [1, 3] } }, () => undefined, null, null,
			{ rows: rows(1, 2), itemCount: 2 });
		expect(Array.from(element.querySelectorAll<HTMLElement>(':scope > colgroup col'),
			(col) => col.style.width)).toEqual(['25%', '75%']);

		// the shares leave the filler its width: browsers lay out calc() in a col as no width
		new DynamicDataTable({ ...first, resize: undefined, filler: true,
			layout: { adjustToParent: true, proportions: [1, 3] } }, () => undefined, null, null,
			{ rows: rows(1, 2), itemCount: 2 });
		expect(Array.from(element.querySelectorAll<HTMLElement>(':scope > colgroup col'),
			(col) => col.style.width)).toEqual(['25%', '75%', '3em']);
	});

	it('tells when the user changed a field of an element', () => {
		document.body.innerHTML = '<form><input name="a" value="x"><select name="b">' +
			'<option>1</option><option>2</option></select></form>';
		const form = document.querySelector('form')!;
		expect(DynamicDataTable.isChanged(form)).toBe(false);

		form.querySelector('select')!.selectedIndex = 1;
		expect(DynamicDataTable.isChanged(form)).toBe(true);
	});

	it('renders with Handlebars once it is registered, the meta as @data', () => {
		registerHandlebars({ compile: (template) => (data, options) =>
			template + ':' + (data as { name: string }).name + ':' +
			(options?.data as { number: number }).number });
		new DynamicDataTable(config({ engine: 'handlebars',
			columns: [{ template: 'T' }] }), () => undefined, null, null,
			{ rows: rows(1, 1), itemCount: 1 });

		expect(cells()).toEqual([['T:User 1:1']]);
	});
});
