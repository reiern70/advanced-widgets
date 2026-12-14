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
 * The session guard: the page waits for the end of its session, asks the server near it, warns
 * in a modal dialog with a count-down and a button that keeps the session, and goes to the
 * application's page once the session ended. While a hold keeps the session, as while files go,
 * the page keeps it rather than warn. The dialog is built with the DOM, its texts set as text, its
 * look set through the CSSOM; a page restyles it by its classes with !important.
 *
 * The server's answers: {"left": seconds} or {"redirect": "/path"}. The settings, the content of
 * the page's meta: {"url", "end", "seconds", "warning": {"seconds", "title", "message", "keep"}}.
 */

/** The longest text the dialog shows, in characters. */
const MAX_TEXT = 500;

/** The milliseconds the page waits past the end, so that the server finds it ended. */
export const END_MARGIN = 2_000;

/** The wait after a question that failed, in milliseconds. */
export const RETRY = 60_000;

/** The longest wait of a timer. */
const LONGEST = 2_147_483_647;

/** The dialog's class. */
export const DIALOG_CLASS = 'antilia-session-guard';

/** What the dialog says, and when. */
export interface GuardWarning {
	seconds: number;
	title: string;
	message: string;
	keep: string;
}

/** The guard's settings, the content of the page's meta. */
export interface GuardSettings {
	/** Where the page asks, and keeps the session. */
	url: string;
	/** The page a session that ended goes to. */
	end: string;
	/** The session's timeout, in seconds. */
	seconds: number;
	warning: GuardWarning | null;
}

/** Asks the server, as fetch. */
export type Ask = (url: string, init: RequestInit) => Promise<Response>;

/**
 * @param path a URL
 * @returns whether it is a path of the page's own site, /...
 */
export function ownPath(path: string): boolean {
	return path.startsWith('/') && !path.startsWith('//') && !path.startsWith('/\\');
}

/**
 * @param content the meta's content
 * @returns the settings, null when they do not read
 */
export function readSettings(content: string | null | undefined): GuardSettings | null {
	let read: unknown;
	try {
		read = JSON.parse(content ?? '');
	} catch {
		return null;
	}
	if (read === null || typeof read !== 'object') {
		return null;
	}
	const { url, end, seconds, warning } = read as Record<string, unknown>;
	if (typeof url !== 'string' || !ownPath(url) || typeof end !== 'string' || !ownPath(end) ||
		!isSeconds(seconds)) {
		return null;
	}
	return { url, end, seconds, warning: readWarning(warning) };
}

function readWarning(warning: unknown): GuardWarning | null {
	if (warning === null || typeof warning !== 'object') {
		return null;
	}
	const { seconds, title, message, keep } = warning as Record<string, unknown>;
	if (!isSeconds(seconds)) {
		return null;
	}
	const text = (value: unknown): string => (typeof value === 'string' ? value.slice(0, MAX_TEXT) : '');
	return { seconds, title: text(title), message: text(message), keep: text(keep) };
}

function isSeconds(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * @param seconds a time
 * @returns it as minutes and seconds, 1:05
 */
export function countDown(seconds: number): string {
	const left = Math.max(0, Math.floor(seconds));
	return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
}

/** The warning over the page. */
export class GuardDialog {
	readonly #document: Document;
	#dialog: HTMLDialogElement | null = null;
	#count: HTMLElement | null = null;
	#status: HTMLElement | null = null;
	#button: HTMLButtonElement | null = null;
	#ticking: ReturnType<typeof setInterval> | null = null;
	#before: Element | null = null;
	#end = 0;
	#told = -1;

	constructor(document: Document) {
		this.#document = document;
	}

	get shown(): boolean {
		return this.#dialog !== null;
	}

	/**
	 * Shows the warning, counting down from seconds.
	 *
	 * @param keep hears the button
	 */
	show(warning: GuardWarning, seconds: number, keep: () => void): void {
		if (this.#dialog === null) {
			this.#build(warning, keep);
		}
		this.#end = Date.now() + seconds * 1_000;
		this.#told = -1;
		this.#tick();
		this.#ticking ??= setInterval(() => this.#tick(), 1_000);
	}

	/** Keeping the session failed: the button may be pressed again. */
	failed(): void {
		if (this.#button) {
			this.#button.disabled = false;
			this.#button.focus();
		}
	}

	hide(): void {
		if (this.#ticking !== null) {
			clearInterval(this.#ticking);
			this.#ticking = null;
		}
		const dialog = this.#dialog;
		if (!dialog) {
			return;
		}
		this.#dialog = this.#count = this.#status = this.#button = null;
		if (dialog.open && typeof dialog.close === 'function') {
			dialog.close();
		}
		dialog.remove();
		const before = this.#before;
		this.#before = null;
		if (before instanceof HTMLElement && before.isConnected) {
			before.focus();
		}
	}

	#build(warning: GuardWarning, keep: () => void): void {
		const document = this.#document;
		const dialog = document.createElement('dialog');
		dialog.className = DIALOG_CLASS;
		dialog.setAttribute('role', 'alertdialog');
		dialog.setAttribute('aria-modal', 'true');
		const id = `${DIALOG_CLASS}-${Math.random().toString(36).slice(2)}`;
		const title = document.createElement('h2');
		title.id = `${id}-title`;
		title.textContent = warning.title;
		const message = document.createElement('p');
		message.id = `${id}-message`;
		message.textContent = warning.message;
		dialog.setAttribute('aria-labelledby', title.id);
		dialog.setAttribute('aria-describedby', message.id);
		const count = document.createElement('p');
		count.className = `${DIALOG_CLASS}-count`;
		count.setAttribute('role', 'timer');
		count.setAttribute('aria-hidden', 'true');
		const status = document.createElement('p');
		status.setAttribute('role', 'status');
		status.setAttribute('aria-live', 'polite');
		visuallyHidden(status);
		const button = document.createElement('button');
		button.type = 'button';
		button.className = `${DIALOG_CLASS}-keep`;
		button.textContent = warning.keep;
		button.addEventListener('click', () => {
			button.disabled = true;
			keep();
		});
		dialog.append(title, message, count, status, button);
		// it stays until the session is kept or ends: Escape does not close it, Tab stays on its button
		dialog.addEventListener('cancel', (event) => event.preventDefault());
		dialog.addEventListener('keydown', (event) => {
			if (event.key === 'Tab') {
				event.preventDefault();
				button.focus();
			}
		});
		style(dialog, count, button);
		this.#before = document.activeElement;
		document.body.append(dialog);
		if (typeof dialog.showModal === 'function') {
			dialog.showModal();
		} else {
			dialog.setAttribute('open', '');
		}
		this.#dialog = dialog;
		this.#count = count;
		this.#status = status;
		this.#button = button;
		button.focus();
	}

	/** Shows the time left; tells it to a screen reader as it shows, each half minute and at ten seconds. */
	#tick(): void {
		const left = Math.max(0, Math.ceil((this.#end - Date.now()) / 1_000));
		if (this.#count) {
			this.#count.textContent = countDown(left);
		}
		if (this.#status && (this.#told < 0 || (left !== this.#told && (left % 30 === 0 || left === 10)))) {
			this.#status.textContent = countDown(left);
			this.#told = left;
		}
		if (left === 0 && this.#ticking !== null) {
			clearInterval(this.#ticking);
			this.#ticking = null;
		}
	}
}

function style(dialog: HTMLElement, count: HTMLElement, button: HTMLElement): void {
	const set = (element: HTMLElement, values: Record<string, string>): void => {
		for (const [name, value] of Object.entries(values)) {
			element.style.setProperty(name, value);
		}
	};
	set(dialog, {
		'color-scheme': 'light dark', background: 'Canvas', color: 'CanvasText',
		border: '1px solid GrayText', 'border-radius': '8px', padding: '1.5em', 'max-width': '28em',
		font: '16px/1.4 system-ui, sans-serif', 'box-shadow': '0 8px 32px rgba(0, 0, 0, 0.35)'
	});
	set(count, { 'font-size': '2em', 'font-variant-numeric': 'tabular-nums', margin: '0.5em 0' });
	set(button, { font: 'inherit', padding: '0.5em 1.2em', cursor: 'pointer' });
}

function visuallyHidden(element: HTMLElement): void {
	for (const [name, value] of Object.entries({
		position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clip: 'rect(0 0 0 0)',
		'white-space': 'nowrap', margin: '-1px'
	})) {
		element.style.setProperty(name, value);
	}
}

/**
 * Watches the page's session: arm() after each request of the page, ended() when the server
 * pushes the session's end.
 */
export class SessionGuardWatch {
	readonly #settings: GuardSettings;
	readonly #ask: Ask;
	readonly #go: (url: string) => void;
	readonly #dialog: GuardDialog;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#asking: AbortController | null = null;
	#holds = 0;

	constructor(document: Document, settings: GuardSettings, ask: Ask, go: (url: string) => void) {
		this.#settings = settings;
		this.#ask = ask;
		this.#go = go;
		this.#dialog = new GuardDialog(document);
	}

	/** The session was renewed now, by a request of the page: the wait starts again. */
	arm(): void {
		this.#stopAsking();
		this.#wait(this.#settings.seconds);
	}

	stop(): void {
		this.#stopAsking();
		this.#dialog.hide();
	}

	/** The server pushed the end of the session. */
	ended(): void {
		this.stop();
		this.#go(this.#settings.end);
	}

	/** @returns lets the hold go, once */
	hold(): () => void {
		this.#holds++;
		if (this.#dialog.shown) {
			void this.#check(true);
		}
		let held = true;
		return () => {
			if (held) {
				held = false;
				this.#holds--;
			}
		};
	}

	#stopAsking(): void {
		if (this.#timer !== null) {
			clearTimeout(this.#timer);
			this.#timer = null;
		}
		this.#asking?.abort();
		this.#asking = null;
	}

	#after(wait: number, then: () => void): void {
		this.#timer = setTimeout(() => {
			this.#timer = null;
			then();
		}, Math.min(wait, LONGEST));
	}

	#wait(seconds: number): void {
		const warning = this.#settings.warning;
		if (warning === null) {
			this.#dialog.hide();
			this.#after(seconds * 1_000 + END_MARGIN, () => void this.#check(false));
		} else if (seconds > warning.seconds) {
			this.#dialog.hide();
			this.#after((seconds - warning.seconds) * 1_000, () => void this.#check(false));
		} else if (this.#holds > 0) {
			void this.#check(true);
		} else {
			this.#dialog.show(warning, seconds, () => void this.#check(true));
			this.#after(seconds * 1_000 + END_MARGIN, () => void this.#check(false));
		}
	}

	async #check(keep: boolean): Promise<void> {
		this.#stopAsking();
		const asking = new AbortController();
		this.#asking = asking;
		let answer: unknown = null;
		let refused = false;
		try {
			const response = await this.#ask(this.#settings.url, {
				method: keep ? 'POST' : 'GET', credentials: 'same-origin', cache: 'no-store',
				signal: asking.signal
			});
			refused = response.status === 403 || response.status === 404;
			answer = response.ok ? await response.json() : null;
		} catch {
			answer = null;
		}
		if (this.#asking !== asking) {
			return;
		}
		this.#asking = null;
		if (refused) {
			this.#dialog.hide();
			return;
		}
		const told = answer !== null && typeof answer === 'object' ? answer as Record<string, unknown> : {};
		if (typeof told.redirect === 'string') {
			this.#dialog.hide();
			if (ownPath(told.redirect)) {
				this.#go(told.redirect);
			}
			return;
		}
		if (typeof told.left === 'number' && Number.isInteger(told.left) && told.left >= 0) {
			this.#wait(told.left);
			return;
		}
		if (keep) {
			this.#dialog.failed();
		}
		this.#after(RETRY, () => void this.#check(keep && this.#holds > 0));
	}
}
