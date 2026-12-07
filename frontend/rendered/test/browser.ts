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
 * What browsers have and jsdom has not, enough for the modules that show their lists in the top layer: the popover API
 * (showPopover, hidePopover, :popover-open; jsdom draws no popover, so one not hidden is drawn, and its fields take the
 * focus) and scrollIntoView, which scrolls nothing here.
 */

/** The elements shown as popovers. */
const shown = new WeakSet<Element>();

/** Gives jsdom the popover API and scrollIntoView, until the function returned takes them away. */
export function installBrowser(): () => void {
	const matches = Element.prototype.matches;
	const prototype = HTMLElement.prototype as unknown as Record<string, unknown>;
	Element.prototype.matches = function (this: Element, selector: string): boolean {
		return selector === ':popover-open' ? shown.has(this) : matches.call(this, selector);
	} as typeof matches;
	prototype.showPopover = function (this: HTMLElement): void {
		if (!this.hasAttribute('popover')) {
			throw new DOMException('Not a popover', 'NotSupportedError');
		}
		shown.add(this);
	};
	prototype.hidePopover = function (this: HTMLElement): void {
		shown.delete(this);
	};
	const drawn = document.createElement('style');
	drawn.textContent = '[popover]:not([hidden]) { display: block !important; }';
	document.head.append(drawn);
	const scroll = Element.prototype.scrollIntoView;
	Element.prototype.scrollIntoView = function (): void {
		// nothing scrolls in jsdom
	};
	return () => {
		drawn.remove();
		Element.prototype.matches = matches;
		Element.prototype.scrollIntoView = scroll;
		delete prototype.showPopover;
		delete prototype.hidePopover;
	};
}
