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
 * The notifications whose markup a server writes (contract/notifications.json): it moves those of a render into the
 * live stack of their place, closes each after its time, by its button, with Escape where it has one, past the stack's maximum or all
 * at once by an answer's call, waits while the pointer or the focus is in one, and shows those an answer calls for from
 * the server's templates. It writes no markup and no text as markup: it moves the server's elements, clones its
 * templates and sets texts.
 */

import type { Adapter, Unsubscribe } from './adapter.js';

/** The attribute of a host, whose value is where its notifications stack: `top-right`, `bottom-center`. */
const HOST = 'data-antilia-notifications';

/** The attribute of a host's live stack, whose value is its place; the host's own first, whose value may be empty. */
const LIVE = 'data-antilia-notifications-live';

/** The attribute of a notification that names its own place. */
const POSITION = 'data-position';

/** The places of the notifications: the corners, and the middles of the edges. */
export const POSITIONS: readonly string[] = ['top-left', 'top-center', 'top-right', 'middle-left', 'middle-right',
	'bottom-left', 'bottom-center', 'bottom-right'];

/** The attribute of a host's incoming stack. */
const INCOMING = 'data-antilia-notifications-incoming';

/** The attribute of a host's template of a notification, whose value is its level. */
const TEMPLATE = 'data-antilia-notification';

/** The classes of the parts this module reads and sets, Advanced Widgets' own. */
const NOTIFICATION = 'antilia-notification';
const CLOSE = 'antilia-notification-close';
const TITLE = 'antilia-notification-title';
const BODY = 'antilia-notification-body';
const COUNTDOWN = 'antilia-notification-countdown';
const TIMED = 'antilia-notification-timed';
const PAUSED = 'antilia-notification-paused';
const LEAVING = 'antilia-notification-leaving';

/** The custom property the countdown's animation lasts. */
const DURATION = '--antilia-notification-timeout';

/** How long a notification takes to leave, its style sheet's animation, before it is taken out of the page. */
export const LEAVE = 200;

/** The levels, each with a template; a call of a type of the page's own shows from its template, else as information. */
const LEVELS = new Set(['success', 'info', 'warning', 'error']);

/** The name of a type a call may send: a level, or one of the page's own. */
const TYPE = /^[a-z][a-z0-9-]{0,39}$/;

/** How many notifications a stack shows at most when its host does not say. */
export const MAX = 5;

/** How many notifications of calls may wait to be shown at once; the oldest go first past that. */
export const PENDING = 50;

/** The name of the function an answer calls to show a notification. */
export const SHOW = 'antilia.notifications.show';

/** The call of an answer closing every notification shown, and those of calls not shown yet. */
export const CLOSE_ALL = 'antilia.notifications.close-all';

/** A notification on the page, and its countdown. */
interface Shown {
	element: HTMLElement;
	/** The milliseconds left before it closes; 0 for one that stays until the user closes it. */
	remaining: number;
	/** When its countdown last started. */
	started: number;
	timer: number | undefined;
	hovered: boolean;
	focused: boolean;
	closed: boolean;
}

/** A notification a call sends, as the server writes it: `{ type, title, body, timeout, position }`. */
interface Sent {
	level: string;
	title: string;
	body: string;
	timeout: number | undefined;
	position: string | undefined;
}

/** What a started document keeps. */
interface Page {
	/** The hosts, in the order first seen: a call shows its notification in the last still on the page. */
	hosts: HTMLElement[];
	/** The notifications of calls not shown yet. */
	pending: Sent[];
	/** Whether showing them is planned. */
	flushing: boolean;
	/** The live stacks whose events it listens for. */
	listened: WeakSet<Element>;
	/** Takes its listeners away. */
	listening: AbortController;
}

/** The notifications on the page, by their elements. */
const shown = new WeakMap<Element, Shown>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The number of the last notification made from a template, for its id. */
let made = 0;

/** The window of the document. */
function windowOf(page: Document): Window & typeof globalThis {
	return (page.defaultView ?? window) as Window & typeof globalThis;
}

/** The notification that `node` is, or is in. */
function notificationOf(node: EventTarget | null): HTMLElement | null {
	return node instanceof Element ? node.closest<HTMLElement>(`.${NOTIFICATION}`) : null;
}

/** The live stacks of `host`, its own first. */
function livesOf(host: HTMLElement): HTMLElement[] {
	return Array.from(host.querySelectorAll<HTMLElement>(`:scope > [${LIVE}]`));
}

/** The place of the live stack `live` of `host`: the one it names, else the host's. */
function placeOf(host: HTMLElement, live: HTMLElement): string {
	return live.getAttribute(LIVE) || (host.getAttribute(HOST) ?? '');
}

/** The live stack of `host` at `position`: its own for none, or for a place it has no stack for. */
function liveOf(host: HTMLElement, position?: string | null): HTMLElement | null {
	const lives = livesOf(host);
	return (position ? lives.find((live) => placeOf(host, live) === position) : undefined) ?? lives[0] ?? null;
}

/** Whether the notifications of the live stack `live` of `host` stack at the bottom of the window, the newest last. */
function atBottom(host: HTMLElement, live: HTMLElement): boolean {
	return placeOf(host, live).startsWith('bottom');
}

/** How many notifications a stack of `host` shows at most. */
function maxOf(host: HTMLElement): number {
	const max = Number(host.dataset.max);
	return Number.isInteger(max) && max > 0 ? max : MAX;
}

/** Whether the countdowns of `host` wait while the pointer is over their notifications. */
function pausesOnHover(host: HTMLElement): boolean {
	return host.dataset.pauseOnHover !== 'false';
}

/** The host `element` is in. */
function hostOf(element: Element): HTMLElement | null {
	return element.closest<HTMLElement>(`[${HOST}]`);
}

/** Starts the hosts in `root`, and the one `root` is in: their new notifications go into their live stacks. */
function start(page: Page, root: ParentNode): void {
	const found = new Set<HTMLElement>();
	if (root instanceof Element) {
		const around = hostOf(root);
		if (around) {
			found.add(around);
		}
	}
	root.querySelectorAll<HTMLElement>(`[${HOST}]`).forEach((host) => found.add(host));
	found.forEach((host) => {
		const own = liveOf(host);
		if (!own) {
			return;
		}
		if (!page.hosts.includes(host)) {
			page.hosts.push(host);
		}
		livesOf(host).forEach((live) => listen(page, live));
		// The server writes them in the order of the host's own place, the newest first at the top.
		const incoming = Array.from(host.querySelectorAll<HTMLElement>(`[${INCOMING}] > .${NOTIFICATION}`));
		const oldest = atBottom(host, own) ? incoming : incoming.reverse();
		grouped(host, oldest, (element) => element.getAttribute(POSITION)).forEach((elements, live) => {
			place(host, live, atBottom(host, live) ? elements : elements.reverse());
		});
	});
}

/** `items`, in their order, by the live stack of `host` at the place `positionOf` gives each. */
function grouped<T>(host: HTMLElement, items: T[], positionOf: (item: T) => string | null | undefined):
	Map<HTMLElement, T[]> {
	const groups = new Map<HTMLElement, T[]>();
	items.forEach((item) => {
		const live = liveOf(host, positionOf(item));
		if (live) {
			groups.set(live, [...(groups.get(live) ?? []), item]);
		}
	});
	return groups;
}

/**
 * Puts `notifications`, the newest first at the top and last at the bottom, into the live stack `live` of `host`, and
 * starts them.
 */
function place(host: HTMLElement, live: HTMLElement, notifications: HTMLElement[]): void {
	if (notifications.length === 0) {
		return;
	}
	if (atBottom(host, live)) {
		live.append(...notifications);
	} else {
		live.prepend(...notifications);
	}
	notifications.forEach((element) => begin(element, host));
	trim(host, live);
}

/** Starts the countdown of a notification put into a live stack, once. */
function begin(element: HTMLElement, host: HTMLElement): void {
	if (shown.has(element)) {
		return;
	}
	// In the live stack the button closes it here; its submit is for a page without JavaScript.
	element.querySelectorAll<HTMLButtonElement>(`button.${CLOSE}`).forEach((button) => {
		button.type = 'button';
	});
	const time = Number(element.dataset.timeout);
	const remaining = Number.isFinite(time) && time > 0 ? time : 0;
	const notification: Shown = {
		element,
		remaining,
		started: 0,
		timer: undefined,
		hovered: false,
		focused: element.contains(element.ownerDocument.activeElement),
		closed: false
	};
	shown.set(element, notification);
	if (remaining > 0) {
		element.classList.add(TIMED);
		element.style.setProperty(DURATION, `${remaining}ms`);
		element.querySelector<HTMLElement>(`.${COUNTDOWN}`)?.removeAttribute('hidden');
	}
	run(notification, host);
}

/** The notifications of a live stack that are not leaving, from the oldest. */
function staying(host: HTMLElement, live: HTMLElement): HTMLElement[] {
	const all = Array.from(live.children).filter(
		(child): child is HTMLElement => child instanceof HTMLElement && shown.has(child) && !shown.get(child)?.closed
	);
	return atBottom(host, live) ? all : all.reverse();
}

/** Closes the oldest notifications of a live stack past its maximum. */
function trim(host: HTMLElement, live: HTMLElement): void {
	const all = staying(host, live);
	all.slice(0, Math.max(0, all.length - maxOf(host))).forEach((element) => {
		close(shown.get(element)!);
	});
}

/** Whether `notification` waits: the focus is in it, or the pointer is over it where that pauses. */
function waits(notification: Shown, host: HTMLElement | null): boolean {
	return notification.focused || (notification.hovered && host !== null && pausesOnHover(host));
}

/** Starts or goes on with the countdown of `notification`, unless it stays, is closed or waits. */
function run(notification: Shown, host: HTMLElement | null): void {
	if (notification.closed || notification.remaining <= 0 || notification.timer !== undefined || waits(notification, host)) {
		return;
	}
	notification.element.classList.remove(PAUSED);
	notification.started = Date.now();
	notification.timer = windowOf(notification.element.ownerDocument).setTimeout(() => close(notification),
		notification.remaining);
}

/** Stops the countdown of `notification` while the user is in it. */
function pause(notification: Shown, host: HTMLElement | null): void {
	if (notification.timer === undefined || !waits(notification, host)) {
		return;
	}
	windowOf(notification.element.ownerDocument).clearTimeout(notification.timer);
	notification.timer = undefined;
	notification.remaining = Math.max(0, notification.remaining - (Date.now() - notification.started));
	notification.element.classList.add(PAUSED);
}

/** Forgets the countdown of `notification`, which is closing or leaving the page. */
function stop(notification: Shown): void {
	notification.closed = true;
	if (notification.timer !== undefined) {
		windowOf(notification.element.ownerDocument).clearTimeout(notification.timer);
		notification.timer = undefined;
	}
}

/**
 * Closes `notification`: it leaves with its animation and is then taken out of the page. When it had the focus, the
 * next notification's close button gets it, or the one before, or else the focus leaves it.
 */
function close(notification: Shown): void {
	if (notification.closed) {
		return;
	}
	stop(notification);
	const element = notification.element;
	const focused = element.contains(element.ownerDocument.activeElement);
	element.classList.add(LEAVING);
	element.removeAttribute('role');
	if (focused) {
		focusAfter(element);
	}
	windowOf(element.ownerDocument).setTimeout(() => element.remove(), LEAVE);
}

/** Moves the focus from `element`, which leaves, to the close button of a notification next to it. */
function focusAfter(element: HTMLElement): void {
	const siblings = Array.from(element.parentElement?.children ?? []);
	const at = siblings.indexOf(element);
	const button = (sibling: Element) =>
		sibling.classList.contains(LEAVING) ? null : sibling.querySelector<HTMLElement>(`.${CLOSE}`);
	const next =
		siblings.slice(at + 1).map(button).find((found) => found !== null) ??
		siblings.slice(0, Math.max(0, at)).reverse().map(button).find((found) => found !== null);
	const active = element.ownerDocument.activeElement;
	if (next) {
		next.focus();
	} else if (active instanceof HTMLElement && element.contains(active)) {
		active.blur();
	}
}

/** Listens, once, for what the user does with the notifications of a live stack. */
function listen(page: Page, live: HTMLElement): void {
	if (page.listened.has(live)) {
		return;
	}
	page.listened.add(live);
	const options = { signal: page.listening.signal };
	const of = (event: Event) => {
		const element = notificationOf(event.target);
		const notification = element && live.contains(element) ? shown.get(element) : undefined;
		return notification && !notification.closed ? notification : undefined;
	};
	live.addEventListener('click', (event) => {
		const notification = of(event);
		if (notification && event.target instanceof Element && event.target.closest(`.${CLOSE}`)) {
			event.preventDefault();
			close(notification);
		}
	}, options);
	live.addEventListener('keydown', (event) => {
		const notification = of(event);
		if (notification && event.key === 'Escape' && notification.element.querySelector(`.${CLOSE}`)) {
			// Escape closes the notification the focus is in, and nothing around it, as a dialog.
			event.preventDefault();
			event.stopPropagation();
			close(notification);
		}
	}, options);
	live.addEventListener('focusin', (event) => {
		const notification = of(event);
		if (notification) {
			notification.focused = true;
			pause(notification, hostOf(live));
		}
	}, options);
	live.addEventListener('focusout', (event) => {
		const notification = of(event);
		if (notification && !notification.element.contains(event.relatedTarget as Node | null)) {
			notification.focused = false;
			run(notification, hostOf(live));
		}
	}, options);
	live.addEventListener('pointerover', (event) => {
		const notification = of(event);
		if (notification && !notification.element.contains(event.relatedTarget as Node | null)) {
			notification.hovered = true;
			pause(notification, hostOf(live));
		}
	}, options);
	live.addEventListener('pointerout', (event) => {
		const notification = of(event);
		if (notification && !notification.element.contains(event.relatedTarget as Node | null)) {
			notification.hovered = false;
			run(notification, hostOf(live));
		}
	}, options);
}

/** Forgets the countdowns of the notifications in `element`, which an update takes out of the page. */
function removing(page: Page, element: Element): void {
	const notifications = element.classList.contains(NOTIFICATION)
		? [element]
		: Array.from(element.querySelectorAll(`.${NOTIFICATION}`));
	notifications.forEach((node) => {
		const notification = shown.get(node);
		if (notification) {
			stop(notification);
		}
	});
	if (element.hasAttribute(HOST) || element.querySelector(`[${HOST}]`)) {
		page.hosts = page.hosts.filter((host) => !element.contains(host));
	}
}

/** The notification a call sends, read as data: `null` for one with neither a title nor a text. */
function read(sent: unknown): Sent | null {
	if (typeof sent !== 'object' || sent === null) {
		return null;
	}
	const { type, title, body, timeout, position } = sent as Record<string, unknown>;
	const text = (value: unknown) => (value === undefined || value === null ? '' : String(value));
	const notification: Sent = {
		level: typeof type === 'string' && TYPE.test(type) ? type : 'info',
		title: text(title),
		body: text(body),
		timeout: typeof timeout === 'number' && Number.isFinite(timeout) && timeout >= 0 ? Math.round(timeout) : undefined,
		position: typeof position === 'string' && POSITIONS.includes(position) ? position : undefined
	};
	return notification.title === '' && notification.body === '' ? null : notification;
}

/**
 * Shows the notification an answer's call sends, `{ type, title, body, timeout, position }`, with the others sent with
 * it.
 */
function show(page: Page, sent: unknown): void {
	const notification = read(sent);
	if (!notification) {
		return;
	}
	page.pending.push(notification);
	if (page.pending.length > PENDING) {
		page.pending = page.pending.slice(-PENDING);
	}
	if (!page.flushing) {
		page.flushing = true;
		queueMicrotask(() => flush(page));
	}
}

/** Closes every notification of the page's hosts, and forgets those of calls not shown yet. */
function closeAll(page: Page): void {
	page.pending = [];
	page.hosts.filter((host) => host.isConnected).forEach((host) => {
		livesOf(host).forEach((live) => staying(host, live).forEach((element) => close(shown.get(element)!)));
	});
}

/**
 * Shows the notifications of calls that wait, in the host shown last, each in the live stack of its place; those past
 * a stack's maximum would go at once.
 */
function flush(page: Page): void {
	page.flushing = false;
	const sent = page.pending;
	page.pending = [];
	page.hosts = page.hosts.filter((host) => host.isConnected);
	const host = page.hosts.at(-1);
	if (!host || !liveOf(host)) {
		console.error(`@antilia/rendered: ${SHOW}: the page has no notifications to show it in`);
		return;
	}
	grouped(host, sent, (notification) => notification.position).forEach((notifications, live) => {
		const elements = notifications
			.slice(-maxOf(host))
			.map((notification) => fromTemplate(host, notification))
			.filter((element): element is HTMLElement => element !== null);
		// The newest goes on top at the top, last at the bottom.
		place(host, live, atBottom(host, live) ? elements : elements.reverse());
	});
}

/** A notification made from the template of its type in `host`, with its texts and its time. */
function fromTemplate(host: HTMLElement, sent: Sent): HTMLElement | null {
	const of = (type: string) => host.querySelector<HTMLTemplateElement>(`:scope > template[${TEMPLATE}="${type}"]`);
	const template = of(sent.level) ?? (LEVELS.has(sent.level) ? null : of('info'));
	const copy = template?.content.firstElementChild?.cloneNode(true);
	if (!(copy instanceof HTMLElement)) {
		console.error(`@antilia/rendered: ${SHOW}: the notifications have no template of the level ${sent.level}`);
		return null;
	}
	const prefix = host.id || 'antilia-notifications';
	// past the ids of the notifications the server wrote, which may count as these do
	do {
		made += 1;
	} while (host.ownerDocument.getElementById(`${prefix}~${made}`));
	copy.id = `${prefix}~${made}`;
	const title = copy.querySelector<HTMLElement>(`.${TITLE}`);
	if (title) {
		if (sent.title !== '') {
			title.textContent = sent.title;
		}
		title.id = `${copy.id}-title`;
		copy.setAttribute('aria-labelledby', title.id);
	}
	const body = copy.querySelector<HTMLElement>(`.${BODY}`);
	if (sent.body === '') {
		body?.remove();
	} else if (body) {
		body.textContent = sent.body;
	}
	if (sent.timeout !== undefined) {
		copy.dataset.timeout = String(sent.timeout);
	}
	if (sent.position !== undefined) {
		copy.setAttribute(POSITION, sent.position);
	}
	return copy;
}

/**
 * Starts the notifications of the document, those an update of the page brings too, and shows those the server's
 * answers call for; once for a document.
 *
 * @param adapter the server's, which tells of the elements an update puts into the page or takes out, and calls SHOW
 *        and CLOSE_ALL
 * @param document the document
 * @returns stops them
 */
export function startNotifications(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const page: Page = {
		hosts: [],
		pending: [],
		flushing: false,
		listened: new WeakSet(),
		listening: new AbortController()
	};
	const unsubscribe = [
		adapter.register(SHOW, (sent) => show(page, sent)),
		adapter.register(CLOSE_ALL, () => closeAll(page)),
		adapter.onNodeAdded((element) => start(page, element)),
		adapter.onNodeRemoving((element) => removing(page, element))
	];
	start(page, document);
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			page.listening.abort();
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(document, stop);
	return stop;
}
