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
 * antilia-dropdown.js: the drop-downs of @antilia/rendered on the markup DropdownBehavior writes, started with the
 * Wicket adapter once the document is ready, their lists given the scroll bars of Wicket.Scrollbar when the page has
 * them; and Wicket.Dropdown, deprecated: attach(id) does nothing, as the server writes the drop-down, and
 * of(select).update() shows what a script chose in the select.
 */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startDropdowns } from '@antilia/rendered/dropdown';

import type { ScrollbarHandle, ScrollbarOptions } from '../scrollbar.js';
import { wicket } from './host.js';

interface ScrollbarGlobal {
	attach(element: HTMLElement, options: ScrollbarOptions): ScrollbarHandle | undefined;
}

/** The lists of the drop-downs. */
const LISTS = '[data-antilia-dropdown] > .antilia-dropdown-menu .antilia-dropdown-list';

/** What Wicket.Dropdown.of(select) gives, deprecated. */
export interface DropdownHandle {
	/** Shows in the drop-down the options a script chose in its select. */
	update(): void;
}

/** Gives the lists in `root`, or `root` itself, the scroll bars of Wicket.Scrollbar, when the page has them. */
function scrollbars(root: Element | Document): void {
	const Scrollbar = window.Wicket?.Scrollbar as ScrollbarGlobal | undefined;
	if (!Scrollbar?.attach) {
		return;
	}
	const lists = Array.from(root.querySelectorAll<HTMLElement>(LISTS));
	if (root instanceof HTMLElement && root.matches(LISTS)) {
		lists.unshift(root);
	}
	for (const list of lists) {
		Scrollbar.attach(list, { axis: 'y' });
	}
}

/** @returns the select of a drop-down, by itself or its id; null for anything else */
function selectOf(select: HTMLSelectElement | string | null | undefined): HTMLSelectElement | null {
	const element = typeof select === 'string' ? document.getElementById(select) : select;
	return element instanceof HTMLSelectElement && element.parentElement?.hasAttribute('data-antilia-dropdown') ?
		element : null;
}

const Wicket = wicket();
if (Wicket.Dropdown === undefined) {
	Wicket.Dropdown = {
		/** @deprecated DropdownBehavior writes the drop-down on the server: nothing to attach. */
		attach(): null {
			return null;
		},
		/**
		 * @deprecated choose in the select and mark its options selected: the drop-down shows them.
		 * @returns the drop-down of the select, null for none
		 */
		of(select: HTMLSelectElement | string | null | undefined): DropdownHandle | null {
			const element = selectOf(select);
			return element ? {
				update(): void {
					// the module follows the options' selected attributes, as an update of the server writes them
					for (const option of Array.from(element.options)) {
						option.toggleAttribute('selected', option.selected);
					}
				}
			} : null;
		}
	};
	const start = (): void => {
		const adapter = wicketAdapter();
		startDropdowns(adapter);
		scrollbars(document);
		adapter.onNodeAdded((element) => scrollbars(element));
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
