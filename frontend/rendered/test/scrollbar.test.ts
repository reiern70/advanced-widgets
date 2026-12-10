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

import { type Adapter, type Call, type CallPhase, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startScrollbars as exported } from '../src/index.js';
import { SCROLL_CALL, startScrollbars } from '../src/scrollbar.js';
import scrollbar from '../contract/scrollbar.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/scrollbar/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = scrollbar as unknown as Contract;

let stop: Unsubscribe | undefined;

/** An adapter keeping what the module gives it: the function an answer calls and the listeners of the updates. */
interface Server extends Adapter {
	call(sent: unknown): void;
	add(element: Element): void;
	remove(element: Element): void;
	called(phase: CallPhase): void;
}

function server(): Server {
	let called: (sent: unknown) => void = () => undefined;
	let added: (element: Element) => void = () => undefined;
	let removing: (element: Element) => void = () => undefined;
	let calls: (call: Call, phase: CallPhase) => void = () => undefined;
	return {
		...noServer,
		register: vi.fn((name: string, fn: (sent: unknown) => void) => {
			expect(name).toBe(SCROLL_CALL);
			called = fn;
			return () => undefined;
		}),
		onNodeAdded: (listener) => {
			added = listener;
			return () => undefined;
		},
		onNodeRemoving: (listener) => {
			removing = listener;
			return () => undefined;
		},
		onCall: (listener) => {
			calls = listener;
			return () => undefined;
		},
		call: (sent) => called(sent),
		called: (phase) => calls({ element: document.body, event: 'save', fields: {} }, phase),
		add: (element) => added(element),
		remove: (element) => removing(element)
	};
}

/** Puts the fixture into the page, starts the bars with the adapter and gives the element of `selector`. */
function page(name: string, adapter: Adapter = noServer, selector = '#notes'): HTMLElement {
	document.body.innerHTML = FIXTURES[`../contract/scrollbar/${name}`];
	stop = startScrollbars(adapter);
	return document.querySelector<HTMLElement>(selector)!;
}

/** Gives an element the sizes a browser lays it out in. */
function size(element: Element, sizes: Record<string, number>): void {
	for (const [name, value] of Object.entries(sizes)) {
		Object.defineProperty(element, name, { configurable: true, writable: true, value });
	}
}

/** Lays out the host as 100 pixels high, scrolling 400, and its vertical rail as 100 pixels long, and redraws. */
function overflow(host: HTMLElement, top = 0): void {
	size(host, { clientHeight: 100, scrollHeight: 400, scrollTop: top, clientWidth: 200, scrollWidth: 200 });
	host.parentElement!.querySelectorAll('.antilia-scrollbar-rail').forEach((rail) => size(rail, { clientHeight: 100 }));
	host.dispatchEvent(new Event('scroll'));
}

function tracks(host: HTMLElement): HTMLElement[] {
	return Array.from(host.parentElement!.querySelectorAll<HTMLElement>(':scope > .antilia-scrollbar-track'));
}

function thumb(host: HTMLElement): HTMLElement {
	return host.parentElement!.querySelector<HTMLElement>('.antilia-scrollbar-thumb')!;
}

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
});

describe('the scroll bars', () => {
	it('are started from the package, once for a document', () => {
		expect(exported).toBe(startScrollbars);
		stop = startScrollbars(noServer);
		expect(startScrollbars(noServer)).toBe(stop);
	});

	it('keep the contract in the markup of every state', () => {
		for (const [state, { fixtures }] of Object.entries(CONTRACT.states)) {
			for (const fixture of fixtures) {
				expect(checkFixture(CONTRACT, state, FIXTURES[`../contract/scrollbar/${fixture}`]), state).toEqual([]);
			}
		}
	});

	it('put a marked element into a wrapper holding its bar, hidden while nothing overflows', () => {
		const host = page('vertical.html');

		const wrapper = host.parentElement!;
		expect(wrapper.className).toBe('antilia-scrollbar');
		expect(wrapper.parentElement).toBe(document.body);
		expect(host.classList.contains('antilia-scrollbar-host')).toBe(true);
		const [track] = tracks(host);
		expect(tracks(host)).toHaveLength(1);
		expect(track.className).toBe('antilia-scrollbar-track antilia-scrollbar-track--y');
		expect(track.getAttribute('aria-hidden')).toBe('true');
		expect(track.hidden).toBe(true);
		expect(track.querySelector(':scope > .antilia-scrollbar-rail > .antilia-scrollbar-thumb')).not.toBeNull();
		expect(wrapper.classList.contains('antilia-scrollbar--both')).toBe(false);
	});

	it('size and place the thumb for the scroll position', () => {
		const host = page('vertical.html');

		overflow(host, 150);

		const [track] = tracks(host);
		expect(track.hidden).toBe(false);
		expect(thumb(host).style.height).toBe('25px');
		expect(thumb(host).style.transform).toBe('translateY(37.5px)');

		size(host, { scrollHeight: 10_000, scrollTop: 0 });
		host.dispatchEvent(new Event('scroll'));
		expect(thumb(host).style.height).toBe('24px');
		expect(thumb(host).style.transform).toBe('translateY(0px)');
	});

	it('draw both bars of an element of both axes, the horizontal one by its width', () => {
		const host = page('both.html', noServer, '#map');

		const [y, x] = tracks(host);
		expect(y.classList.contains('antilia-scrollbar-track--y')).toBe(true);
		expect(x.classList.contains('antilia-scrollbar-track--x')).toBe(true);
		expect(host.parentElement!.classList.contains('antilia-scrollbar--both')).toBe(true);

		size(host, { clientHeight: 100, scrollHeight: 100, clientWidth: 100, scrollWidth: 200, scrollLeft: 100 });
		x.querySelectorAll('.antilia-scrollbar-rail').forEach((rail) => size(rail, { clientWidth: 100 }));
		host.dispatchEvent(new Event('scroll'));
		expect(y.hidden).toBe(true);
		expect(x.hidden).toBe(false);
		const bar = x.querySelector<HTMLElement>('.antilia-scrollbar-thumb')!;
		expect(bar.style.width).toBe('50px');
		expect(bar.style.transform).toBe('translateX(50px)');
	});

	it('draw the bars of the axes the CSS of an element of no axis lets it scroll along', () => {
		document.body.innerHTML = FIXTURES['../contract/scrollbar/auto.html'];
		document.querySelector<HTMLElement>('#notes')!.style.setProperty('overflow-x', 'scroll');
		stop = startScrollbars(noServer);

		const host = document.querySelector<HTMLElement>('#notes')!;
		expect(tracks(host).map((track) => track.className)).toEqual(['antilia-scrollbar-track antilia-scrollbar-track--x']);
	});

	it('draw no bar on an element of no axis whose CSS does not let it scroll, nor on one drawn by another script', () => {
		const host = page('auto.html');

		expect(tracks(host)).toEqual([]);
		expect(host.classList.contains('antilia-scrollbar-host')).toBe(true);

		stop?.();
		document.body.innerHTML = '<div id="drawn" class="antilia-scrollbar-host" data-antilia-scrollbar="y"></div>';
		stop = startScrollbars(noServer);
		expect(document.querySelector('#drawn')!.parentElement).toBe(document.body);
	});

	it('draw the vertical bar of the first element of a wrapper the server writes in that wrapper', () => {
		const host = page('wrapped.html', noServer, '#cities');

		expect(host.parentElement!.parentElement).toBe(document.body);
		expect(document.querySelectorAll('.antilia-scrollbar')).toHaveLength(1);
		expect(host.classList.contains('antilia-scrollbar-host')).toBe(true);
		expect(tracks(host).map((track) => track.className)).toEqual(['antilia-scrollbar-track antilia-scrollbar-track--y']);
	});

	it('draw the bar of a data table\'s body of a height', () => {
		document.body.innerHTML = '<table><tbody><tr><td><div class="ant-data-table-body" data-dt-body-height="10em">' +
			'<table></table></div></td></tr></tbody></table>';
		document.querySelector<HTMLElement>('.ant-data-table-body')!.style.setProperty('overflow-y', 'auto');
		stop = startScrollbars(noServer);

		const body = document.querySelector<HTMLElement>('.ant-data-table-body')!;
		expect(body.parentElement!.className).toBe('antilia-scrollbar');
		expect(body.parentElement!.parentElement!.localName).toBe('td');
		expect(tracks(body)).toHaveLength(1);
	});

	it('run the vertical bar below the header and lay the strip inside the border', () => {
		const host = page('header.html', noServer, '#cities');
		size(host.querySelector('thead')!, { offsetHeight: 30 });

		overflow(host);

		const wrapper = host.parentElement!;
		expect(wrapper.style.getPropertyValue('--antilia-scrollbar-inset-top')).toBe('30px');
		expect(wrapper.style.getPropertyValue('--antilia-scrollbar-radius-top-right')).toBe('0px');
		expect(wrapper.style.getPropertyValue('--antilia-scrollbar-background')).toBe('transparent');
	});

	it('take the strip\'s background from the nearest element painted', () => {
		document.body.style.setProperty('background-color', 'rgb(1, 2, 3)');
		const host = page('vertical.html');

		expect(host.parentElement!.style.getPropertyValue('--antilia-scrollbar-background')).toBe('rgb(1, 2, 3)');
		document.body.style.removeProperty('background-color');
	});

	it('give the bars to a host an update brings, in the wrapper of the one it replaced', () => {
		const adapter = server();
		const host = page('vertical.html', adapter);
		const wrapper = host.parentElement!;

		adapter.remove(host);
		expect(tracks(host)).toEqual([]);
		expect(host.classList.contains('antilia-scrollbar-host')).toBe(false);
		const next = document.createElement('div');
		next.id = 'notes';
		next.setAttribute('data-antilia-scrollbar', 'y');
		host.replaceWith(next);
		adapter.add(next);

		expect(next.parentElement).toBe(wrapper);
		expect(tracks(next)).toHaveLength(1);
		expect(document.querySelectorAll('.antilia-scrollbar-track')).toHaveLength(1);
	});

	it('give the bars to the hosts inside an element an update brings, and take those of an element taken out', () => {
		const adapter = server();
		page('wrapped.html', adapter, '#cities');
		const panel = document.createElement('section');
		panel.append(Object.assign(document.createElement('div'), { id: 'more' }));
		panel.firstElementChild!.setAttribute('data-antilia-scrollbar', 'y');
		document.body.append(panel);
		adapter.add(panel);

		expect(panel.querySelectorAll('.antilia-scrollbar > #more + .antilia-scrollbar-track')).toHaveLength(1);
		adapter.remove(panel);
		expect(panel.querySelectorAll('.antilia-scrollbar-track')).toHaveLength(0);
		expect(document.querySelector('#cities')!.classList.contains('antilia-scrollbar-host')).toBe(true);
	});

	it('take the bars of a host found out of the page as they redraw, and all of them as they stop', () => {
		const host = page('vertical.html');
		const wrapper = host.parentElement!;
		wrapper.remove();
		host.dispatchEvent(new Event('scroll'));
		expect(tracks(host)).toEqual([]);

		stop?.();
		document.body.innerHTML = FIXTURES['../contract/scrollbar/both.html'];
		stop = startScrollbars(noServer);
		overflow(document.querySelector<HTMLElement>('#map')!);
		stop();
		expect(document.querySelectorAll('.antilia-scrollbar-track')).toHaveLength(0);
		expect(document.querySelector('.antilia-scrollbar')!.getAttribute('style')).toBeFalsy();
	});

	it('put back what an update that morphs the markup takes of them', async () => {
		const host = page('wrapped.html', noServer, '#cities');
		host.setAttribute('data-antilia-scrollbar', 'y');
		stop?.();
		stop = startScrollbars(noServer);
		overflow(host);
		const wrapper = host.parentElement!;
		const [track] = tracks(host);

		host.className = 'cities';
		wrapper.className = '';
		wrapper.removeAttribute('style');
		track.remove();
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(host.className).toBe('cities antilia-scrollbar-host');
		expect(wrapper.className).toBe('antilia-scrollbar');
		expect(tracks(host)).toEqual([track]);
		expect(wrapper.style.getPropertyValue('--antilia-scrollbar-inset-top')).toBe('0px');
	});

	it('put a host an update took out of its wrapper into one again', async () => {
		const host = page('vertical.html');
		const wrapper = host.parentElement!;

		document.body.append(host);
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(wrapper.children).toHaveLength(0);
		expect(host.parentElement).not.toBe(wrapper);
		expect(host.parentElement!.className).toBe('antilia-scrollbar');
		expect(tracks(host)).toHaveLength(1);
	});

	it('give the bars to the hosts an update made of elements already in the page once its call is done', () => {
		const adapter = server();
		page('vertical.html', adapter);
		const late = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'late' }));
		late.setAttribute('data-antilia-scrollbar', 'y');

		adapter.called('start');
		expect(late.parentElement).toBe(document.body);
		adapter.called('done');
		expect(late.parentElement!.className).toBe('antilia-scrollbar');
		expect(tracks(late)).toHaveLength(1);
	});

	it('redraw as the children of the host change', async () => {
		const host = page('vertical.html');
		overflow(host);
		size(host, { scrollHeight: 100 });

		host.append(document.createElement('p'));
		await new Promise((resolve) => setTimeout(resolve, 0));

		expect(tracks(host)[0].hidden).toBe(true);
	});
});

describe('the thumb and the track', () => {
	it('scroll the host as the thumb is dragged, until it is let go', () => {
		const host = page('vertical.html');
		overflow(host);
		const handle = thumb(host);

		handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientY: 10 }));
		expect(host.parentElement!.classList.contains('antilia-scrollbar--dragging')).toBe(true);
		handle.dispatchEvent(new MouseEvent('pointermove', { clientY: 35 }));
		expect(host.scrollTop).toBe(100);

		handle.dispatchEvent(new MouseEvent('pointerup', {}));
		expect(host.parentElement!.classList.contains('antilia-scrollbar--dragging')).toBe(false);
		handle.dispatchEvent(new MouseEvent('pointermove', { clientY: 85 }));
		expect(host.scrollTop).toBe(100);
	});

	it('scroll the host along the horizontal bar as its thumb is dragged', () => {
		const host = page('both.html', noServer, '#map');
		size(host, { clientHeight: 100, scrollHeight: 100, clientWidth: 100, scrollWidth: 200, scrollLeft: 0 });
		const [, x] = tracks(host);
		x.querySelectorAll('.antilia-scrollbar-rail').forEach((rail) => size(rail, { clientWidth: 100 }));
		host.dispatchEvent(new Event('scroll'));
		const handle = x.querySelector<HTMLElement>('.antilia-scrollbar-thumb')!;

		handle.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 0 }));
		handle.dispatchEvent(new MouseEvent('pointermove', { clientX: 25 }));
		expect(host.scrollLeft).toBe(50);
		handle.dispatchEvent(new MouseEvent('pointercancel', {}));
	});

	it('page towards a press on the track, before or after the thumb', () => {
		const host = page('vertical.html');
		overflow(host);
		host.scrollBy = vi.fn();
		const handle = thumb(host);
		handle.getBoundingClientRect = () => ({ top: 40, left: 0 }) as DOMRect;
		const [track] = tracks(host);

		track.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientY: 10 }));
		expect(host.scrollBy).toHaveBeenLastCalledWith({ top: -90, left: 0, behavior: 'smooth' });
		track.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientY: 90 }));
		expect(host.scrollBy).toHaveBeenLastCalledWith({ top: 90, left: 0, behavior: 'smooth' });
		track.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 2, clientY: 90 }));
		expect(host.scrollBy).toHaveBeenCalledTimes(2);
	});

	it('page sideways along the horizontal track', () => {
		const host = page('both.html', noServer, '#map');
		size(host, { clientHeight: 100, scrollHeight: 100, clientWidth: 100, scrollWidth: 200, scrollLeft: 0 });
		const [, x] = tracks(host);
		x.querySelectorAll('.antilia-scrollbar-rail').forEach((rail) => size(rail, { clientWidth: 100 }));
		host.dispatchEvent(new Event('scroll'));
		host.scrollBy = vi.fn();
		x.querySelector<HTMLElement>('.antilia-scrollbar-thumb')!.getBoundingClientRect = () => ({ top: 0, left: 0 }) as DOMRect;

		x.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 80 }));
		expect(host.scrollBy).toHaveBeenLastCalledWith({ top: 0, left: 90, behavior: 'smooth' });
	});

	it('do nothing on a press while nothing overflows', () => {
		const host = page('vertical.html');
		host.scrollBy = vi.fn();

		tracks(host)[0].dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0, clientY: 10 }));

		expect(host.scrollBy).not.toHaveBeenCalled();
	});
});

describe('an answer\'s call', () => {
	it('scrolls a host to its top, its bottom or a position', () => {
		const adapter = server();
		const host = page('both.html', adapter, '#map');
		overflow(host, 150);

		adapter.call({ id: 'map', to: 'bottom' });
		expect(host.scrollTop).toBe(300);
		adapter.call({ id: 'map', to: 'top' });
		expect(host.scrollTop).toBe(0);
		adapter.call({ id: 'map', top: 40, left: 10 });
		expect([host.scrollTop, host.scrollLeft]).toEqual([40, 10]);
		adapter.call({ id: 'map', top: Number.NaN, left: '5' });
		expect([host.scrollTop, host.scrollLeft]).toEqual([40, 10]);
	});

	it('scrolls smoothly when asked to', () => {
		const adapter = server();
		const host = page('vertical.html', adapter);
		host.scrollTo = vi.fn() as typeof host.scrollTo;

		adapter.call({ id: 'notes', top: 40, smooth: true });

		expect(host.scrollTo).toHaveBeenCalledWith({ top: 40, behavior: 'smooth' });
	});

	it('scrolls a host so that an element inside it starts at its top, below the header, and sideways into view', () => {
		const adapter = server();
		const host = page('header.html', adapter, '#cities');
		overflow(host, 20);
		size(host.querySelector('thead')!, { offsetHeight: 30 });
		host.getBoundingClientRect = () => ({ top: 100, left: 0, width: 200 }) as DOMRect;
		const row = host.querySelectorAll('tr')[2];
		row.getBoundingClientRect = () => ({ top: 250, left: 220, width: 50 }) as DOMRect;

		adapter.call({ id: 'cities', element: ':scope > table > tbody > tr:nth-child(2)' });

		expect(host.scrollTop).toBe(140);
		expect(host.scrollLeft).toBe(220);
	});

	it('gives the bars to the host it scrolls that has none yet', () => {
		const adapter = server();
		document.body.innerHTML = '<div id="late"></div>';
		stop = startScrollbars(adapter);
		const late = document.querySelector<HTMLElement>('#late')!;
		late.setAttribute('data-antilia-scrollbar', 'y');

		adapter.call({ id: 'late', top: 5 });

		expect(late.parentElement!.className).toBe('antilia-scrollbar');
		expect(late.scrollTop).toBe(5);
	});

	it('is left out when it is no object, names no host or an element that is none or not inside', () => {
		const adapter = server();
		const host = page('vertical.html', adapter);
		document.body.append(Object.assign(document.createElement('div'), { id: 'plain' }));
		host.scrollTo = vi.fn() as typeof host.scrollTo;

		for (const sent of [null, 'notes', { id: 7, top: 5 }, { id: 'missing', top: 5 }, { id: 'plain', top: 5 },
			{ id: 'x'.repeat(501), top: 5 }, { id: 'notes', element: 'p:::' }, { id: 'notes', element: 'p'.repeat(501) },
			{ id: 'notes', element: '#plain' }, { id: 'notes', element: ':scope' }]) {
			adapter.call(sent);
		}

		expect(host.scrollTop).toBe(0);
		expect(document.querySelector<HTMLElement>('#plain')!.scrollTop).toBe(0);
	});
});
