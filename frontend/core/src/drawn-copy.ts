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
 * A picture of an element made of elements: a copy that looks as the element does where it is, put
 * anywhere in the page, and that does nothing. What a column drags along is one of its header cell.
 */

const SVG = 'http://www.w3.org/2000/svg';

/** The most elements a copy has. */
const MOST_ELEMENTS = 200;

/** What is left out of a copy: what runs, loads a page, plays or lies in a layer of its own. */
const LEFT_OUT = 'script, style, link, template, slot, iframe, object, embed, audio, video, ' +
	'canvas, dialog, [popover]';

/** The attributes an HTML element is drawn by, the only ones its copy has. */
const DRAWN_BY = ['class', 'type', 'value', 'checked', 'disabled', 'placeholder', 'src', 'srcset',
	'sizes', 'alt', 'width', 'height', 'rows', 'cols', 'dir', 'lang'];

/** The attributes the copy of an SVG element does not have. */
const NOT_IN_SVG = /^(id|style|tabindex|on.*|data-.*|(xlink:)?href)$/i;

/** The styles of a copy that are not those of its element. */
const STILL: Record<string, string> = {
	'animation': 'none',
	'pointer-events': 'none',
	'transition': 'none',
	'view-transition-name': 'none'
};

function emptyCopy(source: Element): HTMLElement | SVGElement {
	const svg = source.namespaceURI === SVG;
	if (!svg && (source.localName.includes('-') || source.hasAttribute('is'))) {
		// the copy of a custom element would run its code
		const span = source.ownerDocument.createElement('span');
		span.className = source.className;
		return span;
	}
	const copy = source.cloneNode(false) as HTMLElement | SVGElement;
	copy.getAttributeNames()
		.filter((name) => svg ? NOT_IN_SVG.test(name) : !DRAWN_BY.includes(name))
		.forEach((name) => copy.removeAttribute(name));
	return copy;
}

/**
 * Copies an element with its computed styles, without ids, names, links and handlers.
 *
 * @param source the element, in the page
 * @param leaveOut a selector of what else in it to leave out
 * @returns the copy, or undefined for an element that is not shown or is left out
 */
export function drawnCopy(source: Element, leaveOut?: string): HTMLElement | SVGElement | undefined {
	const skipped = leaveOut ? LEFT_OUT + ', ' + leaveOut : LEFT_OUT;
	let left = MOST_ELEMENTS;
	const copyOf = (element: Element): HTMLElement | SVGElement | undefined => {
		const styles = window.getComputedStyle(element);
		if (left <= 0 || styles.display === 'none' || element.matches(skipped)) {
			return undefined;
		}
		left--;
		const copy = emptyCopy(element);
		for (let i = 0; i < styles.length; i++) {
			copy.style.setProperty(styles[i], styles.getPropertyValue(styles[i]));
		}
		Object.keys(STILL).forEach((name) => copy.style.setProperty(name, STILL[name]));
		element.childNodes.forEach((child) => {
			if (child.nodeType === Node.TEXT_NODE) {
				copy.append(child.nodeValue ?? '');
			} else if (child.nodeType === Node.ELEMENT_NODE) {
				const inner = copyOf(child as Element);
				if (inner) {
					copy.append(inner);
				}
			}
		});
		if (element instanceof HTMLSelectElement) {
			(copy as HTMLSelectElement).selectedIndex = element.selectedIndex;
		}
		return copy;
	};
	return copyOf(source);
}

/**
 * Draws behind an element what is behind another one: the colors and gradients of the elements
 * around that one, on the color of the page.
 *
 * @param element the element to draw on
 * @param source the element whose surroundings are drawn
 */
export function drawBackdrop(element: HTMLElement, source: Element): void {
	const layers: string[] = [];
	for (let around = source.parentElement; around; around = around.parentElement) {
		const { backgroundColor, backgroundImage } = window.getComputedStyle(around);
		if (backgroundImage.includes('gradient(') && !backgroundImage.includes('url(')) {
			layers.push(backgroundImage);
		}
		if (backgroundColor && backgroundColor !== 'transparent' &&
			backgroundColor !== 'rgba(0, 0, 0, 0)') {
			layers.push(`linear-gradient(${backgroundColor}, ${backgroundColor})`);
		}
	}
	element.style.colorScheme = window.getComputedStyle(source).colorScheme;
	element.style.backgroundColor = 'Canvas';
	element.style.backgroundImage = layers.join(', ');
}
