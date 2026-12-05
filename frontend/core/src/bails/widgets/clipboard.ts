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
 * The copy-to-clipboard button: an element that copies a text when it is clicked, or double clicked, and shows a
 * check mark in place of its label once it did, with @antilia/core's Clipboard and styles/bails/clipboard.css.
 */

import { Clipboard } from '../../clipboard.js';

import { define, type Started } from '../mount.js';

/** The options of a clipboard, as antilia_widgets::ClipboardOptions writes them. */
export interface ClipboardOptions {
	/** The text to copy. */
	text: string;
	/** The event that copies: click or dblclick. */
	on?: 'click' | 'dblclick';
	/** What screen readers read once the text is copied; Clipboard.copiedMessage when left out. */
	copied?: string | null;
}

/**
 * Makes an element copy its text.
 *
 * @param element the element
 * @param options what it copies, and when
 * @returns what stops it
 */
export function startClipboard(element: HTMLElement, options: ClipboardOptions): Started {
	element.setAttribute('data-antilia-copy', options.text);
	if (options.on === 'dblclick') {
		element.setAttribute('data-antilia-copy-on', 'dblclick');
	} else {
		element.removeAttribute('data-antilia-copy-on');
	}
	if (options.copied) {
		Clipboard.copiedMessage = options.copied;
	}
	const detach = Clipboard.attach(element);
	return { destroy: detach };
}

define('clipboard', startClipboard);
