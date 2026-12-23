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

import { MovableColumns, ResizableColumns, setHost, standaloneHost } from '../src/index.js';

function table(headers: string[], attributes: string[] = []): HTMLTableElement {
	document.body.innerHTML = '<table id="t"><thead><tr>' +
		headers.map((header, i) => `<th ${attributes[i] ?? ''}>${header}</th>`).join('') +
		'</tr></thead><tbody><tr>' + headers.map((header) => `<td>${header}1</td>`).join('') +
		'</tr></tbody></table>';
	return document.getElementById('t') as HTMLTableElement;
}

function key(target: Element, name: string): void {
	target.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
}

afterEach(() => {
	Object.keys(MovableColumns.instances).forEach(MovableColumns.detach);
	Object.keys(ResizableColumns.instances).forEach((id) => ResizableColumns.detach(id));
	MovableColumns.focusAfterMove = undefined;
	vi.restoreAllMocks();
	setHost();
	document.body.innerHTML = '';
});

describe('MovableColumns', () => {
	it('allows only moves that leave the fixed columns in their places', () => {
		const movable = [false, true, true, false];

		expect(MovableColumns.isValidMove(movable, 1, 3)).toBe(true);
		expect(MovableColumns.isValidMove(movable, 2, 1)).toBe(true);
		expect(MovableColumns.isValidMove(movable, 1, 0)).toBe(false);
		expect(MovableColumns.isValidMove(movable, 1, 4)).toBe(false);
		expect(MovableColumns.isValidMove(movable, 0, 2)).toBe(false);
		expect(MovableColumns.isValidMove(movable, 1, 2)).toBe(false);
	});

	it('puts a labelled handle into the movable header cells', () => {
		table(['Name', 'City', 'Born']);
		MovableColumns.attach('t', { movable: [0, 2], label: 'Move {0}' });

		const handles = Array.from(document.querySelectorAll('.antilia-col-mover'));
		expect(handles.map((handle) => handle.getAttribute('aria-label')))
			.toEqual(['Move Name', 'Move Born']);
		expect(handles[0].querySelector('svg')).not.toBeNull();
	});

	it('reports a move with the arrow keys and keeps the focus for the new table', () => {
		const element = table(['Name', 'City', 'Born'], ['data-movable="true"',
			'data-movable="true"', 'data-movable="true"']);
		const onMove = vi.fn();
		MovableColumns.attach(element, { onMove });

		key(document.querySelectorAll('.antilia-col-mover')[0], 'ArrowRight');
		expect(onMove).toHaveBeenCalledWith(0, 2);
		expect(MovableColumns.focusAfterMove).toEqual({ id: 't', index: 1 });

		// the table rendered again in the new order, attached again
		table(['City', 'Name', 'Born'], ['data-movable="true"', 'data-movable="true"',
			'data-movable="true"']);
		MovableColumns.attach('t', { onMove });
		expect(document.activeElement).toBe(document.querySelectorAll('.antilia-col-mover')[1]);
		expect(MovableColumns.focusAfterMove).toBeUndefined();

		key(document.querySelectorAll('.antilia-col-mover')[0], 'ArrowLeft');
		expect(onMove).toHaveBeenCalledTimes(1);
	});

	it('takes along the cells of the rows and of a footer row with a cell per column, not the toolbars', () => {
		const element = table(['Name', 'City', 'Born'], ['data-movable="true"',
			'data-movable="true"', 'data-movable="true"']);
		element.insertAdjacentHTML('beforeend', '<tfoot><tr><td>Count</td><td></td><td>Age</td>' +
			'</tr><tr><td colspan="3">Navigation</td></tr></tfoot>');
		MovableColumns.attach(element);

		expect(MovableColumns.instances.t.columnCells(2).map((cell) => cell.textContent))
			.toEqual(['Born', 'Born1', 'Age']);
		expect(MovableColumns.instances.t.columnCells(0).map((cell) => cell.textContent))
			.toEqual(['Name', 'Name1', 'Count']);
	});

	it('adds handles to header cells the host says were added', () => {
		let added: ((element: Element) => void) | undefined;
		setHost({ ...standaloneHost, onNodeAdded: (listener) => ((added = listener), () => {}) });
		const element = table(['Name'], ['data-movable="true"']);
		MovableColumns.attach(element);
		element.tHead!.rows[0].innerHTML = '<th data-movable="true">Name</th>';

		added!(element.tHead!.rows[0]);

		expect(document.querySelectorAll('.antilia-col-mover').length).toBe(1);
	});

	const MOVABLE = 'data-movable="true"';

	function pointer(target: EventTarget, type: string, x: number, init: PointerEventInit = {}): void {
		target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x,
			clientY: 5, buttons: 1, pointerType: 'mouse', ...init }));
	}

	function sortable(onMove = vi.fn()) {
		const element = table(['Name', 'City', 'Born'].map((title) =>
			`<a href="#${title}" id="${title}" onclick="void 0"><span class="title">${title}</span>` +
			'</a><input name="filter" value="x"><span class="antilia-col-resizer"></span>'),
			[MOVABLE, MOVABLE, '']);
		Array.from(element.tHead!.rows[0].cells).forEach((cell, i) =>
			vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue({ left: 100 * i,
				right: 100 * (i + 1), top: 0, bottom: 20, width: 100, height: 20 } as DOMRect));
		MovableColumns.attach(element, { onMove });
		return { element, onMove, title: element.querySelector('.title')! };
	}

	const ghost = () => document.querySelector<HTMLElement>('.antilia-col-move-ghost');

	it('moves a column dragged by its title, and does not click the link', () => {
		const { element, onMove, title } = sortable();
		const clicked = vi.fn();
		element.addEventListener('click', clicked);

		pointer(title, 'pointerdown', 10);
		pointer(document, 'pointermove', 180);
		expect(ghost()).not.toBeNull();
		pointer(document, 'pointerup', 180, { buttons: 0 });
		expect(onMove).toHaveBeenCalledWith(0, 2);
		expect(ghost()).toBeNull();

		const click = () => new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 });
		title.dispatchEvent(click());
		expect(clicked).not.toHaveBeenCalled();
		title.dispatchEvent(click());
		expect(clicked).toHaveBeenCalledTimes(1);
	});

	it('leaves a click on the title, and a press of another use, alone', () => {
		const { element, title } = sortable();
		const clicked = vi.fn((event: Event) => event.preventDefault());
		element.addEventListener('click', clicked);
		pointer(title, 'pointerdown', 10);
		pointer(document, 'pointermove', 12);
		pointer(document, 'pointerup', 12, { buttons: 0 });
		title.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 }));
		expect(clicked).toHaveBeenCalledTimes(1);

		const fixed = element.tHead!.rows[0].cells[2].querySelector('.title')!;
		const presses: [Element, PointerEventInit][] = [[title, { pointerType: 'touch' }],
			[title, { ctrlKey: true }], [title, { button: 2 }], [fixed, {}],
			[element.querySelector('input')!, {}], [element.querySelector('.antilia-col-resizer')!, {}]];
		presses.forEach(([target, init]) => {
			pointer(target, 'pointerdown', 10, init);
			pointer(document, 'pointermove', 180);
			expect(ghost()).toBeNull();
			pointer(document, 'pointerup', 180, { buttons: 0 });
		});
	});

	it('ends a drag by the title released outside of the window', () => {
		const { onMove, title } = sortable();
		pointer(title, 'pointerdown', 10);
		pointer(document, 'pointermove', 180);
		pointer(document, 'pointermove', 180, { buttons: 0 });
		expect(ghost()).toBeNull();
		expect(onMove).not.toHaveBeenCalled();
	});

	it('keeps the browser from dragging the links of the header, not those of the rows', () => {
		const { element } = sortable();
		element.tBodies[0].rows[0].cells[0].innerHTML = '<a href="#row">Row</a>';
		const prevented = (target: Element) => !target.dispatchEvent(
			new Event('dragstart', { bubbles: true, cancelable: true }));

		element.querySelectorAll('th a').forEach((link) => expect(prevented(link)).toBe(true));
		expect(prevented(element.querySelector('td a')!)).toBe(false);
	});

	it('drags a copy of the header cell as it is drawn, that does nothing', () => {
		const { element, title } = sortable();
		const cell = element.tHead!.rows[0].cells[0];
		cell.style.color = 'rgb(1, 2, 3)';
		element.tHead!.style.backgroundColor = 'rgb(4, 5, 6)';
		pointer(title, 'pointerdown', 10);
		pointer(document, 'pointermove', 180);

		const copy = ghost()!.firstElementChild as HTMLElement;
		expect(copy.tagName).toBe('TH');
		expect(copy.textContent).toBe('Name');
		expect(copy.style.color).toBe('rgb(1, 2, 3)');
		expect(copy.style.width).toBe('100px');
		expect(copy.classList.contains('antilia-col-moving')).toBe(false);
		expect(ghost()!.style.backgroundImage).toContain('rgb(4, 5, 6)');
		expect(ghost()!.inert).toBe(true);
		expect(ghost()!.getAttribute('aria-hidden')).toBe('true');
		expect(ghost()!.querySelector('[id], [name], [href], [onclick], .antilia-col-resizer'))
			.toBeNull();
		expect(ghost()!.querySelector('input')!.value).toBe('x');
	});
});

describe('ResizableColumns', () => {
	it('takes the width of a column from its neighbour in fit mode, down to the minimum', () => {
		expect(ResizableColumns.resize('fit', [100, 100, 100], 0, 1, 30, 30)).toEqual([130, 70, 100]);
		expect(ResizableColumns.resize('fit', [100, 100, 100], 0, 1, 500, 30)).toEqual([170, 30, 100]);
		expect(ResizableColumns.resize('fit', [100, 100], 1, -1, 20, 30)).toEqual([100, 100]);
		expect(ResizableColumns.resize('stretch', [100, 100], 1, -1, 500, 30)).toEqual([100, 600]);
		expect(ResizableColumns.resize('stretch', [100, 100], 0, -1, -500, 30)).toEqual([30, 100]);
	});

	it('puts a handle on every column that can give or take width', () => {
		table(['Name', 'City', 'Born'], ['', 'data-resizable="false"', '']);
		ResizableColumns.attach('t', { mode: 'fit' });

		const handles = Array.from(document.querySelectorAll('.antilia-col-resizer'));
		expect(handles.map((handle) => [handle.getAttribute('data-index'),
			handle.getAttribute('data-neighbour')])).toEqual([['0', '2']]);
		expect(document.querySelectorAll('colgroup.antilia-resizable-colgroup col').length).toBe(3);
	});

	it('names its handles "Resize column", or as the page says in its language', () => {
		table(['Name', 'City']);
		ResizableColumns.attach('t', { mode: 'stretch' });
		expect(document.querySelector('.antilia-col-resizer')?.getAttribute('aria-label'))
			.toBe('Resize column');

		ResizableColumns.attach('t', { mode: 'stretch', label: 'Spaltenbreite ändern' });
		const labels = Array.from(document.querySelectorAll('.antilia-col-resizer'),
			(handle) => handle.getAttribute('aria-label'));
		expect(labels).toEqual(['Spaltenbreite ändern', 'Spaltenbreite ändern']);
	});

	it('lays given widths out as shares in fit mode and in pixels in stretch mode', () => {
		const element = table(['A', 'B']);
		ResizableColumns.attach(element, { mode: 'fit', widths: [100, 300] });
		const cols = () => Array.from(element.querySelectorAll('col'), (col) => col.style.width);
		expect(cols()).toEqual(['25%', '75%']);
		expect(element.style.width).toBe('100%');

		ResizableColumns.attach(element, { mode: 'stretch', widths: [100, 300] });
		expect(cols()).toEqual(['100px', '300px']);
		expect(element.style.width).toBe('400px');
	});

	it('resizes with the arrow keys and reports the widths', () => {
		table(['A', 'B']);
		vi.spyOn(ResizableColumns, 'measure').mockReturnValue(100);
		const onResize = vi.fn();
		ResizableColumns.attach('t', { mode: 'fit', step: 10, onResize });

		key(document.querySelector('.antilia-col-resizer')!, 'ArrowRight');

		expect(onResize).toHaveBeenCalledWith([110, 90]);
		expect(ResizableColumns.instances.t.sized).toBe(true);
	});

	it('keeps a column at least 80 pixels wide by default', () => {
		table(['A', 'B']);
		vi.spyOn(ResizableColumns, 'measure').mockReturnValue(100);
		const onResize = vi.fn();
		ResizableColumns.attach('t', { mode: 'fit', step: 50, onResize });

		key(document.querySelector('.antilia-col-resizer')!, 'ArrowRight');

		expect(onResize).toHaveBeenCalledWith([120, 80]);
	});

	it('takes the options a table gave for itself', () => {
		ResizableColumns.tableOptions.t = { mode: 'stretch', proportions: [1, 3] };
		const element = table(['A', 'B']);
		ResizableColumns.attach('t', {});
		delete ResizableColumns.tableOptions.t;

		expect(ResizableColumns.instances.t.mode).toBe('stretch');
		expect(ResizableColumns.instances.t.proportions).toEqual([1, 3]);
		expect(element.classList.contains('antilia-resizable-columns-stretch')).toBe(true);
	});

	it('takes the handles away when detached', () => {
		table(['A', 'B']);
		ResizableColumns.attach('t');
		ResizableColumns.detach('t');

		expect(document.querySelectorAll('.antilia-col-resizer').length).toBe(0);
		expect(ResizableColumns.instances.t).toBeUndefined();
	});

	it('keeps the widths when detached, unless told to restore the table', () => {
		const element = table(['A', 'B']);
		ResizableColumns.attach('t', { mode: 'stretch', widths: [100, 300] });
		ResizableColumns.detach('t');

		expect(element.querySelectorAll('colgroup.antilia-resizable-colgroup').length).toBe(1);
		expect(element.style.width).toBe('400px');

		ResizableColumns.attach('t', { mode: 'stretch', widths: [100, 300] });
		ResizableColumns.detach('t', true);

		expect(element.querySelectorAll('colgroup').length).toBe(0);
		expect(element.className).toBe('');
		expect(element.style.width).toBe('');
		expect(element.style.tableLayout).toBe('');
	});

	it('lays a hidden table out when it is shown, not with the no widths it has while hidden', () => {
		const element = table(['A', 'B']);
		let shown = false;
		vi.spyOn(element, 'getClientRects').mockImplementation(() =>
			(shown ? [{}] : []) as unknown as DOMRectList);
		const cells = Array.from(element.tHead!.rows[0].cells);
		cells.forEach((cell, i) => vi.spyOn(cell, 'getBoundingClientRect').mockImplementation(() =>
			({ width: shown ? 100 * (i + 1) : 0 }) as DOMRect));
		// the table's own, waiting for it to be shown, and the one following its parent
		const observed: (() => void)[] = [];
		const disconnect = vi.fn();
		vi.stubGlobal('ResizeObserver', class {
			constructor(callback: () => void) {
				observed.push(callback);
			}

			observe(): void {}

			disconnect = disconnect;
		});
		try {
			ResizableColumns.attach('t', { mode: 'stretch' });

			expect(element.querySelector('colgroup')).toBeNull();
			expect(element.style.width).toBe('');

			shown = true;
			observed.forEach((callback) => callback());

			expect(Array.from(element.querySelectorAll('col')).map((col) => col.style.width))
				.toEqual(['100px', '200px']);
			expect(element.style.width).toBe('300px');
			expect(disconnect).toHaveBeenCalled();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('fits the columns to the parent again when the parent changes width, not only the window', () => {
		const element = table(['A', 'B']);
		const parent = element.parentElement!;
		let width = 400;
		vi.spyOn(parent, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect);
		const observers: (() => void)[] = [];
		const disconnect = vi.fn();
		vi.stubGlobal('ResizeObserver', class {
			constructor(callback: () => void) {
				observers.push(callback);
			}

			observe(): void {}

			disconnect = disconnect;
		});
		try {
			ResizableColumns.attach('t', { mode: 'stretch', adjustToParent: true,
				proportions: [1, 3] });
			const widths = () => Array.from(element.querySelectorAll('col'), (col) => col.style.width);
			expect(widths()).toEqual(['100px', '300px']);

			// a split panel gives the pane its width, and the window stays as it was
			width = 800;
			observers.forEach((observer) => observer());

			expect(widths()).toEqual(['200px', '600px']);
			expect(element.style.width).toBe('800px');

			ResizableColumns.detach('t');
			expect(disconnect).toHaveBeenCalled();
		} finally {
			vi.unstubAllGlobals();
		}
	});

	it('shares a width among columns, none narrower than its minimum', () => {
		expect(ResizableColumns.fitWithin([1, 1, 2], 400, [0, 0, 0])).toEqual([100, 100, 200]);
		const widths = ResizableColumns.fitWithin([1, 1, 2], 400, [160, 0, 0]);
		expect(widths.map(Math.round)).toEqual([160, 80, 160]);
		// the minimums need more than there is: the table gets wider
		expect(ResizableColumns.fitWithin([1, 3], 100, [80, 90])).toEqual([80, 90]);
	});

	it('keeps the columns at their data-min-width, the table getting wider than its parent', () => {
		const element = table(['A', 'B', 'C'], ['data-min-width="150"', '', 'data-min-width="x"']);
		const parent = element.parentElement!;
		let width = 300;
		vi.spyOn(parent, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect);
		ResizableColumns.attach('t', { mode: 'stretch', adjustToParent: true,
			proportions: [1, 1, 1] });
		const widths = () => Array.from(element.querySelectorAll('col'), (col) => col.style.width);

		expect(ResizableColumns.instances.t.minimums()).toEqual([150, 0, 0]);
		// the others give what the first needs, down to the narrowest a column is resized to
		expect(widths()).toEqual(['150px', '80px', '80px']);
		expect(element.style.width).toBe('310px');
		// wider than its parent, which scrolls it
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(true);
		expect(element.style.getPropertyValue('--antilia-resizable-columns-parent-width'))
			.toBe('300px');

		width = 900;
		ResizableColumns.instances.t.refit();
		expect(widths()).toEqual(['300px', '300px', '300px']);
		expect(element.style.width).toBe('900px');
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(false);
		expect(element.style.getPropertyValue('--antilia-resizable-columns-parent-width'))
			.toBe('');
	});

	it('takes the table\'s own borders, padding and spacing off the width its columns share', () => {
		const element = table(['A', 'B']);
		const parent = element.parentElement!;
		let width = 400;
		vi.spyOn(parent, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect);
		// the browser gives the columns the widths of their cols, and the table 10 pixels more:
		// its borders of 1 pixel and the border spacing of 2 pixels around and between the columns
		let shown = true;
		const cells = Array.from(element.tHead!.rows[0].cells);
		const cellWidth = (cell: HTMLTableCellElement) => !shown ? 0 :
			parseFloat(element.querySelectorAll('col')[cell.cellIndex]?.style.width ?? '') || 100;
		cells.forEach((cell) => vi.spyOn(cell, 'getBoundingClientRect').mockImplementation(() =>
			({ width: cellWidth(cell) }) as DOMRect));
		vi.spyOn(element, 'getBoundingClientRect').mockImplementation(() =>
			({ width: shown ? cells.reduce((total, cell) => total + cellWidth(cell), 10) : 0 }) as DOMRect);
		const widths = () => Array.from(element.querySelectorAll('col'), (col) => col.style.width);

		ResizableColumns.attach('t', { mode: 'stretch', adjustToParent: true,
			proportions: [1, 3] });

		expect(ResizableColumns.instances.t.overhead()).toBe(10);
		expect(widths()).toEqual(['97.5px', '292.5px']);
		// as wide as its parent, borders and all: not wider, so its parent does not scroll
		expect(element.style.width).toBe('400px');
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(false);

		// hidden, the table keeps the overhead it had
		shown = false;
		width = 800;
		ResizableColumns.instances.t.refit();
		expect(ResizableColumns.instances.t.overhead()).toBe(10);
		expect(widths()).toEqual(['197.5px', '592.5px']);

		// a parent narrower than the columns and the overhead: the table is wider
		shown = true;
		width = 400;
		ResizableColumns.instances.t.apply([300, 95]);
		expect(element.style.width).toBe('405px');
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(true);
	});

	it('marks a table the user stretched wider than its parent, until it is restored', () => {
		const element = table(['A', 'B']);
		const parent = element.parentElement!;
		let width = 500;
		vi.spyOn(parent, 'getBoundingClientRect').mockImplementation(() => ({ width }) as DOMRect);
		ResizableColumns.attach('t', { mode: 'stretch', widths: [200, 200] });
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(false);

		width = 350;
		ResizableColumns.instances.t.refit();
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(true);
		expect(element.style.getPropertyValue('--antilia-resizable-columns-parent-width'))
			.toBe('350px');

		ResizableColumns.detach('t', true);
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(false);
		expect(element.style.getPropertyValue('--antilia-resizable-columns-parent-width'))
			.toBe('');

		// in 'fit' mode the table keeps the width of its parent
		ResizableColumns.attach('t', { mode: 'fit', widths: [200, 200] });
		expect(element.classList.contains('antilia-resizable-columns-wider')).toBe(false);
	});

	it('keeps the columns laid out by their content at their data-min-width', () => {
		const element = table(['A', 'B'], ['data-min-width="120"', '']);
		vi.spyOn(ResizableColumns, 'measure').mockReturnValue(50);
		ResizableColumns.attach('t', { mode: 'stretch' });

		expect(Array.from(element.querySelectorAll('col'), (col) => col.style.width))
			.toEqual(['120px', '50px']);
	});

	it('gives a skipped cell a col of its pixels, and the columns shares without calc()', () => {
		const element = table(['A', 'B', ''], ['', '', 'data-resizable-skip']);
		vi.spyOn(ResizableColumns, 'measure').mockImplementation((cell) =>
			(cell.hasAttribute('data-resizable-skip') ? 42 : 100));
		ResizableColumns.attach('t', { mode: 'fit', widths: [100, 300] });

		const cols = Array.from(element.querySelectorAll('col'));
		expect(cols.map((col) => col.style.width)).toEqual(['25%', '75%', '42px']);
		expect(cols[2].hasAttribute('data-resizable-skip')).toBe(true);
		expect(ResizableColumns.instances.t.cols()).toEqual(cols.slice(0, 2));

		ResizableColumns.attach('t', { mode: 'stretch', widths: [100, 300] });
		expect(Array.from(element.querySelectorAll('col'), (col) => col.style.width))
			.toEqual(['100px', '300px', '42px']);
		expect(element.style.width).toBe('442px');
	});

	it('keeps a table as wide as its parent in stretch mode, its empty last cell taking the rest', () => {
		const element = table(['', 'A', 'B', ''],
			['data-resizable-skip', '', '', 'data-resizable-skip']);
		vi.spyOn(ResizableColumns, 'measure').mockImplementation((cell) =>
			(cell.hasAttribute('data-resizable-skip') ? 42 : 100));
		ResizableColumns.attach('t', { mode: 'stretch', adjustToParent: true, widths: [100, 300] });

		const cols = Array.from(element.querySelectorAll('col'));
		// the empty last cell has no width of its own, the first skipped one its pixels
		expect(cols.map((col) => col.style.width)).toEqual(['42px', '100px', '300px', '']);
		// at least as wide as the parent, or as the columns and 48 pixels for the empty cell
		expect(element.style.width).toBe('max(100%, 490px)');

		// not as wide as its parent, the table takes its columns' width
		ResizableColumns.attach('t', { mode: 'stretch', widths: [100, 300] });
		expect(Array.from(element.querySelectorAll('col'), (col) => col.style.width))
			.toEqual(['42px', '100px', '300px', '42px']);
		expect(element.style.width).toBe('484px');
	});

	it('marks a table whose columns were laid out, until it is restored', () => {
		const element = table(['A', 'B']);
		ResizableColumns.attach('t', { mode: 'stretch', widths: [100, 300] });

		expect(element.classList.contains('antilia-resizable-columns-laid-out')).toBe(true);
		ResizableColumns.detach('t', true);
		expect(element.classList.contains('antilia-resizable-columns-laid-out')).toBe(false);
	});

	it('keeps the widths of a table rendered again, if asked and its columns are the same', () => {
		table(['A', 'B']);
		vi.spyOn(ResizableColumns, 'measure').mockReturnValue(100);
		ResizableColumns.attach('t', { mode: 'stretch', step: 10, keepWidths: true });
		key(document.querySelector('.antilia-col-resizer')!, 'ArrowRight');
		const widths = () => Array.from(document.querySelectorAll('col'), (col) => col.style.width);
		expect(widths()).toEqual(['110px', '100px']);

		table(['A', 'B']);
		ResizableColumns.attach('t', { mode: 'stretch', keepWidths: true });
		expect(widths()).toEqual(['110px', '100px']);
		expect(ResizableColumns.instances.t.sized).toBe(false);

		table(['A', 'C']);
		ResizableColumns.attach('t', { mode: 'stretch', keepWidths: true });
		expect(widths()).toEqual(['100px', '100px']);

		ResizableColumns.attach('t', { mode: 'stretch' });
		table(['A', 'C']);
		ResizableColumns.attach('t', { mode: 'stretch' });
		expect(widths()).toEqual(['100px', '100px']);
	});

	it('keeps the guide inside the box the table scrolls in', () => {
		const element = table(['A', 'B']);
		const box = document.createElement('div');
		box.style.overflowY = 'auto';
		document.body.appendChild(box);
		box.appendChild(element);
		const rect = (top: number, bottom: number) =>
			({ top, bottom, left: 0, right: 100, width: 100, height: bottom - top }) as DOMRect;
		vi.spyOn(element.tHead!.rows[0], 'getBoundingClientRect').mockReturnValue(rect(100, 130));
		vi.spyOn(element.tBodies[0], 'getBoundingClientRect').mockReturnValue(rect(130, 2000));
		vi.spyOn(box, 'getBoundingClientRect').mockReturnValue(rect(100, 500));
		vi.spyOn(box, 'clientHeight', 'get').mockReturnValue(400);
		ResizableColumns.attach('t');

		ResizableColumns.instances.t.startDrag(0, 1, 50);

		const guide = document.querySelector<HTMLElement>('.antilia-col-resize-guide')!;
		expect(guide.style.top).toBe('100px');
		expect(guide.style.height).toBe('400px');
		ResizableColumns.instances.t.endDrag(false);
	});
});
