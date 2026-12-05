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
 * The drop-down: @antilia/core's Dropdown drawn over the <select> the server writes inside its wrapper,
 * <div class="antilia-dropdown">, which is the widget's element. The select stays in the form, out of sight, and holds
 * the choice; its change, which the drop-down fires, reaches the wrapper, so an Ajax update of the field happens as
 * with the browser's own select.
 */

import { Dropdown, type DropdownOptions } from '../../dropdown.js';

import { define, type Started } from '../mount.js';

/**
 * Draws the drop-down of the select inside a wrapper.
 *
 * @param wrapper the wrapper, the widget's element
 * @param options the texts and when to show the filter, as antilia_widgets::DropdownOptions writes them
 * @returns what takes the drop-down away again, or nothing when the wrapper holds no select
 */
export function startDropdown(wrapper: HTMLElement, options: DropdownOptions | null): Started | undefined {
	const select = wrapper.querySelector<HTMLSelectElement>(':scope > select');
	if (!select) {
		return undefined;
	}
	const dropdown = new Dropdown(select, options ?? {});
	return { destroy: () => dropdown.destroy() };
}

define('dropdown', startDropdown);
