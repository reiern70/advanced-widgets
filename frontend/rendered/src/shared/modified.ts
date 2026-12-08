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
 * Whether a part of the page has changes not saved, which the tabs' and the dialogs' modules share: `data-modified` on
 * the part or an element in it says so ("", "true"), keeps a region out ("false") or leaves it to its fields ("auto"),
 * else a field whose value is not the one the server wrote. It is no module of its own.
 */

/** The attribute that says whether there are changes. */
export const MODIFIED_ATTRIBUTE = 'data-modified';

/** The fields whose values may change. */
const FIELDS = 'input, textarea, select';

/** What data-modified says around `node`, up to `part`. */
function regionOf(node: Element | null, part: Element): string | null {
	for (let at = node; at; at = at.parentElement) {
		const said = at.getAttribute(MODIFIED_ATTRIBUTE);
		if (said === 'false' || said === 'auto') {
			return said;
		}
		if (at === part) {
			return null;
		}
	}
	return null;
}

/** Whether the value of `field` is not the one the server wrote. */
function changed(field: Element): boolean {
	const name = field.tagName;
	if (name === 'INPUT') {
		const input = field as HTMLInputElement;
		if (input.type === 'checkbox' || input.type === 'radio') {
			return input.checked !== input.defaultChecked;
		}
		const valued = !['button', 'submit', 'reset', 'image', 'hidden', 'file'].includes(input.type);
		return valued && input.value !== input.defaultValue;
	}
	if (name === 'TEXTAREA') {
		const area = field as HTMLTextAreaElement;
		return area.value !== area.defaultValue;
	}
	if (name === 'SELECT') {
		const options = Array.from((field as HTMLSelectElement).options);
		if (!(field as HTMLSelectElement).multiple && !options.some((option) => option.defaultSelected)) {
			return (field as HTMLSelectElement).selectedIndex > 0;
		}
		return options.some((option) => option.selected !== option.defaultSelected);
	}
	return false;
}

/** Whether `part` has changes not saved. */
export function modifiedIn(part: Element): boolean {
	const marks = [part, ...Array.from(part.querySelectorAll(`[${MODIFIED_ATTRIBUTE}]`))];
	if (marks.some((mark) => ['', 'true'].includes(mark.getAttribute(MODIFIED_ATTRIBUTE) ?? 'false')
		&& regionOf(mark === part ? null : mark.parentElement, part) !== 'false')) {
		return true;
	}
	const fields = Array.from(part.querySelectorAll(FIELDS));
	return fields.some((field) => regionOf(field, part) !== 'false' && changed(field));
}
