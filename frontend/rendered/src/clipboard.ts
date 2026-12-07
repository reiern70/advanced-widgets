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
 * The copy buttons whose markup a server writes (contract/clipboard.json): a click, or a double click, copies the text
 * of data-antilia-copy, shows a copy of the template's check mark for a while and puts data-antilia-copied into the
 * page's one status. It writes no markup and no text as markup: it clones the server's template and sets texts. A
 * server's answer copies a text of its own by calling COPY_CALL.
 */

import type { Adapter, Unsubscribe } from './adapter.js';

/** The attribute of a copy button, whose value is the text to copy. */
export const COPY = 'data-antilia-copy';

/** The attribute that names the event that copies, when it is not a click. */
export const COPY_ON = 'data-antilia-copy-on';

/** The attribute of what screen readers read once the text is copied. */
export const COPIED = 'data-antilia-copied';

/** The attribute of the classes the button takes while it shows its check mark. */
export const HOST_CLASS = 'data-antilia-host-class';

/** The class of the check mark. */
const MARK = 'antilia-clipboard-copied';

/** The class of the <textarea> the text is copied from where navigator.clipboard cannot write it. */
const BUFFER = 'antilia-clipboard-buffer';

/** The id of the page's one status. */
export const STATUS = 'antilia-clipboard-status';

/** How long the check mark shows, in milliseconds. */
export const SHOWN = 1500;

/** The name of the function an answer calls to copy a text, its field text. */
export const COPY_CALL = 'antilia.clipboard.copy';

/** The longest text an answer copies, in characters; a longer one is refused. */
export const MAX_TEXT = 64 * 1024;

/** What a button shows: its check mark, the classes it took for it, and the timer that takes them away. */
interface Shown {
	mark: Element;
	added: string[];
	timer: number;
}

const shown = new WeakMap<HTMLElement, Shown>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The window of the document. */
function windowOf(page: Document): Window & typeof globalThis {
	return (page.defaultView ?? window) as Window & typeof globalThis;
}

/** The part of the button's template the selector finds, copied; null when it has none. */
function copyOf(button: Element, selector: string): Element | null {
	const template = button.querySelector<HTMLTemplateElement>(':scope > template');
	const part = template?.content.querySelector(selector)?.cloneNode(true);
	return part instanceof Element ? part : null;
}

/** The page's status, added from the button's template when the page has none yet. */
function status(button: Element): HTMLElement | null {
	const page = button.ownerDocument;
	const found = page.getElementById(STATUS);
	if (found) {
		return found;
	}
	const made = copyOf(button, '[role="status"]');
	if (!(made instanceof HTMLElement) || !page.body) {
		return null;
	}
	made.id = STATUS;
	page.body.append(made);
	return made;
}

/** Adds the page's status from the first copy button in the root, if any. */
function start(root: ParentNode): void {
	const button = root instanceof Element && root.matches(`[${COPY}]`) ? root : root.querySelector(`[${COPY}]`);
	if (button) {
		status(button);
	}
}

/** Puts the text into a hidden <textarea> and copies it from there; gives the focus back to the button, if any. */
function copyThroughBuffer(text: string, page: Document, button?: HTMLElement): void {
	const before = page.activeElement;
	const buffer = page.createElement('textarea');
	buffer.className = BUFFER;
	buffer.value = text;
	buffer.readOnly = true;
	buffer.tabIndex = -1;
	buffer.setAttribute('aria-hidden', 'true');
	page.body.append(buffer);
	try {
		buffer.select();
		if (!page.execCommand('copy')) {
			throw new Error('the browser copies nothing');
		}
	} finally {
		buffer.remove();
		button?.focus({ preventScroll: true });
		if (page.activeElement !== button && before instanceof HTMLElement) {
			before.focus({ preventScroll: true });
		}
	}
}

/** Copies the text: with navigator.clipboard where the browser has it and lets it write, else through a buffer. */
async function write(text: string, page: Document, button?: HTMLElement): Promise<void> {
	const clipboard: Clipboard | undefined = windowOf(page).navigator.clipboard;
	if (clipboard && typeof clipboard.writeText === 'function') {
		try {
			await clipboard.writeText(text);
			return;
		} catch {
			// refused, as a page that is not in focus is: the buffer may still copy it
		}
	}
	copyThroughBuffer(text, page, button);
}

/** Shows the check mark in the button for a while, with the look's classes; a second copy starts the while again. */
function showMark(button: HTMLElement): void {
	const view = windowOf(button.ownerDocument);
	const before = shown.get(button);
	if (before) {
		view.clearTimeout(before.timer);
		before.mark.remove();
		button.classList.remove(...before.added);
	}
	const mark = copyOf(button, `.${MARK}`);
	if (!mark) {
		return;
	}
	const classes = (button.getAttribute(HOST_CLASS) ?? '').split(/\s+/).filter((name) => name !== '');
	const added = classes.filter((name) => !button.classList.contains(name));
	button.classList.add(...added);
	button.append(mark);
	const timer = view.setTimeout(() => {
		mark.remove();
		button.classList.remove(...added);
		shown.delete(button);
	}, SHOWN);
	shown.set(button, { mark, added, timer });
}

/** Copies the text of the button, then shows its mark and tells screen readers. */
async function copy(button: HTMLElement): Promise<void> {
	const text = button.getAttribute(COPY) ?? '';
	try {
		await write(text, button.ownerDocument, button);
	} catch (problem) {
		console.error('@antilia/rendered: the text could not be copied', problem);
		return;
	}
	showMark(button);
	const region = status(button);
	if (region) {
		region.textContent = button.getAttribute(COPIED) ?? '';
	}
}

/** Copies the text an answer sent, a string of MAX_TEXT characters at most, without a mark or a word to readers. */
async function copySent(page: Document, sent: unknown): Promise<void> {
	const text = typeof sent === 'object' && sent !== null ? (sent as { text?: unknown }).text : undefined;
	if (typeof text !== 'string') {
		return;
	}
	if (text.length > MAX_TEXT) {
		console.error(`@antilia/rendered: a text of ${text.length} characters is not copied, more than ${MAX_TEXT}`);
		return;
	}
	try {
		await write(text, page);
	} catch (problem) {
		console.error('@antilia/rendered: the text could not be copied', problem);
	}
}

/** A click or a double click: copies when it is the event of the copy button it is in. */
function onEvent(event: Event): void {
	const target = event.target;
	const button = target instanceof Element ? target.closest<HTMLElement>(`[${COPY}]`) : null;
	if (!button || (button.getAttribute(COPY_ON) ?? 'click') !== event.type) {
		return;
	}
	if (event.type === 'dblclick') {
		windowOf(button.ownerDocument).getSelection()?.removeAllRanges();
	}
	void copy(button);
}

/**
 * Starts the copy buttons of the document, those an update of the page brings too, and copies the texts the server's
 * answers send; once for a document.
 *
 * @param adapter the server's, which tells of the elements an update puts into the page and calls COPY_CALL
 * @param page the document
 * @returns stops them
 */
export function startClipboard(adapter: Adapter, page: Document = document): Unsubscribe {
	const running = started.get(page);
	if (running) {
		return running;
	}
	page.addEventListener('click', onEvent);
	page.addEventListener('dblclick', onEvent);
	const unsubscribe = [adapter.register(COPY_CALL, (sent) => void copySent(page, sent)), adapter.onNodeAdded(start)];
	start(page);
	const stop = (): void => {
		if (started.get(page) === stop) {
			started.delete(page);
			page.removeEventListener('click', onEvent);
			page.removeEventListener('dblclick', onEvent);
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(page, stop);
	return stop;
}
