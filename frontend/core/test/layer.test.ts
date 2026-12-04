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
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DatePicker, Layer, LAYER_CARRIER_CLASS, LAYER_CLASS, ModalDialog } from '../src/index.js';
import { setHost, standaloneHost, type Host } from '../src/host.js';

/**
 * A host telling of the updates of the page as Wicket does: removing(element) calls the listeners
 * of DOM_NODE_REMOVING, before the page takes the element away.
 */
function updatingHost(): Host & { removing(element: Element): void } {
	const listeners = new Set<(element: Element) => void>();
	return {
		...standaloneHost,
		onNodeRemoving(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		removing(element) {
			[...listeners].forEach((listener) => listener(element));
		}
	};
}

function layer(): HTMLElement | null {
	return document.querySelector<HTMLElement>('body > .' + LAYER_CLASS);
}

afterEach(() => {
	Layer.container = undefined;
	setHost();
	document.body.innerHTML = '';
	document.documentElement.removeAttribute('lang');
});

describe('Layer', () => {
	it('shows an element at the end of the body, keeping its id, and puts it back', () => {
		document.body.innerHTML = '<main><div class="tabs"><p>before</p><div id="m">dialog</div>' +
			'<p>after</p></div></main>';
		const element = document.getElementById('m')!;
		const raised = Layer.raise(element)!;

		expect(raised.isRaised()).toBe(true);
		expect(document.body.lastElementChild).toBe(layer());
		expect(layer()!.style.position).toBe('absolute');
		expect(element.parentElement).toBe(raised.carrier);
		expect(raised.carrier.classList.contains(LAYER_CARRIER_CLASS)).toBe(true);
		expect(document.getElementById('m')).toBe(element);
		expect(document.querySelector('.tabs')!.innerHTML).toBe('<p>before</p><!--' +
			LAYER_CARRIER_CLASS + '--><p>after</p>');
		expect(Layer.raise(element)).toBe(raised);
		expect(Layer.raisedOf(element)).toBe(raised);

		raised.lower();
		expect(raised.isRaised()).toBe(false);
		expect(document.querySelector('.tabs')!.innerHTML).toBe('<p>before</p><div id="m">dialog' +
			'</div><p>after</p>');
		expect(layer()!.children).toHaveLength(0);
		expect(Layer.raisedOf(element)).toBeNull();
	});

	it('takes the look, the theme and the language of the place, unless the layer has them', () => {
		document.documentElement.lang = 'en';
		document.body.innerHTML = '<section lang="de" dir="rtl" data-bs-theme="dark" ' +
			'class="antilia-theme antilia-theme-dark antilia-look-bootstrap wide" ' +
			'data-antilia-look="bootstrap"><div id="m"></div></section><div id="n"></div>';
		const section = document.querySelector('section')!;
		section.style.setProperty('--antilia-theme-primary', '#123456');
		section.style.fontSize = '12px';

		const carrier = Layer.raise(document.getElementById('m')!)!.carrier;
		expect(carrier.getAttribute('lang')).toBe('de');
		expect(carrier.getAttribute('dir')).toBe('rtl');
		expect(carrier.getAttribute('data-bs-theme')).toBe('dark');
		expect(carrier.getAttribute('data-antilia-look')).toBe('bootstrap');
		expect([...carrier.classList]).toEqual([LAYER_CARRIER_CLASS, 'antilia-look-bootstrap',
			'antilia-theme', 'antilia-theme-dark']);
		expect(carrier.style.getPropertyValue('--antilia-theme-primary')).toBe('#123456');
		expect(carrier.style.fontSize).toBe('12px');

		// what the layer has already, around it, the carrier does not take
		const other = Layer.raise(document.getElementById('n')!)!.carrier;
		expect(other.getAttribute('lang')).toBeNull();
		expect(other.getAttribute('data-antilia-look')).toBeNull();
		expect([...other.classList]).toEqual([LAYER_CARRIER_CLASS]);
		expect(other.getAttribute('style')).toBeNull();
	});

	it('is the element the setting names, or none', () => {
		document.body.innerHTML = '<div id="own"></div><div id="other"></div><p id="a"></p>' +
			'<p id="b"></p><p id="c"></p><p id="d"></p>';
		Layer.container = 'own';
		expect(Layer.raise(document.getElementById('a')!)!.carrier.parentElement!.id).toBe('own');
		Layer.container = document.getElementById('other')!;
		expect(Layer.raise(document.getElementById('b')!)!.carrier.parentElement!.id).toBe('other');
		Layer.container = () => document.getElementById('own');
		expect(Layer.raise(document.getElementById('c')!)!.carrier.parentElement!.id).toBe('own');
		expect(layer()).toBeNull();

		Layer.container = null;
		expect(Layer.element()).toBeNull();
		expect(Layer.raise(document.getElementById('d')!)).toBeNull();
		Layer.container = 'missing';
		expect(Layer.raise(document.getElementById('d')!)).toBeNull();
		expect(document.getElementById('d')!.parentElement).toBe(document.body);
	});

	it('raises no element out of the page, nor the one the layer is in', () => {
		document.body.innerHTML = '<div id="own"><p id="inside"></p></div>';
		expect(Layer.raise(document.createElement('div'))).toBeNull();
		Layer.container = 'own';
		expect(Layer.raise(document.getElementById('own')!)).toBeNull();
		expect(Layer.raise(document.getElementById('inside')!)).toBeNull();
	});

	it('tells what is in an element, following the elements raised back to their places', () => {
		document.body.innerHTML = '<div id="dialog"><span id="picker"><b id="calendar">' +
			'<i id="day"></i></b></span></div><div id="out"></div>';
		const dialog = document.getElementById('dialog')!;
		const day = document.getElementById('day')!;
		expect(Layer.contains(dialog, day)).toBe(true);
		Layer.raise(document.getElementById('calendar')!);
		expect(dialog.contains(day)).toBe(false);
		expect(Layer.contains(dialog, day)).toBe(true);
		expect(Layer.placeOf(day)!.parentElement!.id).toBe('picker');
		expect(Layer.contains(dialog, document.getElementById('out'))).toBe(false);
		expect(Layer.contains(dialog, null)).toBe(false);
		expect(Layer.placeOf(document.getElementById('out'))).toBeNull();

		// the dialog raised too: what was raised from it is still in it
		Layer.raise(dialog);
		expect(Layer.contains(dialog, day)).toBe(true);
	});

	it('puts the element back before the page replaces it, and drops it with its place', () => {
		const host = updatingHost();
		setHost(host);
		document.body.innerHTML = '<div id="panel"><div id="m"></div></div>';
		const element = document.getElementById('m')!;
		const onGone = vi.fn();
		const raised = Layer.raise(element, { onGone })!;

		// the page replacing the element: it is back in its place first, where the new one goes
		host.removing(element);
		expect(raised.isRaised()).toBe(false);
		expect(element.parentElement!.id).toBe('panel');
		expect(onGone).not.toHaveBeenCalled();

		// the page replacing an element around the place: the element goes away with it
		const again = Layer.raise(element, { onGone })!;
		host.removing(document.getElementById('panel')!);
		expect(again.isRaised()).toBe(false);
		expect(element.isConnected).toBe(false);
		expect(document.getElementById('panel')!.childNodes).toHaveLength(0);
		expect(layer()!.children).toHaveLength(0);
		expect(onGone).toHaveBeenCalledTimes(1);

		// an element no longer raised hears of no update
		host.removing(document.body);
		expect(onGone).toHaveBeenCalledTimes(1);
	});

	it('takes an element out of the page with its carrier', () => {
		document.body.innerHTML = '<div id="panel"><div id="m"></div></div>';
		const raised = Layer.raise(document.getElementById('m')!)!;
		raised.remove();
		raised.remove();
		raised.lower();
		expect(document.getElementById('m')).toBeNull();
		expect(document.getElementById('panel')!.childNodes).toHaveLength(0);
		expect(layer()!.children).toHaveLength(0);
	});

	it('shares the setting and the layer with the other scripts of the page', () => {
		document.body.innerHTML = '<div class="' + LAYER_CLASS + '" id="made"></div><p id="a"></p>';
		expect(Layer.element()!.id).toBe('made');
		const shared = (globalThis as unknown as Record<symbol, { container: unknown }>)[
			Symbol.for('antilia.layer.settings')];
		shared.container = null;
		expect(Layer.container).toBeNull();
	});
});

describe('the calendar of a date picker in the layer', () => {
	function picker(html: string): DatePicker {
		document.body.innerHTML = html;
		return new DatePicker(document.getElementById('d') as HTMLInputElement);
	}

	function rect(element: Element, box: Partial<DOMRect>): void {
		vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({ x: 0, y: 0, top: 0, left: 0,
			bottom: 0, right: 0, width: 0, height: 0, ...box, toJSON: () => ({}) } as DOMRect);
	}

	function size(element: HTMLElement, width: number, height: number): void {
		vi.spyOn(element, 'offsetWidth', 'get').mockReturnValue(width);
		vi.spyOn(element, 'offsetHeight', 'get').mockReturnValue(height);
	}

	it('opens out of a box that scrolls, fixed under the field, and goes back when closed', () => {
		const date = picker('<div class="side" style="overflow: auto; height: 50px">' +
			'<input id="d"></div><button id="out">out</button>');
		rect(date.wrapper, { top: 100, bottom: 130, left: 40, right: 240 });
		size(date.popup, 280, 300);

		date.open();
		expect(date.popup.parentElement!.classList.contains(LAYER_CARRIER_CLASS)).toBe(true);
		expect(date.popup.id).toBe('d-calendar');
		expect(date.popup.classList.contains('antilia-datepicker-raised')).toBe(true);
		expect(date.popup.style.top).toBe('134px');
		expect(date.popup.style.left).toBe('40px');
		expect(document.activeElement!.closest('.antilia-datepicker-popup')).toBe(date.popup);

		// a click in the calendar is no click outside the picker
		date.popup.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
		expect(date.isOpen()).toBe(true);

		// it follows the field as a box around it scrolls
		rect(date.wrapper, { top: 60, bottom: 90, left: 40, right: 240 });
		document.querySelector('.side')!.dispatchEvent(new Event('scroll'));
		expect(date.popup.style.top).toBe('94px');

		document.getElementById('out')!.dispatchEvent(new MouseEvent('mousedown',
			{ bubbles: true }));
		expect(date.isOpen()).toBe(false);
		expect(date.popup.parentElement).toBe(date.wrapper);
		expect(date.popup.classList.contains('antilia-datepicker-raised')).toBe(false);
		expect(date.popup.style.top).toBe('');
		expect(layer()!.children).toHaveLength(0);
	});

	it('opens above the field, and from its right edge, where there is no room', () => {
		const date = picker('<input id="d">');
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(600);
		vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(800);
		rect(date.wrapper, { top: 500, bottom: 530, left: 600, right: 790 });
		size(date.popup, 280, 300);

		date.open();
		expect(date.popup.style.top).toBe('196px');
		expect(date.popup.style.left).toBe('510px');
		expect(date.wrapper.classList.contains('antilia-datepicker-up')).toBe(true);
		expect(date.wrapper.classList.contains('antilia-datepicker-end')).toBe(true);

		// the window resized, there is room below
		vi.spyOn(window, 'innerHeight', 'get').mockReturnValue(1000);
		window.dispatchEvent(new Event('resize'));
		expect(date.popup.style.top).toBe('534px');
		expect(date.wrapper.classList.contains('antilia-datepicker-up')).toBe(false);
		date.close(true);
		expect(document.activeElement).toBe(date.field);
	});

	it('stays in the wrapper without a layer', () => {
		Layer.container = null;
		const date = picker('<input id="d">');
		date.open();
		expect(date.popup.parentElement).toBe(date.wrapper);
		expect(date.popup.classList.contains('antilia-datepicker-raised')).toBe(false);
		expect(date.popup.style.top).toBe('');
	});

	it('goes back into the wrapper when the picker is taken away', () => {
		const date = picker('<input id="d">');
		date.open();
		date.destroy();
		expect(document.getElementById('d-calendar')).toBeNull();
		expect(layer()!.children).toHaveLength(0);
	});

	it('is in the wrapper again when the page draws the picker anew', () => {
		const date = picker('<input id="d">');
		date.open();
		const again = new DatePicker(date.input);
		expect(again.wrapper).toBe(date.wrapper);
		expect(document.querySelectorAll('.antilia-datepicker-popup')).toHaveLength(1);
		expect(layer()!.children).toHaveLength(0);
	});

	it('goes away with its picker when the page replaces an element around it', () => {
		const host = updatingHost();
		setHost(host);
		const date = picker('<div id="panel"><input id="d"></div>');
		date.open();
		host.removing(document.getElementById('panel')!);
		expect(layer()!.children).toHaveLength(0);
		expect(date.popup.isConnected).toBe(true);
		expect(date.popup.parentElement).toBe(date.wrapper);
	});

	it('takes the focus from a dialog keeping it, whose field it belongs to', () => {
		document.body.innerHTML = '<div class="modal-dialog-overlay"><div class="modal-dialog">' +
			'<button id="first">first</button><input id="d"></div></div>';
		const dialog = new ModalDialog(document.querySelector<HTMLElement>('.modal-dialog-overlay')!);
		const date = new DatePicker(document.getElementById('d') as HTMLInputElement);
		date.open();
		const day = document.activeElement as HTMLElement;
		day.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
		expect(date.popup.contains(document.activeElement)).toBe(true);
		expect(date.isOpen()).toBe(true);

		// focus outside both goes back to the dialog
		const out = document.createElement('button');
		document.body.append(out);
		out.focus();
		expect(document.activeElement).not.toBe(out);
		expect(Layer.contains(dialog.overlay, document.activeElement)).toBe(true);
		dialog.destroy();
	});
});
