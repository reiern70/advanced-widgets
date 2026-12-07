/// <reference types="vite/client" />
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

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { type Adapter, noServer, type Unsubscribe } from '../src/adapter.js';
import { SHOWN, startClipboard, STATUS } from '../src/clipboard.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startClipboard as exported } from '../src/index.js';
import clipboard from '../contract/clipboard.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/clipboard/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = clipboard as Contract;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/clipboard/${name}`];
}

/** An adapter that records its listeners of new markup. */
function fake() {
	const listeners: Array<(element: Element) => void> = [];
	const unsubscribe = vi.fn();
	const adapter: Adapter = {
		...noServer,
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			listeners.push(listener);
			return unsubscribe;
		})
	};
	return { adapter, listeners, unsubscribe };
}

/** Lets the copies the events started end. */
async function settled(): Promise<void> {
	for (let i = 0; i < 10; i++) {
		await Promise.resolve();
	}
}

/** The copy button of the page. */
function button(): HTMLElement {
	return document.querySelector<HTMLElement>('[data-antilia-copy]')!;
}

/** Clicks or double-clicks the element, as a pointer does. */
function press(element: Element, type: 'click' | 'dblclick' = 'click'): void {
	element.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true }));
}

let writeText: ReturnType<typeof vi.fn<(text: string) => Promise<void>>>;
let stop: Unsubscribe | undefined;

/** Puts the fixture into the page and starts the copy buttons with the adapter. */
function page(name: string, adapter: Adapter = noServer): void {
	document.body.innerHTML = fixture(name);
	stop = startClipboard(adapter);
}

beforeEach(() => {
	vi.useFakeTimers();
	writeText = vi.fn(async (_text: string) => undefined);
	Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.useRealTimers();
	vi.restoreAllMocks();
	Reflect.deleteProperty(navigator, 'clipboard');
	Reflect.deleteProperty(document, 'execCommand');
	document.body.innerHTML = '';
});

describe('the copy buttons', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startClipboard);
	});

	it('add the page\'s status as they start, empty, so that the first copy is heard', () => {
		page('idle.html');

		const status = document.getElementById(STATUS)!;
		expect(status.parentElement).toBe(document.body);
		expect(status.getAttribute('role')).toBe('status');
		expect(status.className).toBe('antilia-clipboard-status');
		expect(status.textContent).toBe('');
		expect(checkFixture(CONTRACT, 'idle', document.body.innerHTML)).toEqual([]);
	});

	it('copy on a click, then show the check mark and tell screen readers: the contract\'s copied state', async () => {
		page('idle.html');

		press(button());
		await settled();

		expect(writeText).toHaveBeenCalledWith('A-1 "<&>\'');
		expect(checkFixture(CONTRACT, 'copied', document.body.innerHTML)).toEqual([]);
		expect(document.getElementById(STATUS)!.textContent).toBe('Copied');
	});

	it('take the mark and the classes away after a while: the contract\'s idle state again', async () => {
		page('idle.html');
		press(button());
		await settled();

		vi.advanceTimersByTime(SHOWN - 1);
		expect(checkFixture(CONTRACT, 'copied', document.body.innerHTML)).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(checkFixture(CONTRACT, 'idle', document.body.innerHTML)).toEqual([]);
		expect(button().className).toBe('');
	});

	it('start the while again on a second copy, with one mark', async () => {
		page('idle.html');
		press(button());
		await settled();
		vi.advanceTimersByTime(SHOWN - 500);

		press(button());
		await settled();
		vi.advanceTimersByTime(SHOWN - 1);
		expect(button().querySelectorAll(':scope > .antilia-clipboard-copied')).toHaveLength(1);
		expect(button().classList.contains('antilia-clipboard-host')).toBe(true);
		vi.advanceTimersByTime(1);
		expect(button().querySelector(':scope > .antilia-clipboard-copied')).toBeNull();
	});

	it('keep the classes the element had before, and take each class of the look', async () => {
		page('idle.html');
		button().className = 'antilia-clipboard-host';
		button().setAttribute('data-antilia-host-class', ' antilia-clipboard-host  shown ');

		press(button());
		await settled();
		expect(button().className).toBe('antilia-clipboard-host shown');
		vi.advanceTimersByTime(SHOWN);
		expect(button().className).toBe('antilia-clipboard-host');
	});

	it('copy a cell on a double click, not on a click, and leave nothing selected', async () => {
		page('idle-dblclick.html');
		const label = button().querySelector('b')!;
		const selection = window.getSelection()!;
		selection.selectAllChildren(label);

		press(label);
		await settled();
		expect(writeText).not.toHaveBeenCalled();

		press(label, 'dblclick');
		await settled();
		expect(writeText).toHaveBeenCalledWith('A-1');
		expect(selection.rangeCount).toBe(0);
		expect(checkFixture(CONTRACT, 'copied', document.body.innerHTML)).toEqual([]);
	});

	it('copy nothing on a double click of a button that copies on a click, nor on a click outside', async () => {
		page('idle.html');
		document.body.insertAdjacentHTML('beforeend', '<p>Other</p>');

		press(button(), 'dblclick');
		press(document.querySelector('p')!);
		document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		await settled();
		expect(writeText).not.toHaveBeenCalled();
	});

	it('copy an empty text, and show and say nothing without a template', async () => {
		document.body.innerHTML = '<button type="button" data-antilia-copy="">Copy</button>';
		stop = startClipboard(noServer);

		press(button());
		await settled();
		expect(writeText).toHaveBeenCalledWith('');
		expect(document.getElementById(STATUS)).toBeNull();
		expect(button().children).toHaveLength(0);
	});

	it('put the status of a page whose status is gone back from the button\'s template', async () => {
		page('idle.html');
		document.getElementById(STATUS)!.remove();

		press(button());
		await settled();
		expect(document.getElementById(STATUS)!.textContent).toBe('Copied');
	});

	it('say nothing when the server wrote no words', async () => {
		page('idle.html');
		button().removeAttribute('data-antilia-copied');

		press(button());
		await settled();
		expect(document.getElementById(STATUS)!.textContent).toBe('');
	});
});

describe('where the browser does not let the page write the clipboard', () => {
	/** A document.execCommand that copies the selection, or refuses to. */
	function execCommand(copies: boolean) {
		const copied: Array<{ tag: string; className: string; hidden: string | null; text: string }> = [];
		// the selected text of the buffer, which is in the body
		const command = vi.fn((name: string) => {
			const buffer = document.querySelector('textarea')!;
			copied.push({ tag: buffer.parentElement!.tagName, className: buffer.className,
				hidden: buffer.getAttribute('aria-hidden'), text: buffer.value.slice(buffer.selectionStart, buffer.selectionEnd) });
			return name === 'copy' && copies;
		});
		Object.defineProperty(document, 'execCommand', { value: command, configurable: true });
		return { command, copied };
	}

	it('copies through a hidden textarea, which goes, and gives the focus back to the button', async () => {
		Reflect.deleteProperty(navigator, 'clipboard');
		const { copied } = execCommand(true);
		page('idle.html');
		button().focus();

		press(button());
		await settled();
		expect(copied).toEqual([{ tag: 'BODY', className: 'antilia-clipboard-buffer', hidden: 'true',
			text: 'A-1 "<&>\'' }]);
		expect(document.querySelector('textarea')).toBeNull();
		expect(document.activeElement).toBe(button());
		expect(checkFixture(CONTRACT, 'copied', document.body.innerHTML)).toEqual([]);
	});

	it('copies through the textarea when the clipboard refuses, and gives the focus back where it was', async () => {
		writeText.mockRejectedValue(new DOMException('Document is not focused.', 'NotAllowedError'));
		const { copied } = execCommand(true);
		page('idle-dblclick.html');
		document.body.insertAdjacentHTML('beforeend', '<input id="other">');
		const other = document.getElementById('other')!;
		other.focus();

		press(button(), 'dblclick');
		await settled();
		expect(writeText).toHaveBeenCalledWith('A-1');
		expect(copied.map(({ text }) => text)).toEqual(['A-1']);
		expect(document.activeElement).toBe(other);
	});

	it('shows nothing, and tells the console, when the browser copies nothing', async () => {
		Object.defineProperty(navigator, 'clipboard', { value: {}, configurable: true });
		execCommand(false);
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		page('idle.html');

		press(button());
		await settled();
		expect(error).toHaveBeenCalledWith('@antilia/rendered: the text could not be copied', expect.any(Error));
		expect(checkFixture(CONTRACT, 'idle', document.body.innerHTML)).toEqual([]);
		expect(document.getElementById(STATUS)!.textContent).toBe('');
	});
});

describe('starting the copy buttons', () => {
	it('adds the status of the first button an update of the page brings, and stops listening when stopped', () => {
		const { adapter, listeners, unsubscribe } = fake();
		document.body.innerHTML = '<p>Nothing to copy</p>';
		stop = startClipboard(adapter);
		expect(document.getElementById(STATUS)).toBeNull();

		document.body.insertAdjacentHTML('beforeend', `<div id="update">${fixture('idle-dblclick.html')}</div>`);
		listeners.forEach((listener) => listener(document.getElementById('update')!));
		expect(document.getElementById(STATUS)).not.toBeNull();
		listeners.forEach((listener) => listener(button()));
		listeners.forEach((listener) => listener(document.querySelector('p')!));
		expect(document.querySelectorAll(`#${STATUS}`)).toHaveLength(1);

		stop();
		expect(unsubscribe).toHaveBeenCalledTimes(1);
	});

	it('adds no status from a button without a template', () => {
		document.body.innerHTML = '<button type="button" data-antilia-copy="A">Copy</button>';
		stop = startClipboard(noServer);
		expect(document.getElementById(STATUS)).toBeNull();
	});

	it('starts a document once, and stops it once', async () => {
		const { adapter, unsubscribe } = fake();
		document.body.innerHTML = fixture('idle.html');
		const first = startClipboard(adapter);
		const second = startClipboard(adapter);
		expect(second).toBe(first);
		expect(adapter.onNodeAdded).toHaveBeenCalledTimes(1);

		press(button());
		await settled();
		expect(writeText).toHaveBeenCalledTimes(1);

		first();
		first();
		expect(unsubscribe).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(SHOWN);
		press(button());
		await settled();
		expect(writeText).toHaveBeenCalledTimes(1);

		stop = startClipboard(adapter);
		expect(stop).not.toBe(first);
		press(button());
		await settled();
		expect(writeText).toHaveBeenCalledTimes(2);
	});

	it('listens to the document it is given', async () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('idle.html');
		const stopOther = startClipboard(noServer, other);

		expect(other.getElementById(STATUS)).not.toBeNull();
		expect(document.getElementById(STATUS)).toBeNull();
		stopOther();
	});
});
