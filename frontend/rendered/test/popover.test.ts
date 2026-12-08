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

import { type Adapter, type Fields, noServer, type Unsubscribe } from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startPopovers as exported } from '../src/index.js';
import { placeBubble } from '../src/placement.js';
import { CLOSE, OPENING, startPopovers } from '../src/popover.js';
import popover from '../contract/popover.json';

const FIXTURES = import.meta.glob<string>('../contract/popover/*.html', { query: '?raw', import: 'default', eager: true });

const CONTRACT = popover as unknown as Contract;

const TRIGGER = '<button type="button" id="status-button">Status</button><button type="button" id="other">Other</button>';

/** A fixture, its bubble out of the top layer, which jsdom has not. */
function fixture(name: string): string {
	return FIXTURES[`../contract/popover/${name}`].replace(' popover="manual"', '');
}

/** The popover as the page has it, in the top layer, the properties set through the CSSOM aside. */
function written(): string {
	const host = document.querySelector('[data-antilia-popover]')!.cloneNode(true) as HTMLElement;
	host.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
	host.querySelector('.antilia-popover')?.setAttribute('popover', 'manual');
	return host.outerHTML;
}

/** An adapter whose popovers send `close`, which it records. */
function server() {
	const fired: Array<[Element, string, Fields | undefined]> = [];
	const adapter: Adapter = {
		...noServer,
		takes: (_element: Element, event: string) => event === CLOSE,
		fire: vi.fn((element: Element, event: string, fields?: Fields) => {
			fired.push([element, event, fields]);
			return true;
		})
	};
	return { adapter, fired };
}

let stop: Unsubscribe | undefined;

function page(name: string, adapter: Adapter = noServer): { host: HTMLElement; bubble: HTMLElement; trigger: HTMLElement } {
	document.body.innerHTML = TRIGGER + fixture(name);
	stop = startPopovers(adapter);
	return {
		host: document.querySelector<HTMLElement>('[data-antilia-popover]')!,
		bubble: document.querySelector<HTMLElement>('.antilia-popover')!,
		trigger: document.getElementById('status-button')!
	};
}

/** Lets the module see what changed in the page. */
function settle(): Promise<void> {
	return new Promise((resolve) => setTimeout(resolve, 0));
}

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the popovers', () => {
	it('have fixtures that keep their contract', () => {
		for (const [state, { fixtures }] of Object.entries(CONTRACT.states)) {
			for (const name of fixtures) {
				expect(checkFixture(CONTRACT, state, FIXTURES[`../contract/popover/${name}`]), `${state}: ${name}`).toEqual([]);
			}
		}
	});

	it('show an open one at its trigger, which says it is expanded, and focus it', () => {
		const { bubble, trigger } = page('open.html');

		expect(bubble.hidden).toBe(false);
		expect(bubble.getAttribute('data-side')).toBe('bottom');
		expect(bubble.getAttribute('data-align')).toBe('center');
		expect(bubble.style.getPropertyValue('--antilia-popover-x')).toMatch(/^-?\d+px$/);
		expect(bubble.style.getPropertyValue('--antilia-popover-y')).toMatch(/^-?\d+px$/);
		expect(bubble.style.getPropertyValue('--antilia-popover-arrow')).toMatch(/^-?\d+px$/);
		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(trigger.classList.contains('antilia-popover-open')).toBe(true);
		expect(document.activeElement).toBe(bubble);
		expect(checkFixture(CONTRACT, 'placed', written())).toEqual([]);
	});

	it('focus the element of the body with autofocus', () => {
		document.body.innerHTML = TRIGGER + fixture('open.html').replace('All systems', '<input autofocus>All systems');
		stop = startPopovers(noServer);

		expect(document.activeElement).toBe(document.querySelector('input'));
	});

	it('leave a closed one closed', () => {
		const { trigger } = page('closed.html');

		expect(trigger.hasAttribute('aria-expanded')).toBe(false);
	});

	it('show none whose trigger is not in the page, or has an id they do not take', () => {
		document.body.innerHTML = fixture('open.html');
		stop = startPopovers(noServer);
		expect(document.querySelector<HTMLElement>('.antilia-popover')!.hidden).toBe(true);
		stop();

		document.body.innerHTML = '<button id="a b">Status</button>' + fixture('open.html').replace('"status-button"', '"a b"');
		stop = startPopovers(noServer);
		expect(document.querySelector<HTMLElement>('.antilia-popover')!.hidden).toBe(true);
	});

	it('close with Escape, give the focus back and send close', () => {
		const { adapter, fired } = server();
		const { host, bubble, trigger } = page('open.html', adapter);

		bubble.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

		expect(bubble.hidden).toBe(true);
		expect(trigger.getAttribute('aria-expanded')).toBe('false');
		expect(trigger.classList.contains('antilia-popover-open')).toBe(false);
		expect(document.activeElement).toBe(trigger);
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
		expect(checkFixture(CONTRACT, 'closing', written())).toEqual([]);
	});

	it('leave Escape to what took it inside', () => {
		const { bubble } = page('open.html');
		bubble.addEventListener('keydown', (event) => event.preventDefault());

		bubble.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));

		expect(bubble.hidden).toBe(false);
	});

	it('close with their cross', () => {
		const { adapter, fired } = server();
		const { host, bubble, trigger } = page('open.html', adapter);

		bubble.querySelector<HTMLElement>('.antilia-popover-close')!.click();

		expect(bubble.hidden).toBe(true);
		expect(document.activeElement).toBe(trigger);
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
	});

	it('close with a press outside, without taking the focus', () => {
		const { adapter, fired } = server();
		const { host, bubble } = page('open.html', adapter);
		const other = document.getElementById('other')!;
		other.focus();

		other.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

		expect(bubble.hidden).toBe(true);
		expect(document.activeElement).toBe(other);
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
	});

	it('stay open with a press inside', () => {
		const { bubble } = page('open.html');

		bubble.querySelector('.antilia-popover-body')!.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));

		expect(bubble.hidden).toBe(false);
	});

	it('close with a click on their trigger, which goes no further', () => {
		const { adapter, fired } = server();
		const { host, bubble, trigger } = page('open.html', adapter);
		const clicked = vi.fn();
		trigger.addEventListener('click', clicked);

		trigger.click();

		expect(bubble.hidden).toBe(true);
		expect(clicked).not.toHaveBeenCalled();
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
	});

	it('stay closed, without the server, once the user closed one', async () => {
		const { bubble } = page('open.html');

		bubble.querySelector<HTMLElement>('.antilia-popover-close')!.click();
		document.body.append(document.createElement('p'));
		await settle();

		expect(bubble.hidden).toBe(true);
	});

	it('forget one the server wrote closed, and open it as it opens anew', async () => {
		const { adapter } = server();
		const { host, trigger } = page('open.html', adapter);
		document.querySelector<HTMLElement>('.antilia-popover-close')!.click();

		host.outerHTML = fixture('closed.html');
		await settle();
		expect(trigger.getAttribute('aria-expanded')).toBe('false');

		document.querySelector('[data-antilia-popover]')!.outerHTML = fixture('open.html').replace('"1"', '"2"');
		await settle();
		const bubble = document.querySelector<HTMLElement>('.antilia-popover')!;
		expect(bubble.hidden).toBe(false);
		expect(trigger.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(bubble);
	});

	it('keep one open that an update writes again, and its trigger written again', async () => {
		const { host } = page('open.html');

		host.outerHTML = fixture('open.html');
		document.getElementById('status-button')!.outerHTML = '<button type="button" id="status-button">Status</button>';
		await settle();

		const bubble = document.querySelector<HTMLElement>('.antilia-popover')!;
		expect(bubble.hidden).toBe(false);
		expect(bubble.getAttribute('data-side')).toBe('bottom');
		expect(document.getElementById('status-button')!.getAttribute('aria-expanded')).toBe('true');
		expect(document.activeElement).toBe(bubble);
	});

	it('close one whose trigger left the page', async () => {
		const { adapter, fired } = server();
		const { host, bubble, trigger } = page('open.html', adapter);

		trigger.remove();
		await settle();

		expect(bubble.hidden).toBe(true);
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
	});

	it('keep one open at a time', async () => {
		const { adapter, fired } = server();
		const { host, bubble } = page('open.html', adapter);
		const second = document.createElement('div');
		second.innerHTML = fixture('plain.html').replace('id="status"', 'id="second"').replace('"status-button"', '"other"');
		document.body.append(second);
		await settle();

		expect(bubble.hidden).toBe(true);
		expect(second.querySelector<HTMLElement>('.antilia-popover')!.hidden).toBe(false);
		expect(fired).toEqual([[host, CLOSE, { [OPENING]: '1' }]]);
	});

	it('take the widest a bubble gets of a length, nothing else', async () => {
		const { host, bubble } = page('styled.html');
		expect(bubble.style.getPropertyValue('--antilia-popover-max-width')).toBe('16rem');

		host.setAttribute('data-max-width', '1px;color:red');
		await settle();

		expect(bubble.style.getPropertyValue('--antilia-popover-max-width')).toBe('');
	});

	it('open at the placement asked', () => {
		const { bubble } = page('styled.html');

		expect(bubble.getAttribute('data-align')).toBe('start');
	});

	it('stop listening once stopped, and start a document once', () => {
		const { bubble } = page('open.html');
		expect(startPopovers(noServer)).toBe(stop);

		stop!();
		bubble.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

		expect(bubble.hidden).toBe(false);
		expect(exported).toBe(startPopovers);
	});
});

describe('the placement of a bubble', () => {
	const viewport = { width: 1000, height: 800 };
	const box = (left: number, top: number, width = 100, height = 30) =>
		({ left, top, width, height, right: left + width, bottom: top + height });

	it('puts it under its trigger, centered, as asked', () => {
		expect(placeBubble(box(400, 100), 200, 100, viewport, 'bottom-center'))
			.toEqual({ side: 'bottom', align: 'center', x: 350, y: 140, arrow: 100, cramped: false });
	});

	it('turns it to the other side without room, and slides it into the window', () => {
		const placed = placeBubble(box(0, 740), 200, 100, viewport, 'bottom-center');

		expect(placed.side).toBe('top');
		expect(placed.x).toBe(8);
		expect(placed.arrow).toBe(42);
	});

	it('takes the side with the most room for auto, and bottom-center for a placement unknown', () => {
		expect(placeBubble(box(850, 400), 120, 60, viewport, 'auto').side).toBe('left');
		expect(placeBubble(box(400, 100), 200, 100, viewport, 'nowhere'))
			.toEqual(placeBubble(box(400, 100), 200, 100, viewport, 'bottom-center'));
	});

	it('pushes it into the window, over its trigger, without room anywhere', () => {
		expect(placeBubble(box(0, 0, 1000, 800), 200, 100, viewport, 'bottom-center').cramped).toBe(true);
	});
});
