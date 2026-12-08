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

/* antilia-autocomplete.js: @antilia/rendered's autocompletes with the Wicket adapter; Wicket.Autocomplete is deprecated. */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startAutocompletes } from '@antilia/rendered/autocomplete';

import type { ScrollbarHandle, ScrollbarOptions } from '../scrollbar.js';
import { wicket } from './host.js';

interface ScrollbarGlobal {
	attach(element: HTMLElement, options: ScrollbarOptions): ScrollbarHandle | undefined;
}

const LISTS = '[data-antilia-autocomplete] > .antilia-autocomplete-menu .antilia-autocomplete-list';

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

const Wicket = wicket();
if (Wicket.Autocomplete === undefined) {
	Wicket.Autocomplete = {
		/** @deprecated does nothing. */
		attach(): null {
			return null;
		},
		/** @deprecated does nothing. */
		of(): null {
			return null;
		},
		/** @deprecated does nothing. */
		submitOnChoose(): void {
			// data-submit
		}
	};
	const start = (): void => {
		const adapter = wicketAdapter();
		startAutocompletes(adapter);
		scrollbars(document);
		adapter.onNodeAdded((element) => scrollbars(element));
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
