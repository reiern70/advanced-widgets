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
 * The menu (#203): a menu bar along the top of a page or down its side, its drop-downs and their submenus, with
 * @antilia/core's Menu. The server writes the items, as Wicket, React and Svelte render them for the core: the bar,
 * ul.antilia-menu-list, each item a link of the class antilia-menu-link, or antilia-menu-submenu-link in a submenu,
 * with its icon and its label, the submenus next to their items, written hidden, and the separators; aria-current marks
 * the item of the page shown, aria-disabled one the user cannot choose. Here the core gives them their roles, opens
 * and closes the submenus, by the pointer and the keys, and places those popping up.
 *
 * An item is a link to a page, which the browser follows, or an event of the menu: a link too, whose href sends the
 * event without the client and whose data-bails-on-click the client sends by Ajax, as any of Bails' links. A click on
 * either, or Enter or Space on it, is the browser's and the client's: the menu only closes its submenus.
 */

import { Menu, type MenuDesign, type MenuOrientation } from '../../menu.js';

import { define, type Started } from '../mount.js';

/** The options of the menu, as antilia_widgets::menu::MenuOptions writes them. */
export interface MenuOptions {
	/** horizontal for the bar along the top, vertical for down the side. */
	orientation?: MenuOrientation;
	/** How the menu is drawn. */
	design?: MenuDesign;
	/** Whether the submenus of a menu down the side open in place, pushing the items after them down. */
	inline?: boolean;
	/** Whether the submenus of the bar open as the pointer rests on their items, not only on a click. */
	openOnHover?: boolean;
	/** The accessible name of the bar, in the page's language. */
	label?: string;
}

/**
 * Starts the menu on an element.
 *
 * @param element the menu's element, with its bar
 * @param options the layout, the design, how the submenus open and the bar's name
 * @returns what stops it
 */
export function startMenu(element: HTMLElement, options: MenuOptions | null): Started {
	const menu = new Menu(element, {
		orientation: options?.orientation,
		design: options?.design,
		inline: options?.inline,
		openOnHover: options?.openOnHover,
		label: options?.label
	});
	return { destroy: () => menu.destroy() };
}

define('menu', startMenu);
