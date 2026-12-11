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
import { checkFixture, type Contract } from '../src/contract.js';
import { startNotifications as exported } from '../src/index.js';
import { CLOSE_ALL, LEAVE, MAX, PENDING, POSITIONS, SHOW, startNotifications } from '../src/notifications.js';
import notifications from '../contract/notifications.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/notifications/*.html', { query: '?raw', import: 'default',
	eager: true });

/** The contract. */
const CONTRACT = notifications as Contract;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/notifications/${name}`];
}

/** An adapter that records its listeners and the functions registered with it. */
function fake() {
	const added: Array<(element: Element) => void> = [];
	const removing: Array<(element: Element) => void> = [];
	const functions = new Map<string, (args: unknown) => void>();
	const stopped: string[] = [];
	const adapter: Adapter = {
		...noServer,
		register: vi.fn((name: string, fn: (args: unknown) => void) => {
			functions.set(name, fn);
			return () => {
				functions.delete(name);
				stopped.push(`register ${name}`);
			};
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
	/** Calls the function the name registered, as an answer does. */
	const call = (sent: unknown, name = SHOW) => functions.get(name)?.(sent);
	return { adapter, added, removing, functions, stopped, call };
}

let server: ReturnType<typeof fake>;
let stop: Unsubscribe | undefined;

/** Puts the fixture into the page and starts the notifications with the fake adapter. */
function page(html: string): void {
	document.body.innerHTML = html;
	stop = startNotifications(server.adapter);
}

/** The page as the contract's states see it: without the custom properties the module sets through the CSSOM. */
function markup(): string {
	const body = document.body.cloneNode(true) as HTMLElement;
	body.querySelectorAll('[style]').forEach((element) => element.removeAttribute('style'));
	return body.innerHTML.trim();
}

/** The notifications of the live stack, in their order. */
function live(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>('[data-antilia-notifications-live] > .antilia-notification'));
}

/** The texts of the bodies of the notifications of the live stack that do not leave, in their order. */
function bodies(): string[] {
	return live()
		.filter((element) => !element.classList.contains('antilia-notification-leaving'))
		.map((element) => element.querySelector('.antilia-notification-body')?.textContent ?? '');
}

/** Lets the calls' notifications show. */
async function settled(): Promise<void> {
	for (let i = 0; i < 3; i++) {
		await Promise.resolve();
	}
}

/** Sends a pointer or focus event to the element, from the related element. */
function send(element: Element, type: string, related: Element | null = null): void {
	const init = { bubbles: true, cancelable: true, relatedTarget: related };
	element.dispatchEvent(type.startsWith('focus') ? new FocusEvent(type, init) : new PointerEvent(type, init));
}

/** Presses the key in the element. */
function press(element: Element, key: string): KeyboardEvent {
	const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
	element.dispatchEvent(event);
	return event;
}

/** The markup of a host at the position with the notifications, of the level and timeout, their bodies the texts. */
function host(position: string, texts: string[], { level = 'info', timeout = '5000', max = '' } = {}): string {
	const notification = (text: string, at: number) => `<div class="antilia-notification antilia-notification-${level}" ` +
		`id="n${text}" role="status" data-type="${level}" data-timeout="${timeout}" aria-labelledby="n${at}-title">` +
		`<span class="antilia-notification-title" id="n${at}-title">T</span>` +
		`<button type="submit" class="antilia-notification-close">×</button>` +
		`<div class="antilia-notification-body">${text}</div>` +
		`<div class="antilia-notification-countdown" hidden=""></div></div>`;
	const templates = fixture('empty.html').match(/<template[\s\S]*<\/template>/)![0];
	return `<div class="antilia-notifications" data-antilia-notifications="${position}"${max ? ` data-max="${max}"` : ''}>` +
		`<section class="antilia-notifications-stack" aria-live="polite" data-antilia-notifications-live="${position}">` +
		'</section>' +
		`<form method="post"><section class="antilia-notifications-stack" data-antilia-notifications-incoming="">` +
		`${texts.map(notification).join('')}</section></form>${templates}</div>`;
}

/**
 * The markup of a host at the position with a live stack in each place, its own first, and the notifications, in the
 * order the server writes them, each with its body and the place it names, if any.
 */
function placed(position: string, notifications: Array<[string, string?]>, options: { max?: string } = {}): string {
	const lives = [position, ...POSITIONS.filter((each) => each !== position)].map((each) =>
		`<section class="antilia-notifications-stack antilia-notifications-stack-${each}" aria-live="polite" ` +
		`data-antilia-notifications-live="${each}"></section>`).join('');
	let markup = host(position, notifications.map(([text]) => text), options)
		.replace(/<section[^>]*data-antilia-notifications-live="[a-z-]+"><\/section>/, lives);
	for (const [text, place] of notifications) {
		if (place) {
			markup = markup.replace(`id="n${text}" `, `id="n${text}" data-position="${place}" `);
		}
	}
	return markup;
}

/** The texts of the bodies of the notifications that do not leave in the live stack of the place, in their order. */
function at(place: string): string[] {
	return Array.from(document.querySelectorAll<HTMLElement>(
		`[data-antilia-notifications-live="${place}"] > .antilia-notification:not(.antilia-notification-leaving)`))
		.map((element) => element.querySelector('.antilia-notification-body')?.textContent ?? '');
}

beforeEach(() => {
	vi.useFakeTimers();
	server = fake();
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.useRealTimers();
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the notifications a server writes', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startNotifications);
	});

	it('leave a page without any as the server wrote it: the contract\'s empty state', () => {
		page(fixture('empty.html'));

		expect(markup()).toBe(fixture('empty.html').trim());
		expect(checkFixture(CONTRACT, 'empty', markup())).toEqual([]);
	});

	it('go into the live stack, their countdown shown and their button closing them here: the contract\'s shown state',
		() => {
			page(fixture('written.html'));

			expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
			expect(markup()).toBe(fixture('shown.html').trim());
			expect(live()[0].style.getPropertyValue('--antilia-notification-timeout')).toBe('5000ms');
		});

	it('close after their time, leave with their animation, then go: the contract\'s leaving state', () => {
		page(fixture('written.html'));

		vi.advanceTimersByTime(4999);
		expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
		vi.advanceTimersByTime(1);
		expect(checkFixture(CONTRACT, 'leaving', markup())).toEqual([]);
		expect(markup()).toBe(fixture('leaving.html').trim());
		vi.advanceTimersByTime(LEAVE);
		expect(live()).toEqual([]);
	});

	it('stay, with no countdown, when their time is none, as errors', () => {
		page(host('top-right', ['A'], { level: 'error', timeout: '0' }));

		vi.advanceTimersByTime(60_000);
		expect(bodies()).toEqual(['A']);
		expect(live()[0].classList.contains('antilia-notification-timed')).toBe(false);
		expect(live()[0].querySelector('.antilia-notification-countdown')!.hasAttribute('hidden')).toBe(true);
		expect(live()[0].querySelector('button')!.type).toBe('button');
	});

	it('stack the newest first at the top, and last at the bottom', () => {
		page(host('top-right', ['1', '2']));
		document.querySelector('[data-antilia-notifications-incoming]')!.innerHTML = host('top-right', ['3', '4'])
			.match(/<div class="antilia-notification [\s\S]*(?=<\/section><\/form>)/)![0];
		server.added.forEach((listener) => listener(document.querySelector('[data-antilia-notifications-incoming]')!));
		expect(bodies()).toEqual(['3', '4', '1', '2']);

		stop!();
		page(fixture('written-bottom.html'));
		expect(bodies()).toEqual(['4', '5', '6', '7', 'Last.']);
		expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
		document.querySelector('[data-antilia-notifications-incoming]')!.innerHTML = host('bottom-center', ['8'])
			.match(/<div class="antilia-notification [\s\S]*(?=<\/section><\/form>)/)![0];
		server.added.forEach((listener) => listener(document.querySelector('[data-antilia-notifications-incoming]')!));
		expect(bodies()).toEqual(['5', '6', '7', 'Last.', '8']);
	});

	it('close the oldest past the stack\'s maximum, its own or five', () => {
		page(host('top-right', ['1', '2', '3'], { max: '2' }));
		expect(bodies()).toEqual(['1', '2']);
		vi.advanceTimersByTime(LEAVE);
		expect(live()).toHaveLength(2);

		stop!();
		page(host('bottom-left', ['1', '2', '3', '4', '5', '6', '7'], { max: 'x' }));
		expect(MAX).toBe(5);
		expect(bodies()).toEqual(['3', '4', '5', '6', '7']);
	});

	it('close by their button, at once, and by Escape in them, which goes no further', () => {
		page(host('top-right', ['1', '2']));
		const outside = vi.fn();
		document.body.addEventListener('keydown', outside);

		live()[0].querySelector<HTMLElement>('.antilia-notification-close')!.click();
		expect(bodies()).toEqual(['2']);
		expect(checkFixture(CONTRACT, 'leaving', markup())).toEqual([]);

		const escape = press(live()[1].querySelector('.antilia-notification-body')!, 'Escape');
		expect(escape.defaultPrevented).toBe(true);
		expect(outside).not.toHaveBeenCalled();
		expect(bodies()).toEqual([]);

		press(live()[1], 'Enter');
		live()[1].click();
		live()[0].querySelector<HTMLElement>('.antilia-notification-close')!.click();
		expect(outside).toHaveBeenCalledTimes(1);
	});

	it('of a type of the application\'s own, or without a button, keep the contract, and those stay through Escape',
		() => {
			const button = '<button type="submit" class="antilia-notification-close" title="Close" aria-label="Close">×</button>';
			page(fixture('written.html').replace(button, '').replaceAll('antilia-notification-info" id',
				'antilia-notification-note" id').replace('data-type="info" data-timeout', 'data-type="note" data-timeout'));

			expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
			expect(live()[0].dataset.type).toBe('note');
			const escape = press(live()[0].querySelector('.antilia-notification-body')!, 'Escape');
			expect(escape.defaultPrevented).toBe(false);
			expect(bodies()).toEqual(['Hello <b>you</b>.']);
			vi.advanceTimersByTime(5000);
			expect(bodies()).toEqual([]);
		});

	it('ignore what happens outside their notifications, or to one that leaves', () => {
		page(host('top-right', ['1']));
		const stack = document.querySelector('[data-antilia-notifications-live]')!;

		stack.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		press(stack, 'Escape');
		send(stack, 'pointerover');
		send(stack, 'focusin');
		expect(bodies()).toEqual(['1']);
		vi.advanceTimersByTime(5000);
		send(live()[0], 'pointerover');
		expect(live()[0].classList.contains('antilia-notification-paused')).toBe(false);
	});
});

describe('the places of the notifications', () => {
	it('are the corners and the middles of the edges', () => {
		expect(POSITIONS).toEqual(['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right', 'bottom-left',
			'bottom-center', 'bottom-right']);
		expect(CONTRACT.parts[0].attributes!['data-antilia-notifications'].values).toEqual(POSITIONS);
	});

	it('take a written notification into the live stack of its own: the contract\'s written-placed and placed states',
		() => {
			expect(checkFixture(CONTRACT, 'written-placed', fixture('written-placed.html'))).toEqual([]);
			page(fixture('written-placed.html'));

			expect(checkFixture(CONTRACT, 'placed', markup())).toEqual([]);
			expect(markup()).toBe(fixture('placed.html').trim());
			expect([at('top-right'), at('middle-left')]).toEqual([['Hello <b>you</b>.'], ['Mind the stairs.']]);
		});

	it('stack the newest first at the top and last at the bottom of each, the host\'s for one it has not', () => {
		page(placed('top-right', [['5'], ['4', 'bottom-left'], ['3', 'middle-left'], ['2', 'bottom-left'], ['1', 'centre']]));

		expect([at('top-right'), at('bottom-left'), at('middle-left')]).toEqual([['5', '1'], ['2', '4'], ['3']]);

		stop!();
		// A live stack that names no place is its host's.
		page(host('bottom-left', ['1', '2']).replace('id="n2" ', 'id="n2" data-position="top-left" ')
			.replace('data-antilia-notifications-live="bottom-left"', 'data-antilia-notifications-live=""'));
		expect(bodies()).toEqual(['1', '2']);
	});

	it('show the notifications of calls in their places, as many as a stack shows, the host\'s for none or no place',
		async () => {
			page(placed('top-right', [], { max: '2' }));

			server.call({ body: 'A', position: 'bottom-right' });
			server.call({ body: 'B', position: 'bottom-right' });
			server.call({ body: 'C' });
			server.call({ body: 'D', position: 'middle-centre' });
			server.call({ body: 'E', position: 7 });
			server.call({ body: '1', position: 'middle-right' });
			server.call({ body: '2', position: 'middle-right' });
			server.call({ body: '3', position: 'middle-right' });
			await settled();
			expect([at('bottom-right'), at('top-right'), at('middle-right')])
				.toEqual([['A', 'B'], ['E', 'D'], ['3', '2']]);
			expect(live().map((element) => element.getAttribute('data-position')))
				.toEqual([null, null, 'middle-right', 'middle-right', 'bottom-right', 'bottom-right']);
		});

	it('pause, close by Escape and all close in every place', async () => {
		page(placed('top-right', [['1', 'middle-left'], ['2']]));
		const [left] = document.querySelectorAll<HTMLElement>('[data-antilia-notifications-live="middle-left"] > *');

		send(left, 'pointerover');
		vi.advanceTimersByTime(6000);
		expect([at('middle-left'), at('top-right')]).toEqual([['1'], []]);
		press(left.querySelector('button')!, 'Escape');
		expect(at('middle-left')).toEqual([]);

		server.call({ body: '3', position: 'bottom-center' });
		server.call({ body: '4', timeout: 0 });
		await settled();
		server.call(undefined, CLOSE_ALL);
		expect([at('bottom-center'), at('top-right')]).toEqual([[], []]);
	});
});

describe('the countdowns', () => {
	it('wait while the pointer is over a notification, and go on with what was left: the contract\'s paused state', () => {
		page(fixture('written.html'));
		vi.advanceTimersByTime(2000);

		send(live()[0], 'pointerover');
		expect(checkFixture(CONTRACT, 'paused', markup())).toEqual([]);
		expect(markup()).toBe(fixture('paused.html').trim());
		send(live()[0].querySelector('.antilia-notification-body')!, 'pointerover', live()[0]);
		vi.advanceTimersByTime(10_000);
		expect(bodies()).toHaveLength(1);

		send(live()[0].querySelector('.antilia-notification-body')!, 'pointerout', live()[0]);
		vi.advanceTimersByTime(10_000);
		expect(bodies()).toHaveLength(1);
		send(live()[0], 'pointerout');
		expect(checkFixture(CONTRACT, 'shown', markup())).toEqual([]);
		vi.advanceTimersByTime(2999);
		expect(bodies()).toHaveLength(1);
		vi.advanceTimersByTime(1);
		expect(bodies()).toHaveLength(0);
	});

	it('do not wait for the pointer where the host says so', () => {
		page(fixture('written.html').replace('data-pause-on-hover="true"', 'data-pause-on-hover="false"'));

		send(live()[0], 'pointerover');
		expect(live()[0].classList.contains('antilia-notification-paused')).toBe(false);
		vi.advanceTimersByTime(5000);
		expect(bodies()).toEqual([]);
	});

	it('wait while the focus is in a notification, the pointer away or not', () => {
		page(fixture('written.html').replace('data-pause-on-hover="true"', 'data-pause-on-hover="false"'));
		const button = live()[0].querySelector<HTMLElement>('.antilia-notification-close')!;

		send(button, 'focusin');
		expect(live()[0].classList.contains('antilia-notification-paused')).toBe(true);
		send(button, 'focusout', live()[0].querySelector('.antilia-notification-body'));
		vi.advanceTimersByTime(10_000);
		expect(bodies()).toHaveLength(1);
		send(button, 'focusout', document.body);
		vi.advanceTimersByTime(5000);
		expect(bodies()).toHaveLength(0);
	});

	it('stop for the notifications an update takes out of the page', () => {
		page(host('top-right', ['1', '2']));
		const [first, second] = live();

		server.removing.forEach((listener) => listener(first));
		server.removing.forEach((listener) => listener(document.querySelector('[data-antilia-notifications-live]')!));
		vi.advanceTimersByTime(10_000);
		expect([first.isConnected, second.isConnected]).toEqual([true, true]);
		expect(first.classList.contains('antilia-notification-leaving')).toBe(false);
	});
});

describe('the focus of a notification that goes', () => {
	it('goes to the close button of the next one, or of the one before, or leaves', () => {
		page(host('bottom-right', ['1', '2', '3']));
		const buttons = live().map((element) => element.querySelector<HTMLElement>('.antilia-notification-close')!);

		buttons[1].focus();
		press(buttons[1], 'Escape');
		expect(document.activeElement).toBe(buttons[2]);
		press(buttons[2], 'Escape');
		expect(document.activeElement).toBe(buttons[0]);
		press(buttons[0], 'Escape');
		expect(document.activeElement).toBe(document.body);
	});

	it('stays where it is when it was not in the notification', () => {
		page(host('top-right', ['1']) + '<input id="other">');
		const other = document.getElementById('other')!;
		other.focus();

		vi.advanceTimersByTime(5000);
		expect(document.activeElement).toBe(other);
	});
});

describe('the notifications an answer calls for', () => {
	it('show from the template of their level, their texts as text: the contract\'s called state', async () => {
		page(fixture('empty.html'));

		server.call({ type: 'success', title: 'Saved', body: 'The order <b>A-1</b> was saved.' });
		await settled();
		expect(checkFixture(CONTRACT, 'called', markup())).toEqual([]);
		expect(live()[0].querySelector('b')).toBeNull();
		expect(live()[0].id).toMatch(/^notifications~\d+$/);
		expect(live()[0].getAttribute('aria-labelledby')).toBe(`${live()[0].id}-title`);
	});

	it('show as information, titled by their level, without a body or with their own time, as they say', async () => {
		page(fixture('empty.html'));

		server.call({ type: 'alarm', body: 'B', timeout: 1200.4 });
		server.call({ type: 'warning', title: 'Only a title', timeout: -1 });
		server.call({ type: 'error', title: null, body: 7, timeout: Number.NaN });
		await settled();
		expect(live()).toHaveLength(3);
		const [error, warning, info] = live();
		expect([info.dataset.type, info.dataset.timeout, info.querySelector('.antilia-notification-title')!.textContent])
			.toEqual(['info', '1200', 'Information']);
		expect([warning.dataset.timeout, warning.querySelector('.antilia-notification-body')])
			.toEqual(['5000', null]);
		expect([error.dataset.timeout, error.querySelector('.antilia-notification-title')!.textContent,
			error.querySelector('.antilia-notification-body')!.textContent]).toEqual(['0', 'Error', '7']);
	});

	it('show from the template of a type of the page\'s own, and a type that is no name as information', async () => {
		const note = '<template data-antilia-notification="note"><div class="antilia-notification antilia-notification-note" ' +
			'role="status" data-type="note" data-timeout="5000"><span class="antilia-notification-title">Note</span>' +
			'<div class="antilia-notification-body"></div></div></template>';
		page(host('top-right', []).replace(/<\/div>$/, `${note}</div>`));

		server.call({ type: 'note', body: 'A' });
		server.call({ type: 'note"] , template', body: 'B' });
		server.call({ type: 'x'.repeat(41), body: 'C' });
		await settled();
		expect(live().map((each) => [each.dataset.type, each.querySelector('.antilia-notification-title')!.textContent,
			each.querySelector('.antilia-notification-body')!.textContent]))
			.toEqual([['info', 'Information', 'C'], ['info', 'Information', 'B'], ['note', 'Note', 'A']]);
		expect(live()[2].classList.contains('antilia-notification-note')).toBe(true);
	});

	it('show nothing for a call without a title or a text, or that is no object', async () => {
		page(fixture('empty.html'));

		for (const sent of [undefined, null, 'Saved', 5, { type: 'success' }, { title: '', body: '' }]) {
			server.call(sent);
		}
		await settled();
		expect(live()).toEqual([]);
	});

	it('show in the last host still on the page, at most as many as it shows, of the last that wait', async () => {
		page(`<div id="first">${host('top-right', [])}</div>${host('bottom-center', [], { max: '3' })}`);

		for (let at = 1; at <= PENDING + 5; at++) {
			server.call({ body: String(at) });
		}
		await settled();
		expect(bodies()).toEqual(['53', '54', '55']);
		expect(document.querySelector('#first .antilia-notification')).toBeNull();

		server.removing.forEach((listener) => listener(document.body.lastElementChild!));
		document.body.lastElementChild!.remove();
		server.call({ body: 'Next' });
		await settled();
		expect(document.querySelector('#first .antilia-notification-body')!.textContent).toBe('Next');
	});

	it('tell the console when the page has no host, or the host no template of the level', async () => {
		const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
		page('<p>Nothing</p>');

		server.call({ body: 'A' });
		await settled();
		expect(error).toHaveBeenCalledWith('@antilia/rendered: antilia.notifications.show: the page has no notifications to show it in');

		document.body.innerHTML = host('top-right', []).replace(/<template data-antilia-notification="error">[\s\S]*?<\/template>/, '');
		server.added.forEach((listener) => listener(document.body.firstElementChild!));
		server.call({ type: 'error', body: 'B' });
		await settled();
		expect(error).toHaveBeenCalledWith('@antilia/rendered: antilia.notifications.show: the notifications have no template of the level error');
		expect(live()).toEqual([]);
	});

	it('take no id the page has, as one of the notifications the server wrote', async () => {
		page(host('top-right', []).replace('<div class="antilia-notifications"', '<div id="h" class="antilia-notifications"'));

		server.call({ body: 'A' });
		await settled();
		const made = Number(live()[0].id.replace(/^h~/, ''));
		document.body.insertAdjacentHTML('beforeend', `<p id="h~${made + 1}"></p>`);
		server.call({ body: 'B' });
		await settled();
		expect(live().map(({ id }) => id)).toEqual([`h~${made + 2}`, `h~${made}`]);
	});

	it('close all at once, those waiting to show too, by an answer\'s call', async () => {
		page(host('top-right', ['1', '2']));
		server.call({ body: '3' });

		server.call(undefined, CLOSE_ALL);
		expect(bodies()).toEqual([]);
		await settled();
		expect(bodies()).toEqual([]);
		vi.advanceTimersByTime(LEAVE);
		expect(live()).toEqual([]);

		server.call({}, CLOSE_ALL);
		server.call({ body: '4' });
		await settled();
		expect(bodies()).toEqual(['4']);
	});

	it('name themselves after a host without an id by the widget', async () => {
		page(host('top-right', []));

		server.call({ body: 'A' });
		await settled();
		expect(live()[0].id).toMatch(/^antilia-notifications~\d+$/);
	});
});

describe('starting the notifications', () => {
	it('starts those an update brings, and the host around what it brings, once', () => {
		page('<main></main>');
		document.querySelector('main')!.innerHTML = host('top-right', ['1']);
		server.added.forEach((listener) => listener(document.querySelector('main')!));
		expect(bodies()).toEqual(['1']);

		server.added.forEach((listener) => listener(live()[0]));
		server.added.forEach((listener) => listener(document.querySelector('main')!));
		expect(bodies()).toEqual(['1']);

		document.querySelector('main')!.innerHTML = '<div data-antilia-notifications="top-right"></div>';
		server.added.forEach((listener) => listener(document.querySelector('main')!));
		expect(bodies()).toEqual([]);
	});

	it('starts a document once, registers the function answers call, and stops once', () => {
		document.body.innerHTML = host('top-right', ['1']);
		const first = startNotifications(server.adapter);
		expect(startNotifications(server.adapter)).toBe(first);
		expect(server.adapter.register).toHaveBeenCalledTimes(2);
		expect(server.adapter.register).toHaveBeenCalledWith(SHOW, expect.any(Function));
		expect(server.adapter.register).toHaveBeenCalledWith(CLOSE_ALL, expect.any(Function));

		first();
		first();
		expect(server.stopped).toEqual([`register ${SHOW}`, `register ${CLOSE_ALL}`, 'added', 'removing']);
		live()[0].querySelector<HTMLElement>('.antilia-notification-close')!.click();
		expect(live()[0].classList.contains('antilia-notification-leaving')).toBe(false);

		stop = startNotifications(server.adapter);
		expect(stop).not.toBe(first);
		live()[0].querySelector<HTMLElement>('.antilia-notification-close')!.click();
		expect(live()[0].classList.contains('antilia-notification-leaving')).toBe(true);
	});

	it('listens to the document it is given', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = host('top-right', ['1']);
		const stopOther = startNotifications(fake().adapter, other);

		expect(other.querySelector('[data-antilia-notifications-live] > .antilia-notification')).not.toBeNull();
		stopOther();
	});
});
