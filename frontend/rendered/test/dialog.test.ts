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

import { type Adapter, type Call, type CallPhase, type Fields, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { CLOSE, CLOSING, LENGTH, startDialogs } from '../src/dialog.js';
import { startDialogs as exported } from '../src/index.js';
import dialog from '../contract/dialog.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/dialog/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = dialog as Contract;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/dialog/${name}`].trim();
}

/** An adapter that takes the closes or not, and records what is sent and its listeners. */
function fake() {
	const sent: Array<{ element: Element; event: string; fields: Fields | undefined }> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const stopped: string[] = [];
	const server = {
		takes: true,
		fires: true,
		sent,
		added,
		removing,
		stopped,
		adapter: undefined as unknown as Adapter,
		/** Tells the listeners of a call's moments. */
		moment(call: Call, phase: CallPhase): void {
			calls.forEach((listener) => listener(call, phase));
		}
	};
	server.adapter = {
		...noServer,
		takes: vi.fn((element: Element, event: string) =>
			server.takes && [CLOSE, CLOSING].includes(event) && element.hasAttribute('data-antilia-dialog')),
		fire: vi.fn((element: Element, event: string, fields?: Fields) => {
			sent.push({ element, event, fields });
			return server.fires;
		}),
		onCall: vi.fn((listener: (call: Call, phase: CallPhase) => void) => {
			calls.push(listener);
			return () => stopped.push('call');
		}),
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			added.push(listener);
			return () => stopped.push('added');
		}),
		onNodeRemoving: vi.fn((listener: (element: Element) => void) => {
			removing.push(listener);
			return () => stopped.push('removing');
		})
	};
	return server;
}

let server: ReturnType<typeof fake>;
let stop: Unsubscribe | undefined;

/** Lets the watchers of the dialogs and the tasks queued run. */
async function settle(): Promise<void> {
	await new Promise((resolve) => setTimeout(resolve, 0));
}

/** Puts the markup into the page and starts the dialogs with the fake adapter, stopped first if started. */
async function page(html: string): Promise<void> {
	stop?.();
	document.body.innerHTML = html;
	stop = startDialogs(server.adapter);
	await settle();
}

/** The page as the contract's states see it: without what the module sets through the CSSOM. */
function markup(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
	return body.innerHTML.trim();
}

/** Writes the dialog's element `host` as the server's markup `html` has it, as an update that morphs it does. */
async function morph(host: Element, html: string): Promise<void> {
	const written = new DOMParser().parseFromString(html, 'text/html').body.firstElementChild!;
	for (const name of host.getAttributeNames()) {
		if (!written.hasAttribute(name)) {
			host.removeAttribute(name);
		}
	}
	for (const name of written.getAttributeNames()) {
		host.setAttribute(name, written.getAttribute(name)!);
	}
	host.innerHTML = written.innerHTML;
	await settle();
}

/** The dialog's element, the first or of the id. */
function host(id = 'edit'): HTMLElement {
	return document.getElementById(id)!;
}

/** The parts of the dialog of `id`. */
function parts(id = 'edit') {
	const root = host(id);
	return {
		overlay: root.querySelector<HTMLElement>(':scope > .modal-dialog-overlay')!,
		dialog: root.querySelector<HTMLElement>(':scope > .modal-dialog-overlay > .modal-dialog')!,
		header: root.querySelector<HTMLElement>('.modal-dialog-header')!,
		title: root.querySelector<HTMLElement>('.modal-dialog-title')!,
		cross: root.querySelector<HTMLButtonElement>('.modal-dialog-close')!,
		field: root.querySelector<HTMLInputElement>('input')!,
		cancel: root.querySelector<HTMLButtonElement>('[data-modal-close]')!
	};
}

/** Sends a key from the element. */
function key(target: Element, name: string, init: KeyboardEventInit = {}): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init });
	target.dispatchEvent(event);
	return event;
}

/** Sends a pointer event of the type from the target, of pointer 1 unless said. */
function pointer(type: string, target: EventTarget, init: MouseEventInit & { pointerId?: number } = {}): MouseEvent {
	const { pointerId = 1, ...rest } = init;
	const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, ...rest });
	Object.defineProperty(event, 'pointerId', { value: pointerId });
	target.dispatchEvent(event);
	return event;
}

/** Clicks the backdrop of the dialog, pressed on `pressed`. */
function clickBackdrop(overlay: HTMLElement, pressed: Element = overlay): void {
	pointer('pointerdown', pressed);
	overlay.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

/** A call of the event `event` of the element. */
function call(element: Element, event = CLOSE): Call {
	return { element, event, fields: {} };
}

/** The page lays out what is not hidden, by its own attribute or by a folded dialog: jsdom lays out nothing. */
function layout(): void {
	vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
		const hidden = this.closest('[hidden]') ||
			this.closest('.modal-dialog-folded > .modal-dialog-content > :not(.modal-dialog-header)');
		return (hidden ? [] : [new DOMRect(0, 0, 10, 10)]) as unknown as DOMRectList;
	});
}

/** The window, 800 by 600, and the dialog where its style puts it, 300 by 200, its header 40 high. */
function geometry(): void {
	Object.defineProperty(document.documentElement, 'clientWidth', { value: 800, configurable: true });
	Object.defineProperty(document.documentElement, 'clientHeight', { value: 600, configurable: true });
	vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
		const dialog = this.closest<HTMLElement>('.modal-dialog')!;
		const left = parseFloat(dialog.style.left) || 250;
		const top = parseFloat(dialog.style.top) || 200;
		return this.classList.contains('modal-dialog-header')
			? new DOMRect(left, top, 300, 40)
			: new DOMRect(left, top, 300, 200);
	});
}

beforeEach(() => {
	server = fake();
	layout();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the dialogs\' module', () => {
	it('is the package\'s, and starts a document once', async () => {
		expect(exported).toBe(startDialogs);
		await page(fixture('closed.html'));
		expect(startDialogs(server.adapter)).toBe(stop);
		expect(server.adapter.onNodeAdded).toHaveBeenCalledTimes(1);
	});

	it('stops listening and watching, and hears no more of the adapter', async () => {
		await page(fixture('open.html'));
		const { cross, dialog } = parts();
		stop!();
		stop = undefined;
		expect(server.stopped).toEqual(['call', 'added', 'removing']);
		cross.click();
		key(dialog, 'Escape');
		expect(server.sent).toEqual([]);
		dialog.classList.remove('modal-dialog-trap');
		await settle();
		expect(dialog.classList.contains('modal-dialog-trap')).toBe(false);
	});

	it('starts another document, whose dialogs this one does not touch', async () => {
		await page(fixture('closed.html'));
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('open.html');
		const stopOther = startDialogs(server.adapter, other);
		await settle();
		expect(other.querySelector('.modal-dialog')!.classList.contains('modal-dialog-trap')).toBe(true);
		expect(other.querySelector('.modal-dialog-close')!.getAttribute('title')).toBe('Close');
		stopOther();
	});
});

describe('the contract', () => {
	it('is kept by the page the module leaves a closed dialog', async () => {
		await page(fixture('closed.html'));
		expect(markup()).toBe(fixture('closed.html'));
		expect(checkFixture(CONTRACT, 'closed', markup())).toEqual([]);
	});

	it('is kept by the page the module leaves an open dialog: shown', async () => {
		await page(fixture('open.html'));
		expect(checkFixture(CONTRACT, 'open', fixture('open.html'))).toEqual([]);
		expect(markup()).toBe(fixture('shown.html'));
		expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
		expect(document.activeElement).toBe(parts().field);
	});

	it('is kept by the page the module leaves a dialog of other options: shown, its width set', async () => {
		await page(fixture('open-options.html'));
		expect(markup()).toBe(fixture('shown-options.html'));
		expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
		const { dialog } = parts('plain');
		expect(dialog.style.width).toBe('40em');
		expect(dialog.classList.contains('modal-dialog-trap')).toBe(false);
		expect(document.activeElement).toBe(document.body);
	});

	it('is kept by a dialog without a title, one without a cross, one in a form and one asking, as the module leaves them', async () => {
		for (const [state, name, shown = state] of [
			['untitled', 'untitled.html'], ['uncrossed', 'uncrossed.html'], ['wizard', 'wizard.html'],
			['confirming', 'confirming.html'], ['open', 'open-content.html', 'shown']
		]) {
			expect(checkFixture(CONTRACT, state, fixture(name))).toEqual([]);
			await page(fixture(name));
			expect(checkFixture(CONTRACT, shown, markup())).toEqual([]);
		}
		await page(fixture('wizard.html'));
		expect(parts('wizard').dialog.getAttribute('aria-label')).toBeNull();
		await page(fixture('untitled.html'));
		expect(parts('confirm').dialog.getAttribute('aria-label')).toBe('Delete the contact?');
	});

	it('is kept by a dialog folded and unfolded by a double click on its header', async () => {
		await page(fixture('open.html'));
		const { header, title, dialog } = parts();
		title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(markup()).toBe(fixture('folded.html'));
		expect(checkFixture(CONTRACT, 'folded', markup())).toEqual([]);
		// The focus in what folding hides goes to the dialog.
		expect(document.activeElement).toBe(dialog);
		header.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(dialog.classList.contains('modal-dialog-folded')).toBe(false);
		expect(header.getAttribute('aria-expanded')).toBe('true');
	});

	it('is kept by a dialog dragged by its header', async () => {
		await page(fixture('open.html'));
		const { title, dialog } = parts();
		pointer('pointerdown', title);
		expect(markup()).toBe(fixture('dragging.html'));
		expect(checkFixture(CONTRACT, 'dragging', markup())).toEqual([]);
		pointer('pointerup', document);
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(false);
	});

	it('is kept by a dialog its cross closes, which sends close', async () => {
		await page(fixture('open.html'));
		parts().cross.click();
		expect(markup()).toBe(fixture('closing.html'));
		expect(checkFixture(CONTRACT, 'closing', markup())).toEqual([]);
		expect(server.sent).toEqual([{ element: host(), event: CLOSE, fields: undefined }]);
	});
});

describe('the focus', () => {
	it('goes into a dialog the server opens, and back to what had it as the server closes it', async () => {
		await page(`<button id="open">Open</button>${fixture('closed.html')}`);
		const opener = document.getElementById('open')!;
		opener.focus();
		await morph(host(), fixture('open.html'));
		expect(document.activeElement).toBe(parts().field);
		await morph(host(), fixture('closed.html'));
		expect(document.activeElement).toBe(opener);
	});

	it('goes to the first element but the cross, to the cross alone, or to the dialog', async () => {
		await page(fixture('open.html').replace(/<label>.*<\/label>/, ''));
		expect(document.activeElement).toBe(parts().cancel);
		await page(fixture('open.html').replace(/<label>.*<\/label>/, '').replace(/<button type="button" data-modal-close="">Cancel<\/button>/, ''));
		expect(document.activeElement).toBe(parts().cross);
		await page(fixture('open.html').replace(/<label>.*<\/label>/, '').replace(/<button[^>]*>[^<]*<\/button>/g, ''));
		expect(document.activeElement).toBe(parts().dialog);
		const plain = fixture('open-options.html').replace('data-close-on-click=""', 'data-trap-focus=""')
			.replace(/<button[^>]*>[^<]*<\/button>/, '');
		await page(plain);
		expect(document.activeElement).toBe(parts('plain').dialog);
		expect(parts('plain').dialog.getAttribute('tabindex')).toBe('-1');
	});

	it('goes round the dialog on top with Tab and Shift+Tab', async () => {
		await page(`<button id="outside">Outside</button>${fixture('open.html')}`);
		const { field, cross, cancel, dialog } = parts();
		expect(key(cancel, 'Tab').defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(cross);
		expect(key(cross, 'Tab', { shiftKey: true }).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(cancel);
		expect(key(field, 'Tab').defaultPrevented).toBe(false);
		expect(key(dialog, 'Tab', { shiftKey: true }).defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(cancel);
		expect(key(document.getElementById('outside')!, 'Tab').defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(cross);
		expect(key(cancel, 'Tab', { ctrlKey: true }).defaultPrevented).toBe(false);
		expect(key(cancel, 'Enter').defaultPrevented).toBe(false);
	});

	it('stays on a dialog with nothing to focus, and is not kept by one that does not keep it', async () => {
		await page(fixture('open.html').replace(/<label>.*<\/label>/, '').replace(/<button[^>]*>[^<]*<\/button>/g, ''));
		const { dialog } = parts();
		expect(key(dialog, 'Tab').defaultPrevented).toBe(true);
		expect(document.activeElement).toBe(dialog);
		await page(fixture('open-options.html'));
		const { cross } = parts('plain');
		expect(key(cross, 'Tab').defaultPrevented).toBe(false);
	});

	it('comes back to the dialog on top that keeps it, where it was last', async () => {
		await page(`<button id="outside">Outside</button>${fixture('open.html')}`);
		const { cancel, field } = parts();
		const outside = document.getElementById('outside')!;
		cancel.focus();
		outside.focus();
		expect(document.activeElement).toBe(cancel);
		cancel.remove();
		outside.focus();
		expect(document.activeElement).toBe(field);
		await page(`<button id="outside">Outside</button>${fixture('open-options.html')}`);
		document.getElementById('outside')!.focus();
		expect(document.activeElement).toBe(document.getElementById('outside'));
	});

	it('goes back to an opener written again with its id, else to the dialog on top', async () => {
		await page(`<p><button id="open">Open</button></p>${fixture('closed.html')}`);
		document.getElementById('open')!.focus();
		await morph(host(), fixture('open.html'));
		document.querySelector('p')!.innerHTML = '<button id="open">Open</button>';
		await morph(host(), fixture('closed.html'));
		expect(document.activeElement).toBe(document.getElementById('open'));

		await page(`<p><button id="open">Open</button></p>${fixture('closed.html')}${fixture('open-options.html')}`);
		document.getElementById('open')!.focus();
		await morph(host(), fixture('open.html'));
		document.querySelector('p')!.innerHTML = '';
		await morph(host(), fixture('closed.html'));
		expect(document.activeElement).toBe(parts('plain').cross);
	});

	it('stays where it is when the dialog that closes does not have it', async () => {
		await page(`<button id="open">Open</button><button id="elsewhere">Elsewhere</button>${fixture('closed.html')}`);
		document.getElementById('open')!.focus();
		await morph(host(), fixture('open-options.html').replace('id="plain"', 'id="edit"'));
		document.getElementById('elsewhere')!.focus();
		await morph(host(), fixture('closed.html'));
		expect(document.activeElement).toBe(document.getElementById('elsewhere'));
	});
});

describe('dialogs over dialogs', () => {
	/** A dialog open in another, which it is over. */
	function nested(): string {
		const inner = fixture('open.html').replaceAll('id="edit"', 'id="inner"').replace('New contact', 'Sure?');
		return fixture('open.html').replace('</div></div></div></div>', `</div>${inner}</div></div></div>`);
	}

	it('keep the focus in the one on top, which Escape closes alone, and then in the one under it', async () => {
		await page(nested());
		const outer = parts();
		const inner = parts('inner');
		expect(inner.dialog.classList.contains('modal-dialog-trap')).toBe(true);
		expect(outer.dialog.classList.contains('modal-dialog-trap')).toBe(false);
		expect(document.activeElement).toBe(inner.field);
		key(inner.field, 'Escape');
		expect(server.sent.map(({ element }) => element.id)).toEqual(['inner']);
		expect(outer.dialog.classList.contains('modal-dialog-trap')).toBe(true);
		expect(document.activeElement).toBe(outer.field);
	});

	it('take their own parts: the inner cross closes the inner dialog, its header folds it alone', async () => {
		await page(nested());
		const outer = parts();
		const inner = parts('inner');
		inner.title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(inner.dialog.classList.contains('modal-dialog-folded')).toBe(true);
		expect(outer.dialog.classList.contains('modal-dialog-folded')).toBe(false);
		inner.cross.click();
		expect(server.sent.map(({ element }) => element.id)).toEqual(['inner']);
		expect(inner.overlay.hidden).toBe(true);
	});
});

describe('closing', () => {
	it('by Escape, in the dialog that says so, unless an element of it took the key', async () => {
		await page(fixture('open.html'));
		const { field, overlay } = parts();
		field.addEventListener('keydown', (event) => event.preventDefault(), { once: true });
		key(field, 'Escape');
		expect(server.sent).toEqual([]);
		key(field, 'Escape', { isComposing: true });
		expect(server.sent).toEqual([]);
		key(document.body, 'Escape');
		expect(server.sent).toEqual([]);
		expect(key(field, 'Escape').defaultPrevented).toBe(true);
		expect(server.sent).toHaveLength(1);
		expect(overlay.hidden).toBe(true);
		key(field, 'Escape');
		expect(server.sent).toHaveLength(1);
	});

	it('not by Escape in a dialog that does not say so', async () => {
		await page(fixture('open-options.html'));
		key(parts('plain').cross, 'Escape');
		expect(server.sent).toEqual([]);
	});

	it('by a click on the backdrop pressed on it, of the dialog that says so', async () => {
		await page(fixture('open-options.html'));
		const { overlay, dialog } = parts('plain');
		clickBackdrop(overlay, dialog);
		expect(server.sent).toEqual([]);
		pointer('pointerdown', overlay, { button: 2 });
		overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(server.sent).toHaveLength(1);
		await page(fixture('open.html'));
		clickBackdrop(parts().overlay);
		expect(server.sent).toHaveLength(1);
	});

	it('by an element that closes it, as its cross does', async () => {
		await page(fixture('open.html'));
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		parts().cancel.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
		expect(server.sent).toHaveLength(1);
		const outside = document.createElement('button');
		outside.setAttribute('data-modal-close', '');
		document.body.append(outside);
		outside.click();
		document.body.click();
		expect(server.sent).toHaveLength(1);
	});

	it('by a cross that is a link, which the browser does not follow (reiern70/bails#327)', async () => {
		await page(fixture('open.html').replace(
			'<button type="button" class="modal-dialog-close">×</button>',
			'<a class="modal-dialog-close" href="/edit?e=close" title="Close" aria-label="Close">×</a>'
		));
		const click = new MouseEvent('click', { bubbles: true, cancelable: true });
		host().querySelector('a.modal-dialog-close')!.dispatchEvent(click);
		expect(click.defaultPrevented).toBe(true);
		expect(server.sent).toHaveLength(1);
		expect(parts().overlay.hidden).toBe(true);
	});

	it('not where the server takes no close, or is not there to send it', async () => {
		server.takes = false;
		await page(fixture('open.html'));
		parts().cross.click();
		expect(server.adapter.fire).not.toHaveBeenCalled();
		expect(parts().overlay.hidden).toBe(false);
		server.takes = true;
		server.fires = false;
		parts().cross.click();
		expect(server.sent).toHaveLength(1);
		expect(parts().overlay.hidden).toBe(false);
	});

	it('shows the dialog again when the server refuses it, with the focus where it was', async () => {
		await page(`<button id="open">Open</button>${fixture('closed.html')}`);
		document.getElementById('open')!.focus();
		await morph(host(), fixture('open.html'));
		const { cancel, overlay } = parts();
		cancel.focus();
		cancel.click();
		expect(overlay.hidden).toBe(true);
		expect(document.activeElement).toBe(document.getElementById('open'));
		server.moment(call(host()), 'start');
		server.moment(call(host()), 'done');
		expect(overlay.hidden).toBe(false);
		expect(document.activeElement).toBe(cancel);
	});

	it('shows it again with the focus on its first field when what had it is gone', async () => {
		await page(fixture('open.html'));
		const { cross, overlay, field } = parts();
		cross.click();
		cross.remove();
		server.moment(call(host()), 'done');
		expect(overlay.hidden).toBe(false);
		expect(document.activeElement).toBe(field);
	});

	it('shows it again when the answer leaves it open, of the same opening, written again or not', async () => {
		await page(fixture('open.html'));
		const { cross, field } = parts();
		field.focus();
		cross.click();
		server.moment(call(host()), 'success');
		server.moment(call(host()), 'done');
		expect(parts().overlay.hidden).toBe(false);
		expect(document.activeElement).toBe(field);
		// Written again, as Wicket does, in a new element of the same id.
		parts().cross.click();
		const closed = host();
		const again = document.createElement('div');
		again.innerHTML = fixture('open.html');
		closed.replaceWith(again.firstElementChild!);
		server.added.forEach((listener) => listener(host()));
		await settle();
		expect(parts().overlay.hidden).toBe(true);
		server.moment(call(closed), 'done');
		expect(parts().overlay.hidden).toBe(false);
		expect(document.activeElement).toBe(parts().field);
	});

	it('keeps it hidden when the answer closed it or opened it anew, or while another close is on its way', async () => {
		await page(fixture('open.html'));
		parts().cross.click();
		await morph(host(), fixture('closed.html'));
		server.moment(call(host()), 'done');
		expect(host().innerHTML).toBe('');
		await page(fixture('open.html'));
		parts().cross.click();
		const element = host();
		element.setAttribute('data-antilia-dialog', '2');
		server.moment(call(element), 'done');
		expect(parts().overlay.hidden).toBe(true);
		// Opened anew while a close is on its way, and closed again: the first refused waits for the second.
		await page(fixture('open.html'));
		parts().cross.click();
		await morph(host(), fixture('open.html').replace('data-antilia-dialog="1"', 'data-antilia-dialog="2"'));
		expect(parts().overlay.hidden).toBe(false);
		parts().cross.click();
		server.moment(call(host()), 'done');
		expect(parts().overlay.hidden).toBe(true);
		server.moment(call(host()), 'done');
		expect(parts().overlay.hidden).toBe(false);
	});

	it('hears only of the closes of dialogs, and of those it keeps', async () => {
		await page(`${fixture('open.html')}<a id="link"></a>`);
		const { cross, overlay } = parts();
		cross.click();
		server.moment(call(host(), 'select'), 'done');
		server.moment(call(document.getElementById('link')!), 'done');
		server.moment({ element: document.createElementNS('http://www.w3.org/2000/svg', 'svg'), event: CLOSE, fields: {} }, 'done');
		expect(overlay.hidden).toBe(true);
		await page(fixture('closed.html'));
		server.moment(call(host()), 'done');
		expect(host().innerHTML).toBe('');
	});

	it('does nothing more when the server closed the dialog before its answer was over', async () => {
		await page(fixture('open.html'));
		parts().cross.click();
		const element = host();
		element.remove();
		server.moment(call(element), 'done');
		expect(element.querySelector<HTMLElement>('.modal-dialog-overlay')!.hidden).toBe(true);
	});
});

describe('asking the server to close', () => {
	/** The dialog that asks, its body's field changed or not. */
	async function asking(change = false): Promise<void> {
		await page(fixture('open.html').replace('id="edit"', 'data-close-on-request="" id="edit"'));
		if (change) {
			parts().field.value = 'Ann';
		}
	}

	it('stays shown and sends closing, by Escape, its cross, its closer and its backdrop, with no changes', async () => {
		await asking();
		const { cross, cancel, field, overlay } = parts();
		host().setAttribute('data-close-on-click', '');
		key(field, 'Escape');
		cross.click();
		cancel.click();
		clickBackdrop(overlay);
		expect(overlay.hidden).toBe(false);
		expect(document.activeElement).toBe(field);
		expect(server.sent.map(({ event, fields }) => [event, fields])).toEqual(
			Array(4).fill([CLOSING, { modified: false }]));
		server.moment(call(host(), CLOSING), 'done');
		expect(overlay.hidden).toBe(false);
	});

	it('sends whether a field changed, or data-modified says so, as the tabs do', async () => {
		await asking(true);
		parts().cross.click();
		expect(server.sent.at(-1)!.fields).toEqual({ modified: true });
		parts().field.closest('label')!.setAttribute('data-modified', 'false');
		parts().cross.click();
		expect(server.sent.at(-1)!.fields).toEqual({ modified: false });
		await asking();
		parts().dialog.querySelector('.modal-dialog-footer')!.setAttribute('data-modified', '');
		parts().cross.click();
		expect(server.sent.at(-1)!.fields).toEqual({ modified: true });
	});

	it('sends nothing where the server takes no closing', async () => {
		await asking();
		server.takes = false;
		parts().cross.click();
		expect(server.sent).toEqual([]);
		expect(parts().overlay.hidden).toBe(false);
	});
});

describe('the dialog on top', () => {
	it('is the last opened, wherever it is in the page', async () => {
		const second = fixture('open.html').replaceAll('edit', 'second').replace('New contact', 'Second');
		await page(fixture('open.html') + second);
		expect(document.activeElement).toBe(parts('second').field);
		await morph(host(), fixture('open.html').replace('data-antilia-dialog="1"', 'data-antilia-dialog="2"'));
		expect(document.activeElement).toBe(parts().field);
		expect(parts().dialog.classList.contains('modal-dialog-trap')).toBe(true);
		expect(parts('second').dialog.classList.contains('modal-dialog-trap')).toBe(false);
		key(parts().field, 'Escape');
		expect(server.sent.map(({ element }) => element.id)).toEqual(['edit']);
		expect(document.activeElement).toBe(parts('second').field);
	});

	it('is shown in the top layer over those opened before, a backdrop written again coming back under it', async () => {
		const open = new WeakSet<Element>();
		const shown: string[] = [];
		const matches = Element.prototype.matches;
		vi.spyOn(Element.prototype, 'matches').mockImplementation(function (this: Element, selector: string) {
			return selector === ':popover-open' ? open.has(this) : matches.call(this, selector);
		});
		Object.assign(HTMLElement.prototype, {
			showPopover(this: HTMLElement) {
				open.add(this);
				shown.push(this.parentElement!.id);
			},
			hidePopover(this: HTMLElement) {
				open.delete(this);
				shown.push(`-${this.parentElement!.id}`);
			}
		});
		try {
			const withPopover = (html: string): string => html.replace('class="modal-dialog-overlay"', 'class="modal-dialog-overlay" popover="manual"');
			const second = withPopover(fixture('open.html').replaceAll('edit', 'second'));
			await page(withPopover(fixture('open.html')) + second + fixture('open-options.html'));
			expect(shown).toEqual(['edit', 'second']);
			shown.length = 0;
			await morph(host(), withPopover(fixture('open.html')));
			expect(shown).toEqual(['edit', '-second', 'second']);
			shown.length = 0;
			parts('second').cross.click();
			expect(shown).toEqual(['-second']);
			server.moment(call(host('second')), 'done');
			expect(shown).toEqual(['-second', 'second']);
			expect(open.has(parts().overlay)).toBe(true);
		} finally {
			delete (HTMLElement.prototype as Partial<HTMLElement>).showPopover;
			delete (HTMLElement.prototype as Partial<HTMLElement>).hidePopover;
		}
	});
});

describe('dragging', () => {
	it('moves the dialog by the pointer, inside the window, its header at least', async () => {
		await page(fixture('open.html'));
		geometry();
		const { title, dialog } = parts();
		pointer('pointerdown', title, { clientX: 300, clientY: 210 });
		pointer('pointermove', document, { clientX: 350, clientY: 230 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['300px', '220px']);
		pointer('pointermove', document, { clientX: 350, clientY: 230 });
		pointer('pointermove', document, { clientX: 2000, clientY: 2000, pointerId: 2 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['300px', '220px']);
		pointer('pointermove', document, { clientX: 2000, clientY: 2000 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['500px', '560px']);
		pointer('pointermove', document, { clientX: -2000, clientY: -2000 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['0px', '0px']);
		pointer('lostpointercapture', document, { pointerId: 2 });
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(true);
		pointer('pointercancel', document);
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(false);
		pointer('pointermove', document, { clientX: 100, clientY: 100 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['0px', '0px']);
	});

	it('keeps a dialog without a header inside the window, all of it', async () => {
		await page(fixture('open.html').replace(/<div class="modal-dialog-header">.*?<\/button><\/div>/, '<div class="modal-dialog-header"></div>'));
		geometry();
		const { dialog, header } = parts();
		pointer('pointerdown', header, { clientX: 0, clientY: 0 });
		header.remove();
		pointer('pointermove', document, { clientX: 2000, clientY: 2000 });
		expect([dialog.style.left, dialog.style.top]).toEqual(['500px', '400px']);
	});

	it('starts only from the header of a draggable dialog, pressed with the main button, not on its controls', async () => {
		await page(fixture('open.html'));
		const { cross, field, title, dialog } = parts();
		pointer('pointerdown', cross);
		pointer('pointerdown', field);
		pointer('pointerdown', title, { button: 1 });
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(false);
		pointer('pointerdown', title);
		pointer('pointerdown', title, { pointerId: 2 });
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(true);
		pointer('pointerup', document);
		await page(fixture('open-options.html'));
		pointer('pointerdown', parts('plain').title);
		expect(parts('plain').dialog.classList.contains('modal-dialog-dragging')).toBe(false);
	});

	it('ends as the dialog closes, and does not start on a dialog closing', async () => {
		await page(fixture('open.html'));
		const { title, dialog, field } = parts();
		pointer('pointerdown', title);
		key(field, 'Escape');
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(false);
		pointer('pointerdown', title);
		expect(dialog.classList.contains('modal-dialog-dragging')).toBe(false);
		title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(dialog.classList.contains('modal-dialog-folded')).toBe(false);
	});

	it('ends quietly for a dialog the server closed meanwhile', async () => {
		await page(fixture('open.html'));
		pointer('pointerdown', parts().title);
		await morph(host(), fixture('closed.html'));
		pointer('pointermove', document, { clientX: 10, clientY: 10 });
		pointer('pointerup', document);
		expect(host().innerHTML).toBe('');
	});
});

describe('folding', () => {
	it('is not done on the controls of the header, nor on a dialog that does not fold', async () => {
		await page(fixture('open.html'));
		const { cross, dialog, body } = { ...parts(), body: host().querySelector('.modal-dialog-body')! };
		cross.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		body.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		document.body.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(dialog.classList.contains('modal-dialog-folded')).toBe(false);
		await page(fixture('open.html').replace(' modal-dialog-foldable', ''));
		parts().title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(parts().dialog.classList.contains('modal-dialog-folded')).toBe(false);
		// Without a header, there is nothing to fold it by.
		await page(fixture('open-options.html').replace('modal-dialog-sized', 'modal-dialog-sized modal-dialog-foldable'));
		parts('plain').title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(parts('plain').dialog.classList.contains('modal-dialog-folded')).toBe(false);
	});

	it('leaves the focus where folding does not hide it', async () => {
		await page(fixture('open.html'));
		const { cross, title } = parts();
		cross.focus();
		title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		expect(document.activeElement).toBe(cross);
	});
});

describe('updates', () => {
	it('keep where the dialog was moved, whether it is folded, its cross\'s title and its name', async () => {
		await page(fixture('open.html'));
		geometry();
		const { title } = parts();
		pointer('pointerdown', title, { clientX: 300, clientY: 210 });
		pointer('pointermove', document, { clientX: 350, clientY: 230 });
		pointer('pointerup', document);
		title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await morph(host(), fixture('open.html'));
		expect(checkFixture(CONTRACT, 'folded', markup())).toEqual([]);
		expect([parts().dialog.style.left, parts().dialog.style.top]).toEqual(['300px', '220px']);
		expect(parts().dialog.getAttribute('aria-labelledby')).toBe('edit-title');
	});

	it('of a new opening start the dialog anew', async () => {
		await page(fixture('open.html'));
		parts().title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		await morph(host(), fixture('open.html').replace('data-antilia-dialog="1"', 'data-antilia-dialog="2"'));
		expect(parts().dialog.classList.contains('modal-dialog-folded')).toBe(false);
		expect(parts().header.hasAttribute('aria-expanded')).toBe(false);
		expect(parts().dialog.getAttribute('aria-labelledby')).toBe('edit-title');
	});

	it('set the width the dialog says, a length of a unit it takes, and nothing else', async () => {
		await page(fixture('open-options.html'));
		const plain = host('plain');
		await morph(plain, fixture('open-options.html').replace('40em', '12rem'));
		expect(parts('plain').dialog.style.width).toBe('12rem');
		await morph(plain, fixture('open-options.html').replace('40em', '10px;color:red'));
		expect(parts('plain').dialog.style.width).toBe('');
		await morph(plain, fixture('open-options.html').replace(' data-width="40em"', ''));
		expect(parts('plain').dialog.style.width).toBe('');
		expect(['1px', '2.5em', '100%', '80vw', '60ch'].every((width) => LENGTH.test(width))).toBe(true);
		expect(['1', 'px', '1e3px', 'calc(1px)', '1.23456px'].some((width) => LENGTH.test(width))).toBe(false);
	});

	it('name a dialog the server did not name by its title\'s id, else by its text, giving the title no id', async () => {
		const unnamed = fixture('open.html').replace(' aria-labelledby="edit-title"', '');
		await page(unnamed);
		expect(parts().dialog.getAttribute('aria-labelledby')).toBe('edit-title');
		expect(parts().dialog.hasAttribute('aria-label')).toBe(false);
		const untitled = unnamed.replace(' id="edit-title"', '');
		await page(untitled);
		expect(parts().dialog.getAttribute('aria-label')).toBe('New contact');
		expect(parts().dialog.hasAttribute('aria-labelledby')).toBe(false);
		expect(parts().title.hasAttribute('id')).toBe(false);
		// Its title changed in place or by an update renames it; a name the server writes then takes its place.
		parts().title.firstChild!.nodeValue = ' Edit  the contact ';
		await settle();
		expect(parts().dialog.getAttribute('aria-label')).toBe('Edit the contact');
		await morph(host(), untitled.replace('New contact', 'Another'));
		expect(parts().dialog.getAttribute('aria-label')).toBe('Another');
		await morph(host(), fixture('open.html'));
		expect(parts().dialog.getAttribute('aria-labelledby')).toBe('edit-title');
		expect(parts().dialog.hasAttribute('aria-label')).toBe(false);
	});

	it('leave a dialog the server named otherwise, and one without a title, unnamed', async () => {
		await page(fixture('open.html').replace(' aria-labelledby="edit-title"', ' aria-label="Edit"').replace(' id="edit-title"', ''));
		expect(parts().dialog.getAttribute('aria-label')).toBe('Edit');
		expect(parts().dialog.hasAttribute('aria-labelledby')).toBe(false);
		expect(parts().title.hasAttribute('id')).toBe(false);
		await page(fixture('open.html').replace(' aria-labelledby="edit-title"', '').replace(/<h2[^>]*>[^<]*<\/h2>/, ''));
		expect(parts().dialog.hasAttribute('aria-labelledby')).toBe(false);
		expect(parts().dialog.hasAttribute('aria-label')).toBe(false);
	});

	it('title the cross by what the dialog says, not one titled already, nor without a label', async () => {
		await page(fixture('open.html').replace('class="modal-dialog-close"', 'class="modal-dialog-close" title="Shut" aria-label="Shut"'));
		expect(parts().cross.getAttribute('title')).toBe('Shut');
		await page(fixture('open.html').replace('class="modal-dialog-close"', 'class="modal-dialog-close" aria-label="Shut"'));
		expect([parts().cross.getAttribute('title'), parts().cross.getAttribute('aria-label')]).toEqual(['Close', 'Shut']);
		await page(fixture('open.html').replace(' data-close-label="Close"', ''));
		expect(parts().cross.hasAttribute('title')).toBe(false);
	});

	it('that bring a dialog, or open one in their markup, start it', async () => {
		await page('<main></main>');
		const main = document.querySelector('main')!;
		main.innerHTML = fixture('open.html');
		server.added.forEach((listener) => listener(main));
		await settle();
		expect(parts().dialog.classList.contains('modal-dialog-trap')).toBe(true);
		const content = host().querySelector('.modal-dialog-body')!;
		server.added.forEach((listener) => listener(content));
		await settle();
		expect(document.activeElement).toBe(parts().field);
	});

	it('that take a dialog out give the focus back, unless they write it again with its id', async () => {
		await page(`<button id="open">Open</button><main>${fixture('closed.html')}</main>`);
		const main = document.querySelector('main')!;
		document.getElementById('open')!.focus();
		await morph(host(), fixture('open.html'));
		parts().title.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
		server.removing.forEach((listener) => listener(main));
		main.innerHTML = fixture('open.html');
		server.added.forEach((listener) => listener(main));
		await settle();
		expect(parts().dialog.classList.contains('modal-dialog-folded')).toBe(true);
		const written = host();
		server.removing.forEach((listener) => listener(written));
		written.remove();
		await settle();
		expect(document.activeElement).toBe(document.getElementById('open'));
	});

	it('keep apart dialogs without an id, by their elements', async () => {
		await page(fixture('open.html').replace(' id="edit"', '') + fixture('closed.html').replace('id="edit"', 'id="other"'));
		const element = document.querySelector<HTMLElement>('[data-antilia-dialog]')!;
		expect(element.querySelector('.modal-dialog')!.classList.contains('modal-dialog-trap')).toBe(true);
		server.removing.forEach((listener) => listener(element));
		element.remove();
		await settle();
		server.removing.forEach((listener) => listener(document.body));
		await settle();
		expect(document.querySelectorAll('.modal-dialog')).toHaveLength(0);
	});
});
