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
 * The date picker: @antilia/core's DatePicker drawn over the <input> the server writes inside its wrapper,
 * <div class="antilia-datepicker">, which is the widget's element. The input stays in the form, out of sight, and
 * holds the value as ISO text, 2026-12-31 or 2026-12-31T14:30, as <input type="date"> and type="datetime-local" do;
 * its change, which the picker fires, reaches the wrapper.
 */

import { DatePicker, type DatePickerOptions } from '../../date-picker.js';

import { define, type Started } from '../mount.js';

/**
 * Draws the date picker of the input inside a wrapper.
 *
 * @param wrapper the wrapper, the widget's element
 * @param options the locale, the dates taken and the texts, as antilia_widgets::DatePickerOptions writes them
 * @returns what takes the picker away again, or nothing when the wrapper holds no input
 */
export function startDatePicker(wrapper: HTMLElement, options: DatePickerOptions | null): Started | undefined {
	const input = wrapper.querySelector<HTMLInputElement>(':scope > input');
	if (!input) {
		return undefined;
	}
	const picker = new DatePicker(input, options ?? {});
	return { destroy: () => picker.destroy() };
}

define('date-picker', startDatePicker);
