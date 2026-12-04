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
import { afterEach, beforeAll, describe, expect, it } from 'vitest';

import { type DatePicker, Layer, LAYER_CARRIER_CLASS, type ModalDialog } from '../src/index.js';

type Subscriber = (event: unknown, payload: unknown) => void;

interface WicketModal {
	attach(id: string, options: object): void;
	detach(id: string): void;
	of(id: string): ModalDialog | undefined;
}

const subscribers = new Map<string, Set<Subscriber>>();

/** Tells the subscribers of Wicket's DOM_NODE_REMOVING that an update removes an element. */
function removing(element: Element): void {
	[...(subscribers.get('/dom/node/removing') ?? [])].forEach((each) => each(null, element));
}

function modal(): WicketModal {
	return window.Wicket!.Modal as WicketModal;
}

/**
 * Renders the markup of an open Modal of ui-components, its element and its overlay, in a page.
 */
function page(html: string): void {
	document.body.innerHTML = html.replace('MODAL', '<div id="m" class="dialog-theme-default ' +
		'antilia-look-antilia"><div id="o" class="modal-dialog-overlay"><div class="modal-dialog" ' +
		'role="dialog"><div class="modal-dialog-content"><input name="text"></div></div></div>' +
		'</div>');
}

beforeAll(async () => {
	window.Wicket = {
		Event: {
			subscribe(topic: string, subscriber: Subscriber) {
				if (!subscribers.has(topic)) {
					subscribers.set(topic, new Set());
				}
				subscribers.get(topic)!.add(subscriber);
			},
			unsubscribe(topic: string, subscriber: Subscriber) {
				subscribers.get(topic)?.delete(subscriber);
			},
			Topic: { DOM_NODE_REMOVING: '/dom/node/removing', DOM_NODE_ADDED: '/dom/node/added' }
		}
	};
	await import('../src/wicket/modal.js');
	await import('../src/wicket/date-picker.js');
});

afterEach(() => {
	Layer.container = undefined;
	document.body.innerHTML = '';
});

describe('Wicket.Modal in the layer', () => {
	it('shows the element of the Modal at the end of the body while open', () => {
		page('<div class="antilia-tabs-panels"><div id="panel">MODAL</div></div>');
		modal().attach('o', {});
		const element = document.getElementById('m')!;
		expect(element.parentElement!.classList.contains(LAYER_CARRIER_CLASS)).toBe(true);
		expect(document.querySelector('#m .modal-dialog')).not.toBeNull();
		expect(element.className).toBe('dialog-theme-default antilia-look-antilia');
		expect(modal().of('o')).toBeDefined();
		// the dialog took the focus once in the layer, where it keeps it
		expect(element.contains(document.activeElement)).toBe(true);
		expect((window.Wicket!.Layer as typeof Layer).raise).toBe(Layer.raise);
	});

	it('comes back to its place before an update replaces it, closing the dialog', () => {
		page('<div id="panel">MODAL</div>');
		modal().attach('o', {});
		const element = document.getElementById('m')!;
		removing(element);
		expect(element.parentElement!.id).toBe('panel');
		expect(modal().of('o')).toBeUndefined();
	});

	it('comes back to its place when a dialog closed in the browser alone is detached', () => {
		page('<div class="antilia-tabs-panels"><div id="panel">MODAL</div></div>');
		modal().attach('o', {});
		modal().detach('o');
		expect(document.getElementById('m')!.parentElement!.id).toBe('panel');
		expect(document.querySelectorAll('.' + LAYER_CARRIER_CLASS)).toHaveLength(0);
		expect(modal().of('o')).toBeUndefined();

		// opened again, it goes to the layer again
		modal().attach('o', {});
		expect(document.getElementById('m')!.parentElement!.classList
			.contains(LAYER_CARRIER_CLASS)).toBe(true);
	});

	it('goes away with its place when an update replaces an element around it', () => {
		page('<div id="panel">MODAL</div>');
		modal().attach('o', {});
		removing(document.getElementById('panel')!);
		expect(document.getElementById('m')).toBeNull();
		expect(modal().of('o')).toBeUndefined();
	});

	it('has the calendar of a date picker in its dialog shown above it', () => {
		page('<div id="panel">MODAL</div>');
		document.querySelector('.modal-dialog-content')!.insertAdjacentHTML('beforeend',
			'<input id="d">');
		modal().attach('o', {});
		const picker = new (window.Wicket!.DatePicker as typeof DatePicker)(
			document.getElementById('d') as HTMLInputElement);
		picker.open();
		const carriers = document.querySelectorAll('.antilia-layer > .' + LAYER_CARRIER_CLASS);
		expect(carriers).toHaveLength(2);
		expect(carriers[0].contains(document.getElementById('m'))).toBe(true);
		expect(carriers[1].contains(picker.popup)).toBe(true);
		expect(Layer.contains(document.getElementById('m')!, picker.popup)).toBe(true);

		// the dialog closing, the calendar goes away with it
		removing(document.getElementById('m')!);
		expect(document.querySelectorAll('.' + LAYER_CARRIER_CLASS)).toHaveLength(0);
	});

	it('stays where it is inside a form, whose fields it has', () => {
		page('<form id="f"><div id="panel">MODAL</div></form>');
		modal().attach('o', {});
		expect(document.getElementById('m')!.parentElement!.id).toBe('panel');
		expect(modal().of('o')).toBeDefined();
	});

	it('stays where it is without a layer', () => {
		Layer.container = null;
		page('<div id="panel">MODAL</div>');
		modal().attach('o', {});
		expect(document.getElementById('m')!.parentElement!.id).toBe('panel');
	});
});
