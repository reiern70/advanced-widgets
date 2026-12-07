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
 * The upload fields whose markup a server writes (contract/uploader.json): it takes each field over, hides its file
 * input and sends each file chosen or dropped in pieces over tus 1.0 (https://tus.io/protocols/resumable-upload) to the
 * field's endpoint, with the headers of the server's adapter, to the page's origin only. Uploads pause, resume, cancel,
 * try again after a broken connection, wait while the browser is offline, and are remembered in localStorage, so that a
 * later page of the same place offers to continue them. It writes no markup and no text as markup: it clones the
 * server's template and sets texts, filling their placeholders in one pass.
 */

import { type Adapter, type Fields, sameOrigin, type Unsubscribe } from './adapter.js';

/** The attribute of an upload field's element, whose value is its endpoint, where its uploads start. */
export const FIELD = 'data-antilia-upload';

/** The version of tus spoken. */
const TUS = '1.0.0';

/** The header of the server's refusals, the key of their text. */
const ERROR_HEADER = 'antilia-upload-error';

/** How many uploads go at once, of all the page's fields that do not say how many of their own (data-at-once). */
export const AT_ONCE = 3;

/** The functions an answer calls, each with the id of a field: start or resume, pause, resume, cancel its uploads. */
export const UPLOAD_CALLS = Object.freeze({
	start: 'antilia.upload.start',
	pause: 'antilia.upload.pause',
	resume: 'antilia.upload.resume',
	cancel: 'antilia.upload.cancel'
});

/** The type of a file the browser does not know the type of. */
const UNKNOWN_TYPE = 'application/octet-stream';

/** How many times an upload is tried again after a broken connection or a server's error before it fails. */
export const MOST_TRIES = 6;

/** The longest wait before trying again, in seconds. */
const LONGEST_WAIT = 30;

/** How many unfinished uploads are remembered for a field's place, the latest. */
export const MOST_REMEMBERED = 20;

/** What the remembered uploads are kept under in localStorage, before the field's place. */
export const STORAGE = 'antilia-upload:';

/** How long an upload is remembered when the server did not say, in milliseconds: its uploads' expiry, an hour. */
const REMEMBERED_FOR = 60 * 60 * 1000;

/** The class of the picker while files are dragged over it. */
const PICKER_OVER = 'antilia-file-picker-over';

/** The units of sizes, by powers of 1024. */
const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/** What an upload is doing. */
type State =
	| 'ready'
	| 'queued'
	| 'starting'
	| 'uploading'
	| 'paused'
	| 'retrying'
	| 'offline'
	| 'interrupted'
	| 'done'
	| 'failed'
	| 'canceled';

/** What a file is, by which an upload remembered finds its file chosen again. */
interface Fingerprint {
	name: string;
	size: number;
	type: string;
	modified: number;
}

/** An upload remembered in localStorage: its URL, its file and when the server forgets it, in milliseconds. */
interface Remembered extends Fingerprint {
	url: string;
	expires: number;
}

/** An upload of a field's list. */
interface Upload {
	field: Field;
	item: HTMLLIElement;
	/** Its file; null for an upload remembered, until the file is chosen again, and for one the server wrote. */
	file: File | null;
	fingerprint: Fingerprint;
	/** Its URL at the server, once it started. */
	url: string | null;
	/** The bytes the server has. */
	offset: number;
	/** The bytes of the piece going now. */
	going: number;
	state: State;
	/** The request going now. */
	request: XMLHttpRequest | null;
	/** Its run: a pause, a cancel or a new start makes another, which the old run's steps see, and stop. */
	run: number;
	/** The tries after a broken connection or a server's error, since the last piece that went. */
	tries: number;
	/** Whether it started anew once, after the server lost it. */
	restarted: boolean;
	/** Whether it was ever sent: one the field refused before, too large for example, is not tried again. */
	tried: boolean;
	/** The timer of its next try, or of the countdown to it. */
	timer: number;
	/** When the server forgets it, in milliseconds. */
	expires: number;
	/** Its rate, in bytes a second, and the sample it was last measured at. */
	rate: number;
	sample: { at: number; bytes: number } | null;
}

/** A question the field asks: why, and its two answers, each a label and what it does. */
interface Asked {
	reason: string;
	yes: [string, () => void];
	no: [string, () => void];
}

/** The elements of the uploader the server wrote in a field, which an update may write anew. */
interface Parts {
	/** The uploader itself, which holds all the others. */
	widget: HTMLElement;
	native: HTMLInputElement;
	choose: HTMLButtonElement | null;
	picker: HTMLElement;
	/** The zone files are dropped on; none for a picker that is a button. */
	zone: HTMLElement | null;
	error: HTMLElement;
	question: HTMLElement;
	toolbar: HTMLElement;
	pauseAll: HTMLButtonElement;
	resumeAll: HTMLButtonElement;
	clear: HTMLButtonElement;
	list: HTMLElement;
	announcer: HTMLElement;
	template: HTMLTemplateElement;
}

/** An upload field taken over. */
interface Field extends Parts {
	page: Page;
	element: HTMLElement;
	endpoint: string;
	texts: Map<string, string>;
	errors: Map<string, string>;
	maxFiles: number;
	maxSize: number;
	/** How many of its uploads go at once; null for the page's AT_ONCE, shared with the fields that say none. */
	atOnce: number | null;
	/** Whether a file chosen starts at once, or waits ready until it is started. */
	autoStart: boolean;
	/** Whether leaving the page while its uploads go asks first. */
	keepOnPage: boolean;
	/** Whether it asks before resuming the uploads that waited for the network, once it is back. */
	askToResume: boolean;
	/** Whether its uploads not finished are remembered in localStorage. */
	remember: boolean;
	/** Whether it offers the uploads remembered for its place, as the page loads. */
	recall: boolean;
	chunkSize: number;
	/** The key of its remembered uploads in localStorage. */
	storage: string;
	locale: string;
	disabled: boolean;
	uploads: Upload[];
	/** What the question asks now, recalled or reconnected, or nothing. */
	asking: Asked | null;
	/** How deep the files dragged over the zone are, in its elements. */
	dragged: number;
}

/** What a started document keeps. */
interface Page {
	adapter: Adapter;
	document: Document;
	view: Window & typeof globalThis;
	/** The fields taken over, by their elements. */
	fields: Map<HTMLElement, Field>;
	/** Stops the listeners of the document, of its window and of its fields' parts. */
	listening: AbortController;
}

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** The window of the document. */
function windowOf(page: Document): Window & typeof globalThis {
	return (page.defaultView ?? window) as Window & typeof globalThis;
}

/** The text with its placeholders {0}, {1} replaced by the arguments, in one pass: an argument is never read again. */
function fill(text: string, args: readonly string[]): string {
	return text
		.split(/\{(\d+)\}/)
		.map((part, index) => (index % 2 === 1 ? (args[Number(part)] ?? `{${part}}`) : part))
		.join('');
}

/** The field's text of the name, filled with the arguments. */
function text(field: Field, name: string, ...args: string[]): string {
	return fill(field.texts.get(name) ?? '', args);
}

/** The field's text of the refusal of the key, if it has one. */
function refusal(field: Field, key: string | null): string | null {
	return key === null ? null : (field.errors.get(key) ?? null);
}

/** The bytes as people read them in the field's language: 512 byte, 1.5 kB, 20 MB. */
function size(field: Field, bytes: number): string {
	let value = bytes;
	let unit = 0;
	while (value >= 1024 && unit < UNITS.length - 1) {
		value /= 1024;
		unit += 1;
	}
	const digits = unit === 0 || value >= 10 ? 0 : 1;
	return format(
		field.locale,
		{ style: 'unit', unit: UNITS[unit], unitDisplay: 'short', maximumFractionDigits: digits },
		value
	);
}

/** The seconds as people read them in the field's language: 21 sec, 3 min, 2 hr. */
function duration(field: Field, seconds: number): string {
	const whole = Math.max(1, Math.round(seconds));
	const [unit, value] =
		whole < 60
			? ['second', whole]
			: whole < 3600
				? ['minute', Math.round(whole / 60)]
				: ['hour', Math.round(whole / 360) / 10];
	return format(field.locale, { style: 'unit', unit, unitDisplay: 'short', maximumFractionDigits: 1 }, value);
}

/** The value formatted with the options in the locale, or in the browser's own where it does not know the locale. */
function format(locale: string, options: Intl.NumberFormatOptions, value: number): string {
	try {
		return new Intl.NumberFormat(locale, options).format(value);
	} catch {
		return new Intl.NumberFormat(undefined, options).format(value);
	}
}

/** The whole number an attribute or a header holds, or the fallback. */
function whole(value: string | null, fallback: number): number {
	return value !== null && /^\d{1,16}$/.test(value) ? Number(value) : fallback;
}

/** The element's classes, apart by spaces, added or taken away. */
function classes(element: Element, names: string, on: boolean): void {
	for (const name of names.split(/\s+/).filter((each) => each !== '')) {
		element.classList.toggle(name, on);
	}
}

/**
 * The URL of an upload of the field, read against its endpoint: only of the page's origin, below the endpoint, with an
 * id and nothing more; else null.
 */
function uploadUrl(field: Field, raw: string | null): string | null {
	if (raw === null) {
		return null;
	}
	const { document } = field.page;
	let url: URL;
	let endpoint: URL;
	let origin: string;
	try {
		origin = new URL(document.URL).origin;
		endpoint = new URL(field.endpoint, document.baseURI);
		url = new URL(raw, endpoint);
	} catch {
		return null;
	}
	const below = `${endpoint.pathname.replace(/\/$/, '')}/`;
	const id = url.pathname.slice(below.length);
	if (
		url.origin !== origin ||
		endpoint.origin !== origin ||
		url.search !== '' ||
		url.hash !== '' ||
		url.username !== '' ||
		url.password !== '' ||
		!url.pathname.startsWith(below) ||
		!/^[A-Za-z0-9_-]{1,128}$/.test(id)
	) {
		return null;
	}
	return url.href;
}

/** What a request of tus got: its status, 0 for none, and its headers. */
interface Answer {
	status: number;
	header(name: string): string | null;
}

/**
 * Sends a request of tus, with the adapter's headers when the URL is of the page's origin; the progress hears the bytes
 * of the body sent so far.
 */
function send(
	page: Page,
	method: string,
	url: string,
	headers: Record<string, string>,
	body: Blob | null,
	progress?: (sent: number) => void
): { request: XMLHttpRequest; answer: Promise<Answer> } {
	const request = new page.view.XMLHttpRequest();
	const answer = new Promise<Answer>((resolve) => {
		request.addEventListener('loadend', () =>
			resolve({ status: request.status, header: (name) => request.getResponseHeader(name) })
		);
	});
	request.open(method, url);
	request.setRequestHeader('Tus-Resumable', TUS);
	if (sameOrigin(url, page.document) !== null) {
		for (const [name, value] of Object.entries(page.adapter.headers())) {
			request.setRequestHeader(name, value);
		}
	}
	for (const [name, value] of Object.entries(headers)) {
		request.setRequestHeader(name, value);
	}
	if (progress) {
		request.upload.addEventListener('progress', (event) => progress(event.loaded));
	}
	request.send(body);
	return { request, answer };
}

/** The grant of the field, which the server checks each request of its uploads by; empty for none. */
function grantOf(field: Field): string {
	return field.element.querySelector<HTMLInputElement>(':scope > input[type="hidden"][name$=".grant"]')?.value ?? '';
}

/** The URL of a request of an upload of the field, with the field's grant when it has one. */
function granted(field: Field, url: string): string {
	const grant = grantOf(field);
	return grant === '' ? url : (field.page.adapter.resourceUrl(url, { grant }) ?? url);
}

/** The text in base64, of its UTF-8, as Upload-Metadata holds it. */
function base64(text: string): string {
	let binary = '';
	for (const byte of new TextEncoder().encode(text)) {
		binary += String.fromCharCode(byte);
	}
	return btoa(binary);
}

/** The fingerprint of the file. */
function fingerprintOf(file: File): Fingerprint {
	return { name: file.name, size: file.size, type: file.type, modified: file.lastModified };
}

/** Whether a and b are the same file: a type the browser did not know is the server's application/octet-stream. */
function same(a: Fingerprint, b: Fingerprint): boolean {
	return (
		a.name === b.name &&
		a.size === b.size &&
		(a.type || UNKNOWN_TYPE) === (b.type || UNKNOWN_TYPE) &&
		a.modified === b.modified
	);
}

// Remembered uploads.

/** The uploads remembered for the field, those the server forgot and those malformed left out. */
function remembered(field: Field): Remembered[] {
	let stored: unknown;
	try {
		stored = JSON.parse(field.page.view.localStorage.getItem(field.storage) ?? '[]');
	} catch {
		stored = [];
	}
	const now = Date.now();
	const kept: Remembered[] = [];
	for (const entry of Array.isArray(stored) ? stored : []) {
		if (typeof entry !== 'object' || entry === null) {
			continue;
		}
		const { url, name, size, type, modified, expires } = entry as Record<string, unknown>;
		const valid =
			typeof url === 'string' &&
			typeof name === 'string' &&
			name.length <= 1024 &&
			typeof size === 'number' &&
			Number.isSafeInteger(size) &&
			size >= 0 &&
			typeof type === 'string' &&
			type.length <= 255 &&
			typeof modified === 'number' &&
			typeof expires === 'number' &&
			expires > now &&
			uploadUrl(field, url) === url;
		if (valid) {
			kept.push({ url, name, size, type, modified, expires });
		}
	}
	return kept.slice(-MOST_REMEMBERED);
}

/** Keeps the entries as the uploads remembered for the field, the latest, or forgets them all when there is none. */
function keep(field: Field, entries: Remembered[]): void {
	try {
		const storage = field.page.view.localStorage;
		if (entries.length === 0) {
			storage.removeItem(field.storage);
		} else {
			storage.setItem(field.storage, JSON.stringify(entries.slice(-MOST_REMEMBERED)));
		}
	} catch {
		// a browser that keeps nothing, or no more: the upload is not remembered
	}
}

/** Remembers the upload, which the server has, until it ends. */
function remember(upload: Upload): void {
	const { field, url } = upload;
	if (url === null || !field.remember) {
		return;
	}
	const entries = remembered(field).filter((entry) => entry.url !== url);
	entries.push({ url, ...upload.fingerprint, expires: upload.expires });
	keep(field, entries);
}

/** Forgets the upload. */
function forget(upload: Upload): void {
	const { field, url } = upload;
	if (url !== null) {
		keep(
			field,
			remembered(field).filter((entry) => entry.url !== url)
		);
	}
}

/** When the server forgets an upload, as its answer says in Upload-Expires. */
function expiry(answer: Answer): number {
	const told = Date.parse(answer.header('upload-expires') ?? '');
	return Number.isNaN(told) ? Date.now() + REMEMBERED_FOR : told;
}

// The list.

/** A copy of the part of the field's template that the selector finds. */
function part<T extends Element>(field: Field, selector: string): T {
	const found = field.template.content.querySelector(selector);
	if (!found) {
		throw new Error(`@antilia/rendered: the upload field has no ${selector} in its template`);
	}
	return found.cloneNode(true) as T;
}

/** The element of the upload's item that the selector finds. */
function of<T extends Element>(upload: Upload, selector: string): T | null {
	return upload.item.querySelector<T>(selector);
}

/** Puts a new upload of the fingerprint into the field's list. */
function added(field: Field, fingerprint: Fingerprint, file: File | null, state: State): Upload {
	const item = part<HTMLLIElement>(field, 'li');
	const upload: Upload = {
		field,
		item,
		file,
		fingerprint,
		url: null,
		offset: 0,
		going: 0,
		state,
		request: null,
		run: 0,
		tries: 0,
		restarted: false,
		tried: false,
		timer: 0,
		expires: 0,
		rate: 0,
		sample: null
	};
	const name = of(upload, '.antilia-resumable-upload-name');
	if (name) {
		name.textContent = fingerprint.name;
	}
	of(upload, 'progress')?.setAttribute('aria-label', fingerprint.name);
	listen(upload);
	field.uploads.push(upload);
	field.list.append(item);
	return upload;
}

/** Makes the upload's buttons do their work. */
function listen(upload: Upload): void {
	const signal = upload.field.page.listening.signal;
	of(upload, '.antilia-resumable-upload-play')?.addEventListener('click', () => play(upload), { signal });
	of(upload, '.antilia-resumable-upload-pause')?.addEventListener('click', () => pause(upload), { signal });
	of(upload, '.antilia-resumable-upload-stop')?.addEventListener('click', () => cancel(upload), { signal });
}

/**
 * Shows the upload as its state is: its classes, its buttons, its progress and its status, and tells it, unless quiet,
 * to screen readers.
 */
function show(upload: Upload, quiet = false): void {
	const { field, item, state, fingerprint } = upload;
	const done = state === 'done';
	const failed = state === 'failed' || state === 'canceled';
	const stopped = state === 'paused' || state === 'offline' || state === 'interrupted';
	const ready = state === 'ready';
	item.dataset.state = state;
	classes(item, field.element.getAttribute('data-item-done') ?? '', done);
	classes(item, field.element.getAttribute('data-item-failed') ?? '', failed);
	classes(item, field.element.getAttribute('data-item-paused') ?? '', stopped);
	const name = fingerprint.name;
	const sizeText = of(upload, '.antilia-resumable-upload-size');
	if (sizeText) {
		sizeText.textContent = size(field, fingerprint.size);
	}

	const live = state === 'queued' || state === 'starting' || state === 'uploading' || state === 'retrying';
	const canPlay =
		(stopped && (upload.file !== null || state === 'interrupted')) ||
		(((state === 'failed' && upload.tried) || ready) && upload.file !== null);
	const playButton = of<HTMLButtonElement>(upload, '.antilia-resumable-upload-play');
	if (playButton) {
		const label =
			upload.file === null && state === 'interrupted'
				? text(field, 'continue-file', name)
				: text(field, ready ? 'start' : 'resume', name);
		playButton.hidden = !canPlay;
		playButton.setAttribute('aria-label', label);
		playButton.title = label;
		playButton.disabled = field.disabled;
	}
	const pauseButton = of<HTMLButtonElement>(upload, '.antilia-resumable-upload-pause');
	if (pauseButton) {
		pauseButton.hidden = !live;
		pauseButton.setAttribute('aria-label', text(field, 'pause', name));
		pauseButton.title = text(field, 'pause', name);
		pauseButton.disabled = field.disabled;
	}
	const stopButton = of<HTMLButtonElement>(upload, '.antilia-resumable-upload-stop');
	if (stopButton) {
		const label = done || failed ? text(field, 'remove', name) : text(field, 'cancel', name);
		stopButton.setAttribute('aria-label', label);
		stopButton.title = label;
		stopButton.disabled = field.disabled;
	}

	const sent = Math.min(fingerprint.size, upload.offset + upload.going);
	const percent = done ? 100 : fingerprint.size === 0 ? 0 : Math.floor((sent / fingerprint.size) * 100);
	const shown = format(field.locale, { style: 'percent', maximumFractionDigits: 0 }, percent / 100);
	// an upload the server has not taken yet moves without a measure
	const measureless = state === 'starting' && sent === 0;
	const progress = of<HTMLProgressElement>(upload, 'progress');
	if (progress) {
		if (measureless) {
			progress.removeAttribute('value');
			progress.textContent = '';
		} else {
			progress.value = percent;
			progress.textContent = shown;
		}
	}
	const label = of<HTMLElement>(upload, '.antilia-progress-bar-label');
	if (label) {
		label.textContent = shown;
		label.hidden = measureless;
	}

	const status = of(upload, '.antilia-upload-status');
	const said = statusOf(upload, sent);
	if (status) {
		status.textContent = said;
		classes(status, field.element.getAttribute('data-status-done') ?? '', done);
		classes(status, field.element.getAttribute('data-status-failed') ?? '', failed);
	}
	if (!quiet) {
		announce(field, `${name}: ${said}`);
	}
	update(field);
}

/** The status of the upload in words, with the bytes sent of it at the server or going. */
function statusOf(upload: Upload, sent: number): string {
	const { field, fingerprint } = upload;
	const amounts = [size(field, sent), size(field, fingerprint.size)];
	switch (upload.state) {
		case 'ready':
			return text(field, 'ready');
		case 'queued':
			return text(field, 'queued');
		case 'starting':
			return text(field, 'starting');
		case 'uploading': {
			const parts = [text(field, 'sent', ...amounts)];
			if (upload.rate > 0) {
				parts.push(text(field, 'rate', size(field, upload.rate)));
				parts.push(text(field, 'remaining', duration(field, (fingerprint.size - sent) / upload.rate)));
			}
			return parts.join(' · ');
		}
		case 'paused':
			return text(field, 'paused', ...amounts);
		case 'retrying':
			return text(field, 'retrying', duration(field, waitOf(upload)));
		case 'offline':
			return text(field, 'disconnected', ...amounts);
		case 'interrupted':
			return text(field, 'interrupted', ...amounts);
		case 'done':
			return text(field, 'done', size(field, fingerprint.size));
		case 'canceled':
			return text(field, 'canceled');
		case 'failed':
			return upload.item.dataset.failure ?? text(field, 'failed');
	}
}

/** The seconds before the upload's next try, as its countdown says. */
function waitOf(upload: Upload): number {
	return Number(upload.item.dataset.wait ?? '1');
}

/** Says the words to screen readers through the field's announcer. */
function announce(field: Field, words: string): void {
	field.announcer.textContent = words;
}

/** Shows the field's list, toolbar and busy state as its uploads are. */
function update(field: Field): void {
	const states = field.uploads.map((upload) => upload.state);
	const any = (...wanted: State[]) => states.some((state) => wanted.includes(state));
	field.list.hidden = field.uploads.length === 0;
	if (any('starting', 'uploading', 'retrying')) {
		field.list.setAttribute('aria-busy', 'true');
	} else {
		field.list.removeAttribute('aria-busy');
	}
	field.pauseAll.hidden = !any('queued', 'starting', 'uploading', 'retrying');
	field.resumeAll.hidden = !field.uploads.some(resumable);
	field.clear.hidden = !any('done', 'failed', 'canceled');
	// with the list, its buttons or none, as its place keeps the list where it is
	field.toolbar.hidden = field.uploads.length === 0;
}

/**
 * Whether the upload starts, goes on, or starts again, at "Resume all": ready, paused, waiting for the network, or failed,
 * with its file.
 */
function resumable(upload: Upload): boolean {
	return (
		(['ready', 'paused', 'offline'].includes(upload.state) || (upload.state === 'failed' && upload.tried)) &&
		upload.file !== null
	);
}

// Sending.

/** The uploads going now that count against the field's limit: its own, or those of the fields that say none. */
function going(field: Field): number {
	let count = 0;
	for (const each of field.page.fields.values()) {
		if (each === field || (field.atOnce === null && each.atOnce === null)) {
			count += each.uploads.filter((upload) => upload.state === 'starting' || upload.state === 'uploading').length;
		}
	}
	return count;
}

/** Starts the uploads waiting their turn, while fewer go than their field's limit, or AT_ONCE for those that say none. */
function next(page: Page): void {
	for (const field of page.fields.values()) {
		for (const upload of field.uploads) {
			if (upload.state === 'queued' && going(field) < (field.atOnce ?? AT_ONCE)) {
				void run(upload);
			}
		}
	}
}

/** Tells the field's server of the event, when the field itself sends it there. */
function tell(field: Field, event: string, fields: Fields): void {
	const adapter = field.page.adapter;
	if (adapter.takes(field.element, event)) {
		adapter.fire(field.element, event, fields);
	}
}

/** Stops what the upload is doing: its request and its timer; a new run starts from here. */
function halt(upload: Upload): number {
	upload.run += 1;
	upload.field.page.view.clearTimeout(upload.timer);
	upload.timer = 0;
	const request = upload.request;
	upload.request = null;
	request?.abort();
	upload.going = 0;
	upload.sample = null;
	upload.rate = 0;
	return upload.run;
}

/**
 * Ends the upload as failed, with why, and tells the server: the key is a refusal's of the server (antilia-upload-*), or
 * the name of the module's own text (too-large, lost, server-error, failed).
 */
function fail(upload: Upload, key: string, why: string): void {
	halt(upload);
	forget(upload);
	upload.url = null;
	upload.state = 'failed';
	upload.item.dataset.failure = why;
	show(upload);
	tell(upload.field, 'failed', { name: upload.fingerprint.name, error: key });
	next(upload.field.page);
}

/** Sends the upload: starts it at the server, or asks how far it got, then sends its pieces until the server has it. */
async function run(upload: Upload): Promise<void> {
	const file = upload.file;
	if (file === null) {
		return;
	}
	const run = halt(upload);
	const field = upload.field;
	const page = field.page;
	upload.tried = true;
	upload.state = upload.url === null ? 'starting' : 'uploading';
	show(upload);
	const current = () => upload.run === run;

	if (upload.url === null) {
		const url = page.adapter.resourceUrl(field.endpoint, { grant: grantOf(field) } satisfies Fields);
		if (url === null) {
			fail(upload, 'failed', text(field, 'failed'));
			return;
		}
		const place = field.element.getAttribute('data-place');
		const metadata = [
			`filename ${base64(file.name)}`,
			`filetype ${base64(file.type || UNKNOWN_TYPE)}`,
			`lastmodified ${base64(String(file.lastModified))}`,
			...(place ? [`place ${base64(place)}`] : [])
		].join(',');
		const sent = send(page, 'POST', url, { 'Upload-Length': String(file.size), 'Upload-Metadata': metadata }, null);
		upload.request = sent.request;
		const answer = await sent.answer;
		if (!current()) {
			return;
		}
		upload.request = null;
		if (answer.status !== 201) {
			trouble(upload, answer);
			return;
		}
		const location = uploadUrl(field, answer.header('location'));
		if (location === null) {
			fail(upload, 'failed', text(field, 'failed'));
			return;
		}
		upload.url = location;
		upload.offset = 0;
		upload.expires = expiry(answer);
		remember(upload);
	} else {
		const sent = send(page, 'HEAD', granted(field, upload.url), {}, null);
		upload.request = sent.request;
		const answer = await sent.answer;
		if (!current()) {
			return;
		}
		upload.request = null;
		if (answer.status !== 200) {
			trouble(upload, answer);
			return;
		}
		const offset = whole(answer.header('upload-offset'), -1);
		if (offset < 0 || offset > file.size || whole(answer.header('upload-length'), -1) !== file.size) {
			lost(upload);
			return;
		}
		upload.offset = offset;
		upload.expires = expiry(answer);
		remember(upload);
	}
	upload.state = 'uploading';
	show(upload, true);

	while (upload.offset < file.size) {
		const url = upload.url;
		if (url === null) {
			return;
		}
		const piece = file.slice(upload.offset, Math.min(file.size, upload.offset + field.chunkSize));
		const sent = send(
			page,
			'PATCH',
			granted(field, url),
			{ 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': String(upload.offset) },
			piece,
			(bytes) => {
				if (current()) {
					progress(upload, bytes);
				}
			}
		);
		upload.request = sent.request;
		const answer = await sent.answer;
		if (!current()) {
			return;
		}
		upload.request = null;
		upload.going = 0;
		if (answer.status !== 204) {
			trouble(upload, answer);
			return;
		}
		const offset = whole(answer.header('upload-offset'), -1);
		if (offset <= upload.offset || offset > file.size) {
			lost(upload);
			return;
		}
		upload.offset = offset;
		upload.tries = 0;
		upload.expires = expiry(answer);
		remember(upload);
		show(upload, true);
	}
	finish(upload);
}

/** Hears that the bytes of the upload's piece went, and measures its rate. */
function progress(upload: Upload, bytes: number): void {
	upload.going = bytes;
	const now = upload.field.page.view.performance.now();
	const sent = upload.offset + bytes;
	const sample = upload.sample;
	if (sample === null) {
		upload.sample = { at: now, bytes: sent };
	} else if (now - sample.at >= 500) {
		const rate = ((sent - sample.bytes) * 1000) / (now - sample.at);
		upload.rate = upload.rate === 0 ? rate : upload.rate * 0.7 + rate * 0.3;
		upload.sample = { at: now, bytes: sent };
	}
	show(upload, true);
}

/** Ends the upload, which the server has whole: its hidden input goes into the form, and the server hears of it. */
function finish(upload: Upload): void {
	const { field, url, fingerprint } = upload;
	halt(upload);
	forget(upload);
	const id = url === null ? '' : (new URL(url).pathname.split('/').pop() ?? '');
	const input = field.page.document.createElement('input');
	input.type = 'hidden';
	input.name = field.native.name;
	input.value = id;
	upload.item.append(input);
	upload.item.dataset.uploadId = id;
	upload.file = null;
	upload.state = 'done';
	show(upload);
	tell(field, 'uploaded', { id, name: fingerprint.name, type: fingerprint.type || UNKNOWN_TYPE, size: fingerprint.size });
	next(field.page);
}

/**
 * Takes what went wrong with the upload's request: a refusal fails it with its text, a lost upload starts anew once,
 * and a broken connection or a server's error is tried again, a few times and ever later.
 */
function trouble(upload: Upload, answer: Answer): void {
	const { field } = upload;
	const page = field.page;
	const status = answer.status;
	const key = answer.header(ERROR_HEADER);
	const told = refusal(field, key);
	if (key !== null && told !== null && key !== 'antilia-upload-lost') {
		fail(upload, key, told);
		return;
	}
	if (status === 404 || status === 410 || key === 'antilia-upload-lost') {
		lost(upload);
		return;
	}
	if (status === 409) {
		// the server is at another offset: ask it where, and go on from there
		upload.tries += 1;
		if (upload.tries > MOST_TRIES) {
			fail(upload, 'failed', text(field, 'failed'));
		} else {
			upload.state = 'queued';
			next(page);
		}
		return;
	}
	if (status !== 0 && status !== 423 && status < 500) {
		fail(upload, 'server-error', text(field, 'server-error', String(status)));
		return;
	}
	if (!page.view.navigator.onLine) {
		halt(upload);
		upload.state = 'offline';
		show(upload);
		announce(field, text(field, 'offline'));
		next(page);
		return;
	}
	upload.tries += 1;
	if (upload.tries > MOST_TRIES) {
		if (status === 0) {
			fail(upload, 'lost', text(field, 'lost'));
		} else {
			fail(upload, 'server-error', text(field, 'server-error', String(status)));
		}
		return;
	}
	retry(upload, Math.min(LONGEST_WAIT, 2 ** (upload.tries - 1)));
}

/** Waits the seconds before trying the upload again, counting them down. */
function retry(upload: Upload, seconds: number): void {
	const page = upload.field.page;
	const run = halt(upload);
	upload.state = 'retrying';
	upload.item.dataset.wait = String(seconds);
	show(upload);
	next(page);
	let left = seconds;
	const tick = () => {
		if (upload.run !== run) {
			return;
		}
		left -= 1;
		if (left <= 0) {
			upload.timer = 0;
			upload.state = 'queued';
			show(upload, true);
			next(page);
		} else {
			upload.item.dataset.wait = String(left);
			show(upload, true);
			upload.timer = page.view.setTimeout(tick, 1000);
		}
	};
	upload.timer = page.view.setTimeout(tick, 1000);
}

/** Takes the upload, which the server no longer has: starts it anew once, then fails it. */
function lost(upload: Upload): void {
	const { field } = upload;
	if (upload.restarted || upload.file === null) {
		fail(upload, 'antilia-upload-lost', refusal(field, 'antilia-upload-lost') ?? text(field, 'lost'));
		return;
	}
	halt(upload);
	forget(upload);
	upload.restarted = true;
	upload.url = null;
	upload.offset = 0;
	upload.state = 'queued';
	show(upload, true);
	next(field.page);
}

// What the user does.

/** Resumes the upload, or, for one remembered without its file, opens the file dialog to choose it again. */
function play(upload: Upload): void {
	if (upload.field.disabled) {
		return;
	}
	if (upload.file === null) {
		if (upload.state === 'interrupted') {
			upload.field.native.click();
		}
		return;
	}
	if (upload.state === 'failed') {
		forget(upload);
		upload.url = null;
		upload.offset = 0;
		upload.restarted = false;
		delete upload.item.dataset.failure;
	}
	upload.tries = 0;
	upload.state = 'queued';
	show(upload, true);
	next(upload.field.page);
}

/** Pauses the upload. */
function pause(upload: Upload): void {
	if (upload.field.disabled || !['queued', 'starting', 'uploading', 'retrying'].includes(upload.state)) {
		return;
	}
	const page = upload.field.page;
	const run = halt(upload);
	upload.state = 'paused';
	show(upload);
	next(page);
	// the piece broken off may have reached the server in part: ask it how far the upload got, to show that
	const url = upload.url;
	if (url === null) {
		return;
	}
	void send(page, 'HEAD', granted(upload.field, url), {}, null).answer.then((answer) => {
		const offset = whole(answer.header('upload-offset'), -1);
		const still = upload.run === run && upload.state === 'paused';
		if (still && answer.status === 200 && offset >= 0 && offset <= upload.fingerprint.size) {
			upload.offset = offset;
			upload.expires = expiry(answer);
			show(upload, true);
		}
	});
}

/**
 * Cancels the upload, which the server forgets, or takes one that ended out of the list; a finished one's hidden input
 * goes with it, and the server forgets it too.
 */
function cancel(upload: Upload): void {
	const { field } = upload;
	if (field.disabled) {
		return;
	}
	const state = upload.state;
	halt(upload);
	forget(upload);
	if (upload.url !== null && state !== 'failed' && state !== 'canceled') {
		void send(field.page, 'DELETE', granted(field, upload.url), {}, null).answer;
	}
	if (state === 'done' || state === 'failed' || state === 'canceled') {
		take(upload);
	} else {
		upload.url = null;
		upload.file = null;
		upload.state = 'canceled';
		show(upload);
		tell(field, 'canceled', { name: upload.fingerprint.name });
	}
	next(field.page);
}

/** Takes the upload out of its field's list. */
function take(upload: Upload): void {
	const { field } = upload;
	upload.item.remove();
	field.uploads = field.uploads.filter((each) => each !== upload);
	update(field);
}

/**
 * Takes the files the user chose or dropped into the field: those of an upload remembered continue it; a file the field
 * does not take, too large, or past the files it holds, is refused before any byte goes.
 */
function takeFiles(field: Field, files: File[]): void {
	if (field.disabled || files.length === 0) {
		return;
	}
	const rejected: string[] = [];
	for (const file of files) {
		const fingerprint = fingerprintOf(file);
		const waiting = field.uploads.find(
			(upload) => upload.state === 'interrupted' && upload.file === null && same(upload.fingerprint, fingerprint)
		);
		const state = field.autoStart ? 'queued' : 'ready';
		if (waiting) {
			waiting.file = file;
			waiting.state = state;
			show(waiting, true);
			continue;
		}
		if (!accepts(field, file)) {
			rejected.push(file.name);
			continue;
		}
		const held = field.uploads.filter((upload) => upload.state !== 'failed' && upload.state !== 'canceled').length;
		const upload = added(field, fingerprint, file, state);
		if (file.size > field.maxSize) {
			fail(upload, 'too-large', text(field, 'too-large', size(field, field.maxSize)));
		} else if (held >= field.maxFiles) {
			fail(upload, 'antilia-upload-too-many', refusal(field, 'antilia-upload-too-many') ?? text(field, 'failed'));
		} else {
			show(upload, true);
		}
	}
	field.error.hidden = rejected.length === 0;
	field.error.textContent = rejected.map((name) => text(field, 'rejected', name)).join(' ');
	if (field.zone) {
		classes(field.zone, field.element.getAttribute('data-zone-invalid') ?? '', rejected.length > 0);
	}
	const waiting = field.uploads.some((upload) => upload.state === 'interrupted' && upload.file === null);
	if (field.asking?.reason === 'recalled' && !waiting) {
		answered(field);
	}
	next(field.page);
}

/** Whether the field takes the file, as its file input's accept says. */
function accepts(field: Field, file: File): boolean {
	const accept = field.native.accept.trim();
	if (accept === '') {
		return true;
	}
	const name = file.name.toLowerCase();
	const type = file.type.toLowerCase();
	return accept
		.split(',')
		.map((each) => each.trim().toLowerCase())
		.some((each) =>
			each.startsWith('.')
				? name.endsWith(each)
				: each.endsWith('/*')
					? type.startsWith(each.slice(0, -1))
					: type === each
		);
}

/** Asks the field's question of the reason, with its answers, each a text and what it does. */
function ask(field: Field, reason: string, yes: [string, () => void], no: [string, () => void]): void {
	const words = part<HTMLElement>(field, '.antilia-resumable-upload-question-text');
	words.textContent = text(field, reason);
	const actions = part<HTMLElement>(field, '.antilia-resumable-upload-question-actions');
	for (const [selector, [label, action]] of [
		['.antilia-resumable-upload-question-resume', yes],
		['.antilia-resumable-upload-question-cancel', no]
	] as const) {
		const button = actions.querySelector<HTMLButtonElement>(selector);
		if (button) {
			const span = button.querySelector(':scope > span:last-of-type') ?? button;
			span.textContent = label;
			button.disabled = field.disabled;
			button.addEventListener('click', action, { signal: field.page.listening.signal });
		}
	}
	field.question.replaceChildren(words, actions);
	field.question.dataset.reason = reason;
	field.question.hidden = false;
	field.asking = { reason, yes, no };
	announce(field, words.textContent);
}

/** Puts the field's question away. */
function answered(field: Field): void {
	field.question.hidden = true;
	field.question.replaceChildren();
	delete field.question.dataset.reason;
	field.asking = null;
}

/**
 * Asks the server which of the uploads remembered for the field it still has for this session, and offers to continue
 * those, with those the server wrote; the others are forgotten, never shown. A field that does not recall, or does not
 * remember, offers those the server wrote only.
 */
async function recall(field: Field): Promise<void> {
	if (field.remember && field.recall) {
		await remind(field);
	}
	offer(field);
}

/** Adds the uploads remembered for the field that the server still has, waiting for their files. */
async function remind(field: Field): Promise<void> {
	const entries = remembered(field);
	keep(field, entries);
	if (entries.length === 0) {
		return;
	}
	const answers = await Promise.all(
		entries.map(async (entry) => ({
			entry,
			answer: await send(field.page, 'HEAD', granted(field, entry.url), {}, null).answer
		}))
	);
	const still: Remembered[] = [];
	for (const { entry, answer } of answers) {
		const offset = whole(answer.header('upload-offset'), -1);
		if (answer.status !== 200 || offset < 0 || whole(answer.header('upload-length'), -1) !== entry.size) {
			continue;
		}
		if (field.uploads.some((upload) => upload.url === entry.url)) {
			continue;
		}
		still.push({ ...entry, expires: expiry(answer) });
		const { url, expires, ...fingerprint } = entry;
		const upload = added(field, fingerprint, null, 'interrupted');
		upload.url = url;
		upload.offset = offset;
		upload.expires = expires;
		show(upload, true);
	}
	keep(field, still);
}

/** Offers to continue the field's uploads waiting for their files, unless it asks something already. */
function offer(field: Field): void {
	if (field.asking === null && field.uploads.some((upload) => upload.state === 'interrupted' && upload.file === null)) {
		ask(
			field,
			'recalled',
			[text(field, 'continue-uploads'), () => field.native.click()],
			[
				text(field, 'discard-uploads'),
				() => {
					for (const upload of field.uploads.filter((each) => each.state === 'interrupted')) {
						cancel(upload);
						take(upload);
					}
					answered(field);
				}
			]
		);
	}
}

/** Once the browser is back online, asks each field with uploads that waited for it whether to resume them. */
function online(page: Page): void {
	for (const field of page.fields.values()) {
		const waiting = field.uploads.filter((upload) => upload.state === 'offline');
		if (waiting.length === 0 || field.asking?.reason === 'recalled') {
			continue;
		}
		if (!field.askToResume) {
			waiting.forEach(play);
			continue;
		}
		ask(
			field,
			'reconnected',
			[
				text(field, 'resume-uploads'),
				() => {
					answered(field);
					for (const upload of field.uploads.filter((each) => each.state === 'offline')) {
						play(upload);
					}
				}
			],
			[
				text(field, 'cancel-uploads'),
				() => {
					answered(field);
					for (const upload of field.uploads.filter((each) => each.state === 'offline')) {
						cancel(upload);
					}
				}
			]
		);
	}
}

/** Once the browser is offline, holds the uploads going, which wait for the network. */
function offline(page: Page): void {
	for (const field of page.fields.values()) {
		const held = field.uploads.filter((upload) => ['starting', 'uploading', 'retrying'].includes(upload.state));
		for (const upload of held) {
			halt(upload);
			upload.state = 'offline';
			show(upload, true);
		}
		if (held.length > 0) {
			announce(field, text(field, 'offline'));
		}
	}
}

// Taking a field over.

/**
 * The uploads the server wrote in the field's list, taken in as the module's: finished ones, and those it offers to
 * continue (data-state="interrupted"), which wait for their files, as remembered ones do.
 */
function rendered(field: Field): void {
	for (const item of field.list.querySelectorAll<HTMLLIElement>(':scope > li[data-upload-id]')) {
		if (field.uploads.some((upload) => upload.item === item)) {
			continue;
		}
		const name = item.querySelector('.antilia-resumable-upload-name')?.textContent ?? '';
		const bytes = whole(item.getAttribute('data-size'), 0);
		const offered = item.dataset.state === 'interrupted';
		const url = uploadUrl(field, `${field.endpoint.replace(/\/$/, '')}/${item.dataset.uploadId ?? ''}`);
		if (offered && (url === null || field.uploads.some((upload) => upload.url === url))) {
			// an answer wrote again one the module holds already
			item.remove();
			continue;
		}
		const upload: Upload = {
			field,
			item,
			file: null,
			fingerprint: {
				name,
				size: bytes,
				type: offered ? (item.getAttribute('data-type') ?? '') : '',
				modified: offered ? whole(item.getAttribute('data-modified'), 0) : 0
			},
			url,
			offset: offered ? Math.min(bytes, whole(item.getAttribute('data-sent'), 0)) : bytes,
			going: 0,
			state: offered ? 'interrupted' : 'done',
			request: null,
			run: 0,
			tries: 0,
			restarted: false,
			tried: false,
			timer: 0,
			expires: 0,
			rate: 0,
			sample: null
		};
		listen(upload);
		field.uploads.push(upload);
		show(upload, true);
	}
}

/** The parts of the uploader the server wrote in the element; null when one is missing. */
function partsOf(element: HTMLElement): Parts | null {
	const find = <T extends Element>(selector: string): T | null => element.querySelector<T>(selector);
	const widget = find<HTMLElement>('.antilia-resumable-upload');
	const native = find<HTMLInputElement>('input.antilia-file-picker-native');
	const picker = find<HTMLElement>('.antilia-file-picker');
	const zone = picker?.querySelector<HTMLElement>('.antilia-file-picker-zone') ?? null;
	const error = find<HTMLElement>('.antilia-file-picker-error');
	const question = find<HTMLElement>('.antilia-resumable-upload-question');
	const toolbar = find<HTMLElement>('.antilia-resumable-upload-toolbar');
	const pauseAll = find<HTMLButtonElement>('.antilia-resumable-upload-pause-all');
	const resumeAll = find<HTMLButtonElement>('.antilia-resumable-upload-resume-all');
	const clear = find<HTMLButtonElement>('.antilia-resumable-upload-clear');
	const list = find<HTMLElement>('.antilia-resumable-upload-list');
	const announcer = find<HTMLElement>('.antilia-resumable-upload-announcer');
	const template = find<HTMLTemplateElement>('.antilia-resumable-upload > template');
	if (
		!widget ||
		!native ||
		!picker ||
		(!zone && !picker.classList.contains('antilia-file-picker-button')) ||
		!error ||
		!question ||
		!toolbar ||
		!pauseAll ||
		!resumeAll ||
		!clear ||
		!list ||
		!announcer ||
		!template
	) {
		return null;
	}
	const choose = find<HTMLButtonElement>('.antilia-file-picker-choose');
	return {
		widget,
		native,
		choose,
		picker,
		zone,
		error,
		question,
		toolbar,
		pauseAll,
		resumeAll,
		clear,
		list,
		announcer,
		template
	};
}

/** Reads what the field's element and its template say: the texts, the limits, the language, whether it is disabled. */
function read(field: Field): void {
	const { element } = field;
	field.texts.clear();
	field.errors.clear();
	for (const each of field.template.content.querySelectorAll('li[data-text], li[data-error]')) {
		const name = each.getAttribute('data-text');
		if (name !== null) {
			field.texts.set(name, each.textContent ?? '');
		} else {
			field.errors.set(each.getAttribute('data-error') ?? '', each.textContent ?? '');
		}
	}
	const most = whole(element.getAttribute('data-max-files'), 1);
	field.maxFiles = most === 0 ? Number.MAX_SAFE_INTEGER : most;
	field.maxSize = whole(element.getAttribute('data-max-size'), Number.MAX_SAFE_INTEGER);
	const atOnce = whole(element.getAttribute('data-at-once'), 0);
	field.atOnce = atOnce > 0 ? atOnce : null;
	field.autoStart = element.getAttribute('data-auto-start') !== 'false';
	field.keepOnPage = element.getAttribute('data-keep-on-page') === 'true';
	field.askToResume = element.getAttribute('data-ask-to-resume') !== 'false';
	field.remember = element.getAttribute('data-remember') !== 'false';
	field.recall = element.getAttribute('data-recall') !== 'false';
	field.chunkSize = Math.max(1, whole(element.getAttribute('data-chunk-size'), 1024 * 1024));
	field.locale = element.getAttribute('data-locale') ?? field.page.document.documentElement.lang;
	field.disabled = field.native.disabled;
}

/** Takes the upload field over. */
function takeOver(page: Page, element: HTMLElement): void {
	if (page.fields.has(element)) {
		return;
	}
	const parts = partsOf(element);
	const endpoint = element.getAttribute(FIELD);
	if (!parts || !endpoint) {
		return;
	}
	const place = element.getAttribute('data-place') ?? '';
	let storage: string;
	try {
		storage = `${STORAGE}${new URL(endpoint, page.document.baseURI).href}|${new URL(page.document.URL).pathname}|${place}`;
	} catch {
		return;
	}
	const field: Field = {
		...parts,
		page,
		element,
		endpoint,
		texts: new Map(),
		errors: new Map(),
		maxFiles: 1,
		maxSize: Number.MAX_SAFE_INTEGER,
		atOnce: null,
		autoStart: true,
		keepOnPage: false,
		askToResume: true,
		remember: true,
		recall: true,
		chunkSize: 1024 * 1024,
		storage,
		locale: '',
		disabled: false,
		uploads: [],
		asking: null,
		dragged: 0
	};
	page.fields.set(element, field);
	read(field);
	wire(field);
	rendered(field);
	update(field);
	void recall(field);
}

/** Hears the user on the field's parts. */
function wire(field: Field): void {
	const { native, picker, zone } = field;
	const signal = field.page.listening.signal;
	// the file input is the module's now: out of sight and of the keyboard, its files taken as they are chosen, and
	// emptied, so the form never sends them whole as well
	native.tabIndex = -1;
	native.setAttribute('aria-hidden', 'true');
	native.addEventListener(
		'change',
		() => {
			const files = Array.from(native.files ?? []);
			native.value = '';
			takeFiles(field, files);
		},
		{ signal }
	);
	field.choose?.addEventListener(
		'click',
		() => {
			if (!field.disabled) {
				native.click();
			}
		},
		{ signal }
	);
	// a click on the zone, but on its buttons, chooses files too
	zone?.addEventListener(
		'click',
		(event) => {
			if (!field.disabled && !(event.target instanceof Element && event.target.closest('button'))) {
				native.click();
			}
		},
		{ signal }
	);
	picker.addEventListener('dragenter', (event) => dragging(field, event, 1), { signal });
	picker.addEventListener('dragover', (event) => dragging(field, event, 0), { signal });
	picker.addEventListener('dragleave', (event) => dragging(field, event, -1), { signal });
	picker.addEventListener(
		'drop',
		(event) => {
			event.preventDefault();
			over(field, false);
			field.dragged = 0;
			takeFiles(field, Array.from(event.dataTransfer?.files ?? []));
		},
		{ signal }
	);
	field.pauseAll.addEventListener(
		'click',
		() => {
			for (const upload of [...field.uploads]) {
				pause(upload);
			}
		},
		{ signal }
	);
	field.resumeAll.addEventListener(
		'click',
		() => {
			for (const upload of field.uploads.filter(resumable)) {
				play(upload);
			}
		},
		{ signal }
	);
	field.clear.addEventListener(
		'click',
		() => {
			for (const upload of field.uploads.filter((each) => ['done', 'failed', 'canceled'].includes(each.state))) {
				cancel(upload);
			}
		},
		{ signal }
	);
}

/** Hears files dragged over the field's picker: a step deeper into its elements, or out of one. */
function dragging(field: Field, event: DragEvent, step: number): void {
	if (field.disabled || !event.dataTransfer?.types.includes('Files')) {
		return;
	}
	event.preventDefault();
	event.dataTransfer.dropEffect = 'copy';
	field.dragged = Math.max(0, field.dragged + step);
	over(field, field.dragged > 0);
}

/** Shows the field's picker as having files over it, or not. */
function over(field: Field, on: boolean): void {
	field.picker.classList.toggle(PICKER_OVER, on);
	if (field.zone) {
		classes(field.zone, field.element.getAttribute('data-zone-over') ?? '', on);
	}
}

/** Takes over the upload fields in the root, and it if it is one. */
function start(page: Page, root: ParentNode): void {
	if (root instanceof HTMLElement && root.hasAttribute(FIELD)) {
		takeOver(page, root);
	}
	for (const element of root.querySelectorAll<HTMLElement>(`[${FIELD}]`)) {
		takeOver(page, element);
	}
	settle(page);
}

/**
 * After an update: a field whose uploader the server wrote anew, as it holds other uploads or other texts, takes the
 * new one over, with the module's uploads not finished and the server's finished ones; a field taken out of the page
 * stops its uploads, which stay remembered.
 */
function settle(page: Page): void {
	for (const [element, field] of page.fields) {
		if (!element.isConnected) {
			for (const upload of field.uploads) {
				halt(upload);
			}
			page.fields.delete(element);
			continue;
		}
		if (field.widget.isConnected) {
			continue;
		}
		const parts = partsOf(element);
		if (!parts) {
			continue;
		}
		Object.assign(field, parts);
		read(field);
		wire(field);
		field.dragged = 0;
		field.uploads = field.uploads.filter((upload) => upload.state !== 'done');
		for (const upload of field.uploads) {
			field.list.append(upload.item);
			show(upload, true);
		}
		rendered(field);
		update(field);
		const asked = field.asking;
		if (asked) {
			ask(field, asked.reason, asked.yes, asked.no);
		} else {
			offer(field);
		}
	}
	next(page);
}

/** Whether the upload is being sent, or is about to be. */
function live(upload: Upload): boolean {
	return ['queued', 'starting', 'uploading', 'retrying'].includes(upload.state);
}

/** The field of the id an answer's call names; null for none. */
function fieldOf(page: Page, args: unknown): Field | null {
	const id = typeof args === 'object' && args !== null ? (args as { id?: unknown }).id : undefined;
	if (typeof id !== 'string' || id === '') {
		return null;
	}
	return [...page.fields.values()].find((field) => field.element.id === id) ?? null;
}

/** Registers the functions of UPLOAD_CALLS, which do what the field's buttons do. */
function register(page: Page): Unsubscribe[] {
	const on = (name: string, act: (field: Field) => void): Unsubscribe =>
		page.adapter.register(name, (args) => {
			const field = fieldOf(page, args);
			if (field && !field.disabled) {
				act(field);
			}
		});
	const resume = (field: Field): void => field.uploads.filter(resumable).forEach(play);
	return [
		on(UPLOAD_CALLS.start, resume),
		on(UPLOAD_CALLS.resume, resume),
		on(UPLOAD_CALLS.pause, (field) => [...field.uploads].forEach(pause)),
		on(UPLOAD_CALLS.cancel, (field) =>
			field.uploads.filter((upload) => !['done', 'failed', 'canceled'].includes(upload.state)).forEach(cancel)
		)
	];
}

/**
 * Takes over the upload fields of the document, those an update of the page brings too; once for a document.
 *
 * @param adapter the server's: the elements an update brings, the end of its calls, the URL and the headers of the
 *        uploads' first requests
 * @param document the document
 * @returns stops them: their requests and timers, and the listeners
 */
export function startUploader(adapter: Adapter, document: Document = window.document): Unsubscribe {
	const running = started.get(document);
	if (running) {
		return running;
	}
	const view = windowOf(document);
	const page: Page = { adapter, document, view, fields: new Map(), listening: new AbortController() };
	const { signal } = page.listening;
	view.addEventListener('online', () => online(page), { signal });
	view.addEventListener('offline', () => offline(page), { signal });
	view.addEventListener(
		'beforeunload',
		(event) => {
			if ([...page.fields.values()].some((field) => field.keepOnPage && field.uploads.some(live))) {
				event.preventDefault();
			}
		},
		{ signal }
	);
	const unsubscribe = [
		...register(page),
		adapter.onNodeAdded((element) => start(page, element)),
		adapter.onCall((_call, phase) => {
			if (phase === 'done') {
				settle(page);
			}
		})
	];
	start(page, document);
	const stop = (): void => {
		if (started.get(document) === stop) {
			started.delete(document);
			page.listening.abort();
			unsubscribe.forEach((each) => each());
			for (const field of page.fields.values()) {
				for (const upload of field.uploads) {
					halt(upload);
				}
			}
			page.fields.clear();
		}
	};
	started.set(document, stop);
	return stop;
}
