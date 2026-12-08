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

/* antilia-data-table.js: @antilia/rendered's data table on BeanBasedDynamicDataTable's markup. */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { measureColumns, startDataTable } from '@antilia/rendered/data-table';

import type { ResizableColumnsOptions } from '../resizable-columns.js';
import type { ScrollbarHandle, ScrollbarOptions } from '../scrollbar.js';
import { wicket } from './host.js';

interface ScrollbarGlobal {
	attach(element: HTMLElement, options: ScrollbarOptions): ScrollbarHandle | undefined;
}

interface ResizableColumnsGlobal {
	instances: Record<string, { adjustToParent: boolean } | undefined>;
	tableOptions: Record<string, ResizableColumnsOptions | undefined>;
}

const BODIES = 'table[data-antilia-table] .ant-data-table-body';

/** The elements in `root` matching `selector`, `root` too. */
function within(root: Element | Document, selector: string): HTMLElement[] {
	const found = Array.from(root.querySelectorAll<HTMLElement>(selector));
	if (root instanceof HTMLElement && root.matches(selector)) {
		found.unshift(root);
	}
	return found;
}

/** Gives the bodies in `root` Wicket's scroll bars, and their resizable columns the rows' measure. */
function arrange(root: Element | Document): void {
	const Scrollbar = window.Wicket?.Scrollbar as ScrollbarGlobal | undefined;
	const Resizable = window.Wicket?.ResizableColumns as ResizableColumnsGlobal | undefined;
	for (const body of within(root, BODIES)) {
		Scrollbar?.attach?.(body, { axis: 'y' });
		const id = body.closest('table[data-antilia-table]')?.id;
		if (Resizable && id) {
			Resizable.tableOptions[id] = {
				...Resizable.tableOptions[id],
				measure: (cells) => measureColumns(cells, Resizable.instances[id]?.adjustToParent)
			};
		}
	}
}

const Wicket = wicket();
if (Wicket.RenderedDataTable === undefined) {
	Wicket.RenderedDataTable = true;
	const start = (): void => {
		const adapter = wicketAdapter();
		arrange(document);
		adapter.onNodeAdded((element) => arrange(element));
		startDataTable(adapter);
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
