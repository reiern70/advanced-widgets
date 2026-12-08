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
 * antilia-palette.js: the palettes of @antilia/rendered on the markup PaletteBehavior writes, started with the Wicket
 * adapter once the document is ready, their lists given the scroll bars of Wicket.Scrollbar when the page has them;
 * and Wicket.Palette, whose matchers are those a palette's data-match names, where an IPaletteMatcher puts its own.
 */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { paletteMatchers, startPalettes } from '@antilia/rendered/palette';

import type { ScrollbarHandle, ScrollbarOptions } from '../scrollbar.js';
import { wicket } from './host.js';

interface ScrollbarGlobal {
	attach(element: HTMLElement, options: ScrollbarOptions): ScrollbarHandle | undefined;
}

/** The lists of the palettes. */
const LISTS = '[data-antilia-palette] > .antilia-palette-side > .antilia-scrollbar > .antilia-palette-list';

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

const Wicket = wicket();
if (Wicket.Palette === undefined) {
	Wicket.Palette = {
		matchers: paletteMatchers,
		/** @deprecated PaletteBehavior writes the palette on the server: nothing to attach. */
		attach(): null {
			return null;
		}
	};
	const start = (): void => {
		const adapter = wicketAdapter();
		startPalettes(adapter);
		scrollbars(document);
		adapter.onNodeAdded((element) => scrollbars(element));
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
