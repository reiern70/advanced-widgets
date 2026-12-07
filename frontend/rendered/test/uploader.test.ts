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

import { type Adapter, type Call, type CallPhase, type Fields, noServer, sameOrigin, type Unsubscribe, withQuery }
	from '../src/adapter.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startUploader as exported } from '../src/index.js';
import { AT_ONCE, MOST_REMEMBERED, MOST_TRIES, startUploader, STORAGE, UPLOAD_CALLS } from '../src/uploader.js';
import uploader from '../contract/uploader.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/uploader/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = uploader as unknown as Contract;

/** The page's origin, as the tests' document has it. */
const ORIGIN = new URL(document.URL).origin;

/** @returns the fixture of the name */
function fixture(name: string): string {
	return FIXTURES[`../contract/uploader/${name}`];
}

/** Checks the page against the contract's state. */
function state(name: string): void {
	expect(checkFixture(CONTRACT, name, document.body.innerHTML), name).toEqual([]);
}

/** A request the module sent, which the test answers. */
class Request {
	static sent: Request[] = [];

	method = '';
	url = '';
	headers: Record<string, string> = {};
	body: Blob | null = null;
	status = 0;
	aborted = false;
	done = false;
	private answered: Record<string, string> = {};
	private listeners: Array<() => void> = [];
	private progress: Array<(event: { loaded: number }) => void> = [];

	readonly upload = {
		addEventListener: (_type: string, listener: (event: { loaded: number }) => void) => this.progress.push(listener)
	};

	open(method: string, url: string): void {
		this.method = method;
		this.url = url;
	}

	setRequestHeader(name: string, value: string): void {
		this.headers[name] = value;
	}

	addEventListener(_type: string, listener: () => void): void {
		this.listeners.push(listener);
	}

	send(body: Blob | null): void {
		this.body = body;
		Request.sent.push(this);
	}

	getResponseHeader(name: string): string | null {
		return this.answered[name.toLowerCase()] ?? null;
	}

	abort(): void {
		this.aborted = true;
		this.end(0, {});
	}

	/** Tells of the bytes of the body sent so far. */
	sending(loaded: number): void {
		this.progress.forEach((listener) => listener({ loaded }));
	}

	/** Answers the request. */
	respond(status: number, headers: Record<string, string> = {}): void {
		this.end(status, headers);
	}

	private end(status: number, headers: Record<string, string>): void {
		if (this.done) {
			return;
		}
		this.done = true;
		this.status = status;
		this.answered = Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value]));
		this.listeners.forEach((listener) => listener());
	}
}

/** The requests sent and not answered. */
function open(): Request[] {
	return Request.sent.filter((request) => !request.done);
}

/** The last request sent. */
function last(): Request {
	return Request.sent[Request.sent.length - 1];
}

/** Lets the steps the answers started run. */
async function settled(): Promise<void> {
	for (let i = 0; i < 20; i++) {
		await Promise.resolve();
	}
}

/** The events the module fired, which the adapter takes. */
interface Fired {
	id: string;
	event: string;
	fields: Fields | undefined;
}

/**
 * An adapter with Bails' token header, which records its listeners and the events the module fires, takes the
 * contract's events, and calls the functions registered with it as an answer does.
 */
function fake(headers: Record<string, string> = { 'Bails-Token': 'tok-1' }) {
	const added: Array<(element: Element) => void> = [];
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const fired: Fired[] = [];
	const registered = new Map<string, (args: unknown) => void>();
	const unsubscribe = vi.fn();
	const adapter: Adapter = {
		...noServer,
		name: 'test',
		takes: (_element, event) => CONTRACT.events.some(({ name }) => name === event),
		fire: (element, event, fields) => {
			fired.push({ id: element.id, event, fields });
			return true;
		},
		register: (name, fn) => {
			registered.set(name, fn);
			return () => {
				registered.delete(name);
			};
		},
		onNodeAdded: vi.fn((listener: (element: Element) => void) => {
			added.push(listener);
			return unsubscribe;
		}),
		onCall: vi.fn((listener: (call: Call, phase: CallPhase) => void) => {
			calls.push(listener);
			return unsubscribe;
		}),
		resourceUrl: (url, fields) => {
			const own = sameOrigin(url, document);
			return own === null ? null : withQuery(own, fields);
		},
		headers: () => Object.freeze({ ...headers })
	};
	/** Ends a call of the page, as an update does. */
	const done = () => calls.forEach((listener) => listener({ element: document.body, event: 'x', fields: {} }, 'done'));
	/** Calls a function registered, as an answer does. */
	const call = (name: string, args: unknown): void => registered.get(name)?.(args);
	return { adapter, added, call, done, fired, registered, unsubscribe };
}

/** A file of the size, its content that many bytes. */
function file(name: string, size: number, type: string, modified = 1): File {
	return new File(['x'.repeat(size)], name, { type, lastModified: modified });
}

/** The field of the id, as the fixtures name them. */
function field(id = 'photos'): HTMLElement {
	return document.getElementById(id)!;
}

/** The part of the field the selector finds. */
function find<T extends Element = HTMLElement>(selector: string, id = 'photos'): T {
	return field(id).querySelector<T>(selector)!;
}

/** Chooses the files in the field's file input, as its dialog does. */
function choose(files: File[], id = 'photos'): void {
	const native = find<HTMLInputElement>('input.antilia-file-picker-native', id);
	Object.defineProperty(native, 'files', { value: files, configurable: true });
	native.dispatchEvent(new Event('change', { bubbles: true }));
}

/** Drags or drops on the field's zone, or on its picker when it has none. */
function drag(type: string, files: File[] = [], types: string[] = ['Files'], id = 'photos'): Event {
	const event = new Event(type, { bubbles: true, cancelable: true });
	Object.defineProperty(event, 'dataTransfer', { value: { types, files, dropEffect: 'none' } });
	(field(id).querySelector('.antilia-file-picker-zone') ?? find('.antilia-file-picker', id)).dispatchEvent(event);
	return event;
}

/** Clicks the button. */
function click(button: Element): void {
	button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

/** The status the item says. */
function status(id = 'photos'): string {
	return find('.antilia-upload-status', id).textContent ?? '';
}

/** Starts the first upload of the field's file and answers its POST. */
async function started(name = 'beach.png', size = 33): Promise<Request> {
	choose([file(name, size, 'image/png')]);
	await settled();
	last().respond(201, { Location: '/uploads/u-1', 'Upload-Expires': new Date(Date.now() + 60_000).toUTCString() });
	await settled();
	return last();
}

let stop: Unsubscribe | undefined;

/** Puts the fixtures into the page and starts the module with the adapter. */
function page(adapter: Adapter, ...names: string[]): void {
	document.body.innerHTML = names.map(fixture).join('');
	stop = startUploader(adapter);
}

/** What is remembered for the photos' field. */
function remembered(): unknown[] {
	return JSON.parse(localStorage.getItem(`${STORAGE}${ORIGIN}/uploads|/|form:photos`) ?? '[]');
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
	Request.sent = [];
	Object.defineProperty(window, 'XMLHttpRequest', { value: Request, configurable: true, writable: true });
});

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.useRealTimers();
	vi.restoreAllMocks();
	Reflect.deleteProperty(navigator, 'onLine');
	localStorage.clear();
	document.body.innerHTML = '';
});

describe('the upload fields', () => {
	it('are started from the package', () => {
		expect(exported).toBe(startUploader);
	});

	it('take the file input over as they start: the contract\'s taken state, from its written one', () => {
		document.body.innerHTML = fixture('written.html');
		state('written');
		stop = startUploader(fake().adapter);

		state('taken');
		expect(Request.sent).toEqual([]);
	});

	it('send a file chosen over tus, with the adapter\'s headers, and show it going: the contract\'s uploading state', async () => {
		page(fake().adapter, 'written.html');

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		const post = last();
		expect([post.method, post.url, post.body]).toEqual(['POST', '/uploads?grant=grant-of-photos', null]);
		expect(post.headers).toEqual({ 'Tus-Resumable': '1.0.0', 'Bails-Token': 'tok-1', 'Upload-Length': '33',
			'Upload-Metadata': `filename ${btoa('beach.png')},filetype ${btoa('image/png')},lastmodified ${btoa('1')},place ${btoa('form:photos')}` });
		expect(status()).toBe('Starting…');
		expect(find('.antilia-resumable-upload-announcer').textContent).toBe('beach.png: Starting…');

		post.respond(201, { Location: '/uploads/u-1' });
		await settled();
		const patch = last();
		expect([patch.method, patch.url]).toEqual(['PATCH', `${ORIGIN}/uploads/u-1?grant=grant-of-photos`]);
		expect(patch.headers).toEqual({ 'Tus-Resumable': '1.0.0', 'Bails-Token': 'tok-1',
			'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': '0' });
		expect(patch.body?.size).toBe(33);
		expect(remembered()).toEqual([expect.objectContaining({ url: `${ORIGIN}/uploads/u-1`, name: 'beach.png', size: 33 })]);

		patch.sending(16);
		state('uploading');
		expect(find<HTMLProgressElement>('progress').value).toBe(48);
	});

	it('end an upload the server has whole with its hidden input, which the form sends: the contract\'s done state', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		patch.respond(204, { 'Upload-Offset': '33' });
		await settled();
		state('done');
		expect(find('li input[type="hidden"]').outerHTML).toBe('<input type="hidden" name="photos" value="u-1">');
		expect(find('li').dataset.uploadId).toBe('u-1');
		expect(remembered()).toEqual([]);
		expect(find('.antilia-resumable-upload-announcer').textContent).toBe('beach.png: Uploaded 33 byte');
	});

	it('send a large file in pieces, and show its rate and the time left', async () => {
		page(fake().adapter, 'written.html');
		field().setAttribute('data-max-size', '5000000');
		field().setAttribute('data-chunk-size', '2000000');
		stop?.();
		stop = startUploader(fake().adapter);
		const now = vi.spyOn(performance, 'now');

		const first = await started('big.png', 3_000_000);
		expect([first.headers['Upload-Offset'], first.body?.size]).toEqual(['0', 2_000_000]);
		now.mockReturnValue(0);
		first.sending(0);
		now.mockReturnValue(1000);
		first.sending(1_000_000);
		expect(status()).toBe('977 kB of 2.9 MB · 977 kB/s · 2 sec left');
		now.mockReturnValue(2000);
		first.sending(1_500_000);
		expect(status()).toMatch(/^1\.4 MB of 2\.9 MB · 830 kB\/s · 2 sec left$/);

		first.respond(204, { 'Upload-Offset': '2000000' });
		await settled();
		const second = last();
		expect([second.headers['Upload-Offset'], second.body?.size]).toEqual(['2000000', 1_000_000]);
		second.respond(204, { 'Upload-Offset': '3000000' });
		await settled();
		expect(find('li').dataset.state).toBe('done');
	});

	it('pause an upload, ask the server how far it got, and resume it from there: the contract\'s paused state', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();
		patch.sending(20);

		click(find('.antilia-resumable-upload-pause'));
		expect(patch.aborted).toBe(true);
		const head = last();
		expect([head.method, head.url, head.headers['Bails-Token']]).toEqual(['HEAD', `${ORIGIN}/uploads/u-1?grant=grant-of-photos`, 'tok-1']);
		head.respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		state('paused');

		click(find('.antilia-resumable-upload-play'));
		await settled();
		const again = last();
		expect(again.method).toBe('HEAD');
		again.respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		expect([last().method, last().headers['Upload-Offset'], last().body?.size]).toEqual(['PATCH', '16', 17]);
	});

	it('pause and resume all the uploads, and ignore an answer to a pause that came too late', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		click(find('.antilia-resumable-upload-pause-all'));
		expect(patch.aborted).toBe(true);
		const head = last();
		click(find('.antilia-resumable-upload-resume-all'));
		head.respond(200, { 'Upload-Offset': '30', 'Upload-Length': '33' });
		await settled();
		expect(find('li').dataset.state).toBe('uploading');
		expect(status()).not.toContain('30 B');
	});

	it('refuse a file larger than the field takes, before any byte goes: the contract\'s failed state', async () => {
		page(fake().adapter, 'written.html');

		choose([file('beach.png', 1001, 'image/png')]);
		await settled();
		state('failed');
		expect(Request.sent).toEqual([]);

		click(find('.antilia-resumable-upload-play'));
		await settled();
		expect(Request.sent).toHaveLength(1);
	});

	it('refuse a file past those the field holds with the server\'s text, and clear the uploads that ended', async () => {
		page(fake().adapter, 'holding.html');

		choose([file('a.png', 5, 'image/png'), file('b.png', 5, 'image/png')]);
		await settled();
		const items = field().querySelectorAll<HTMLLIElement>('li.antilia-resumable-upload-item');
		expect(Array.from(items, (item) => item.dataset.state)).toEqual(['done', 'starting', 'failed']);
		expect(items[2].querySelector('.antilia-upload-status')!.textContent).toBe('2 files at most: take one out first.');

		click(find('.antilia-resumable-upload-clear'));
		await settled();
		expect(Array.from(field().querySelectorAll<HTMLLIElement>('li'), (item) => item.dataset.state)).toEqual(['starting']);
		expect(Request.sent.map(({ method, url }) => `${method} ${url}`)).toEqual([
			'POST /uploads?grant=grant-of-photos',
			`DELETE ${ORIGIN}/uploads/2c95d482b64c6f5505db2b29d2790feb?grant=grant-of-photos`
		]);
	});

	it('refuse a file of a type the field does not take: the contract\'s rejected state', async () => {
		page(fake().adapter, 'written.html');

		choose([file('notes.txt', 5, 'text/plain')]);
		await settled();
		state('rejected');
		expect(Request.sent).toEqual([]);

		choose([file('b.JPG', 5, '')]);
		await settled();
		expect(find('.antilia-file-picker-error').hidden).toBe(true);
		expect(find('.antilia-file-picker-zone').classList.contains('antilia-file-picker-zone-invalid')).toBe(false);
	});

	it('take any file where the input accepts all, and nothing of an empty choice', async () => {
		page(fake().adapter, 'written-one.html');
		find<HTMLInputElement>('input[type="file"]', 'notes').removeAttribute('accept');

		choose([], 'notes');
		await settled();
		expect(Request.sent).toEqual([]);
		choose([file('a.bin', 5, 'application/x-thing')], 'notes');
		await settled();
		expect(last().url).toBe('/uploads?grant=grant-of-notes');
		expect(last().headers['Upload-Metadata']).toBe(
			`filename ${btoa('a.bin')},filetype ${btoa('application/x-thing')},lastmodified ${btoa('1')},place ${btoa('form:notes')}`
		);
	});

	it('name a file of no type as bytes, and a name of any letters in UTF-8', async () => {
		page(fake().adapter, 'written-one.html');

		choose([file('notes ñ.txt', 5, '')], 'notes');
		await settled();
		expect(last().headers['Upload-Metadata']).toBe(
			`filename ${btoa(String.fromCharCode(...new TextEncoder().encode('notes ñ.txt')))},filetype ${btoa('application/octet-stream')},` +
				`lastmodified ${btoa('1')},place ${btoa('form:notes')}`
		);
	});

	it('show files dragged over the zone, and take those dropped: the contract\'s over state', async () => {
		page(fake().adapter, 'written.html');

		expect(drag('dragenter').defaultPrevented).toBe(true);
		drag('dragenter');
		drag('dragover');
		drag('dragleave');
		state('over');
		drag('dragleave');
		state('taken');
		expect(drag('dragenter', [], ['text/plain']).defaultPrevented).toBe(false);
		state('taken');

		drag('dragenter');
		drag('drop', [file('beach.png', 33, 'image/png')]);
		await settled();
		expect(find('.antilia-file-picker').classList.contains('antilia-file-picker-over')).toBe(false);
		expect(last().method).toBe('POST');
	});

	it('open the file dialog from the button, unless the field is disabled', () => {
		page(fake().adapter, 'written.html', 'disabled.html');
		const photos = vi.spyOn(find<HTMLInputElement>('input[type="file"]'), 'click');
		const notes = vi.spyOn(find<HTMLInputElement>('input[type="file"]', 'notes'), 'click');

		click(find('.antilia-file-picker-choose'));
		click(find('.antilia-file-picker-choose', 'notes'));
		expect(photos).toHaveBeenCalledTimes(1);
		expect(notes).not.toHaveBeenCalled();
	});

	it('take nothing in a disabled field: the contract\'s disabled state', async () => {
		document.body.innerHTML = fixture('disabled.html');
		state('disabled');
		stop = startUploader(fake().adapter);

		choose([file('a.txt', 5, 'text/plain')], 'notes');
		drag('dragenter', [], ['Files'], 'notes');
		await settled();
		expect(Request.sent).toEqual([]);
		expect(find('.antilia-file-picker', 'notes').classList.contains('antilia-file-picker-over')).toBe(false);
	});

	it('pause an upload that has not started at the server, and ask it nothing', async () => {
		page(fake().adapter, 'written.html');
		choose([file('beach.png', 33, 'image/png')]);
		await settled();

		click(find('.antilia-resumable-upload-pause'));
		expect(last().aborted).toBe(true);
		expect(Request.sent).toHaveLength(1);
		expect(find('li').dataset.state).toBe('paused');
		click(find('.antilia-resumable-upload-pause'));
		expect(find('li').dataset.state).toBe('paused');
	});

	it('do nothing an upload\'s buttons ask in a disabled field', () => {
		document.body.innerHTML = fixture('holding.html').replace('class="antilia-file-picker-native"',
			'class="antilia-file-picker-native" disabled');
		stop = startUploader(fake().adapter);

		for (const name of ['play', 'pause', 'stop']) {
			click(find(`.antilia-resumable-upload-${name}`));
		}
		expect(Request.sent).toEqual([]);
		expect(find('li').dataset.state).toBe('done');
	});

	it('cancel an upload, which the server forgets, then take it out of the list', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		click(find('.antilia-resumable-upload-stop'));
		expect(patch.aborted).toBe(true);
		expect([last().method, last().url]).toEqual(['DELETE', `${ORIGIN}/uploads/u-1?grant=grant-of-photos`]);
		expect(status()).toBe('Canceled');
		expect(find('.antilia-resumable-upload-stop').getAttribute('aria-label')).toBe('Remove beach.png from the list');
		expect(remembered()).toEqual([]);

		click(find('.antilia-resumable-upload-stop'));
		expect(field().querySelector('li')).toBeNull();
		expect(find('.antilia-resumable-upload-list').hidden).toBe(true);
		expect(Request.sent).toHaveLength(3);
	});
});

describe('what goes wrong', () => {
	it('fails an upload with the text of the key the server refuses it with, or of its status', async () => {
		page(fake().adapter, 'written.html');
		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		last().respond(403, { 'Antilia-Upload-Error': 'antilia-upload-grant' });
		await settled();
		expect(status()).toBe('This page is too old to continue the upload: reload it.');

		click(find('.antilia-resumable-upload-play'));
		await settled();
		last().respond(400, { 'Antilia-Upload-Error': 'made-up' });
		await settled();
		expect(status()).toBe('The server refused the upload (400)');
	});

	it('tries a broken connection or a server\'s error again, ever later, then fails', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		patch.respond(500);
		await settled();
		expect(find('li').dataset.state).toBe('retrying');
		expect(status()).toBe('The connection broke off, trying again in 1 sec');
		for (let tries = 1; tries <= MOST_TRIES; tries++) {
			vi.advanceTimersByTime(Math.min(30, 2 ** (tries - 1)) * 1000);
			await settled();
			expect([last().method, find('li').dataset.state], `${tries}`).toEqual(['HEAD', 'uploading']);
			last().respond(tries === MOST_TRIES ? 0 : 503);
			await settled();
		}
		expect(find('li').dataset.state).toBe('failed');
		expect(status()).toBe('The connection to the server broke off');
	});

	it('counts a retry down, and gives up on it when paused', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();
		patch.respond(423);
		await settled();
		last();
		vi.advanceTimersByTime(1000);
		await settled();
		last().respond(502);
		await settled();
		expect(status()).toBe('The connection broke off, trying again in 2 sec');
		vi.advanceTimersByTime(1000);
		expect(status()).toBe('The connection broke off, trying again in 1 sec');

		const sent = Request.sent.length;
		click(find('.antilia-resumable-upload-pause'));
		expect(last().method).toBe('HEAD');
		vi.advanceTimersByTime(5000);
		await settled();
		expect(Request.sent.length).toBe(sent + 1);
		expect(find('li').dataset.state).toBe('paused');
	});

	it('asks the server where it is after a conflict, and fails after too many', async () => {
		page(fake().adapter, 'written.html');
		await started();
		for (let tries = 0; tries <= MOST_TRIES; tries++) {
			last().respond(409);
			await settled();
			if (tries < MOST_TRIES) {
				expect(last().method).toBe('HEAD');
				last().respond(200, { 'Upload-Offset': '0', 'Upload-Length': '33' });
				await settled();
			}
		}
		expect(status()).toBe('The upload failed');
	});

	it('starts an upload the server lost anew once, then fails it with the server\'s text', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		patch.respond(404);
		await settled();
		expect([last().method, last().url]).toEqual(['POST', '/uploads?grant=grant-of-photos']);
		last().respond(201, { Location: `${ORIGIN}/uploads/u-2` });
		await settled();
		last().respond(204, { 'Upload-Offset': '99' });
		await settled();
		expect(status()).toBe('The server no longer has the upload: choose the file again.');
	});

	it('takes a HEAD that does not know the file as lost', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();
		patch.respond(500);
		await settled();
		vi.advanceTimersByTime(1000);
		await settled();
		last().respond(200, { 'Upload-Offset': '5', 'Upload-Length': '34' });
		await settled();
		expect(last().method).toBe('POST');
		last().respond(410);
		await settled();
		expect(last().method).toBe('POST');
	});

	it('fails an upload whose Location is of another origin, or not below the endpoint, and sends it nothing', async () => {
		for (const location of ['https://elsewhere.example/uploads/u-1', '/other/u-1', '/uploads/u-1?x=1', '/uploads/a/b',
			'//user@localhost:3000/uploads/u-1', 'http://[broken/uploads/u-1', null]) {
			page(fake().adapter, 'written.html');
			choose([file('beach.png', 33, 'image/png')]);
			await settled();
			last().respond(201, location === null ? {} : { Location: location });
			await settled();
			expect(status(), location ?? 'none').toBe('The upload failed');
			expect(Request.sent, location ?? 'none').toHaveLength(1);
			stop?.();
			Request.sent = [];
		}
	});

	it('sends nothing to an endpoint of another origin, nor its headers', async () => {
		document.body.innerHTML = fixture('written.html').replace('data-antilia-upload="/uploads"',
			'data-antilia-upload="https://elsewhere.example/uploads"');
		stop = startUploader(fake().adapter);

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(Request.sent).toEqual([]);
		expect(status()).toBe('The upload failed');
	});

	it('sends no adapter header to a URL of another origin, even one that reached the module', async () => {
		document.body.innerHTML = fixture('written.html');
		const { adapter } = fake();
		stop = startUploader({ ...adapter, resourceUrl: () => 'https://elsewhere.example/uploads?grant=g' });

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(last().url).toBe('https://elsewhere.example/uploads?grant=g');
		expect(Object.keys(last().headers)).toEqual(['Tus-Resumable', 'Upload-Length', 'Upload-Metadata']);
	});

	it('waits while the browser is offline, and asks once it is back: the contract\'s reconnected state', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();

		Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
		window.dispatchEvent(new Event('offline'));
		expect(patch.aborted).toBe(true);
		expect(find('li').dataset.state).toBe('offline');
		expect(find('.antilia-resumable-upload-announcer').textContent).toBe('Offline: goes on once the network is back');

		Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
		window.dispatchEvent(new Event('online'));
		state('reconnected');

		click(find('.antilia-resumable-upload-question-resume'));
		await settled();
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect(last().method).toBe('HEAD');
	});

	it('cancels the uploads that waited for the network, if told', async () => {
		page(fake().adapter, 'written.html');
		const patch = await started();
		Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
		patch.respond(0);
		await settled();
		expect(find('li').dataset.state).toBe('offline');
		window.dispatchEvent(new Event('offline'));

		window.dispatchEvent(new Event('online'));
		click(find('.antilia-resumable-upload-question-cancel'));
		expect(find('li').dataset.state).toBe('canceled');
		expect(last().method).toBe('DELETE');
	});
});

describe('the uploads remembered', () => {
	/** Remembers an upload of beach.png for the photos' field. */
	function rememberOne(url = `${ORIGIN}/uploads/u-9`, extra: Record<string, unknown> = {}): Record<string, unknown> {
		const entry = { url, name: 'beach.png', size: 33, type: 'image/png', modified: 1, expires: Date.now() + 60_000,
			...extra };
		return entry;
	}

	/** Keeps the entries for the photos' field. */
	function keep(entries: unknown): void {
		localStorage.setItem(`${STORAGE}${ORIGIN}/uploads|/|form:photos`, JSON.stringify(entries));
	}

	it('are offered to be continued, those the server still has: the contract\'s recalled state', async () => {
		keep([rememberOne()]);
		page(fake().adapter, 'written.html');
		const head = last();
		expect([head.method, head.url, head.headers['Bails-Token']]).toEqual(['HEAD', `${ORIGIN}/uploads/u-9?grant=grant-of-photos`, 'tok-1']);

		head.respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		state('recalled');
		expect(find('.antilia-resumable-upload-announcer').textContent)
			.toBe('Uploads you started earlier did not end. Continue them? Choose their files again.');
	});

	it('continue from where they stopped once their file is chosen again', async () => {
		keep([rememberOne()]);
		page(fake().adapter, 'written.html');
		last().respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		const dialog = vi.spyOn(find<HTMLInputElement>('input[type="file"]'), 'click');
		click(find('.antilia-resumable-upload-question-resume'));
		click(find('.antilia-resumable-upload-play'));
		expect(dialog).toHaveBeenCalledTimes(2);

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect([last().method, last().url]).toEqual(['HEAD', `${ORIGIN}/uploads/u-9?grant=grant-of-photos`]);
		last().respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		expect([last().method, last().headers['Upload-Offset']]).toEqual(['PATCH', '16']);
	});

	it('are discarded if told, which the server forgets', async () => {
		keep([rememberOne()]);
		page(fake().adapter, 'written.html');
		last().respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();

		click(find('.antilia-resumable-upload-question-cancel'));
		expect([last().method, last().url]).toEqual(['DELETE', `${ORIGIN}/uploads/u-9?grant=grant-of-photos`]);
		expect(field().querySelector('li')).toBeNull();
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect(remembered()).toEqual([]);
	});

	it('are forgotten when the server has them no more, or they are malformed, expired or of another origin', async () => {
		keep([rememberOne(`${ORIGIN}/uploads/u-1`), rememberOne(`${ORIGIN}/uploads/u-2`),
			rememberOne('https://elsewhere.example/uploads/u-3'), rememberOne(`${ORIGIN}/uploads/u-4`, { expires: 1 }),
			rememberOne(`${ORIGIN}/uploads/u-5`, { name: 'x'.repeat(1025) }), rememberOne(`${ORIGIN}/uploads/u-6`, { size: -1 }),
			rememberOne(`${ORIGIN}/uploads/u-7`, { type: 'x'.repeat(256) }), rememberOne(`${ORIGIN}/uploads/u-8`, { modified: '1' }),
			null, 'text', { url: 5 }]);
		page(fake().adapter, 'written.html');

		expect(Request.sent.map(({ url }) => url)).toEqual([`${ORIGIN}/uploads/u-1?grant=grant-of-photos`,
			`${ORIGIN}/uploads/u-2?grant=grant-of-photos`]);
		Request.sent[0].respond(404);
		Request.sent[1].respond(200, { 'Upload-Offset': '1', 'Upload-Length': '5' });
		await settled();
		expect(remembered()).toEqual([]);
		expect(field().querySelector('li')).toBeNull();
	});

	it('are not offered again when the server wrote them finished', async () => {
		keep([rememberOne(`${ORIGIN}/uploads/2c95d482b64c6f5505db2b29d2790feb`)]);
		page(fake().adapter, 'holding.html');

		last().respond(200, { 'Upload-Offset': '33', 'Upload-Length': '33' });
		await settled();
		expect(Array.from(field().querySelectorAll<HTMLLIElement>('li[data-state]'), (item) => item.dataset.state))
			.toEqual(['done']);
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
	});

	it('keep the latest few, read nothing from what is not a list, and live with a browser that keeps nothing', async () => {
		keep(Array.from({ length: MOST_REMEMBERED + 5 }, (_, index) => rememberOne(`${ORIGIN}/uploads/u-${index}`)));
		page(fake().adapter, 'written.html');
		expect(Request.sent).toHaveLength(MOST_REMEMBERED);
		expect(Request.sent[0].url).toBe(`${ORIGIN}/uploads/u-5?grant=grant-of-photos`);
		stop?.();

		localStorage.setItem(`${STORAGE}${ORIGIN}/uploads|/|form:photos`, '{not json');
		Request.sent = [];
		page(fake().adapter, 'written.html');
		expect(Request.sent).toEqual([]);
		stop?.();

		vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
			throw new DOMException('full', 'QuotaExceededError');
		});
		page(fake().adapter, 'written.html');
		await started();
		expect(last().method).toBe('PATCH');
	});
});

describe('the uploads the server wrote', () => {
	it('are the module\'s, finished: the contract\'s holding state, and a remove deletes one', () => {
		document.body.innerHTML = fixture('holding.html');
		state('holding');
		stop = startUploader(fake().adapter);
		expect(find('.antilia-resumable-upload-size').textContent).toBe('33 byte');

		click(find('.antilia-resumable-upload-stop'));
		expect([last().method, last().url]).toEqual(['DELETE', `${ORIGIN}/uploads/2c95d482b64c6f5505db2b29d2790feb?grant=grant-of-photos`]);
		expect(field().querySelector('li')).toBeNull();
		expect(find('.antilia-resumable-upload-toolbar').hidden).toBe(true);
	});

	it('come back with the uploads not finished after an update draws the uploader anew', async () => {
		const { adapter, done } = fake();
		page(adapter, 'holding.html');
		choose([file('a.png', 5, 'image/png')]);
		await settled();
		const post = last();
		const announcer = find('.antilia-resumable-upload-announcer');

		const widget = find('.antilia-resumable-upload');
		const drawn = new DOMParser().parseFromString(fixture('holding.html'), 'text/html')
			.querySelector('.antilia-resumable-upload')!;
		widget.replaceWith(document.adoptNode(drawn));
		done();
		const items = Array.from(field().querySelectorAll<HTMLLIElement>('li.antilia-resumable-upload-item'));
		expect(items.map((item) => item.dataset.state)).toEqual(['done', 'starting']);
		expect(find('.antilia-resumable-upload-announcer')).not.toBe(announcer);

		post.respond(201, { Location: '/uploads/u-1' });
		await settled();
		expect(last().method).toBe('PATCH');
		done();
		expect(field().querySelectorAll('li.antilia-resumable-upload-item')).toHaveLength(2);
	});

	it('ask their question again after an update draws the uploader anew', async () => {
		const { adapter, done } = fake();
		localStorage.setItem(`${STORAGE}${ORIGIN}/uploads|/|form:photos`, JSON.stringify([{ url: `${ORIGIN}/uploads/u-9`,
			name: 'beach.png', size: 33, type: 'image/png', modified: 1, expires: Date.now() + 60_000 }]));
		page(adapter, 'written.html');
		last().respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();

		const drawn = new DOMParser().parseFromString(fixture('written.html'), 'text/html')
			.querySelector('.antilia-resumable-upload')!;
		find('.antilia-resumable-upload').replaceWith(document.adoptNode(drawn));
		done();
		state('recalled');
	});
});

describe('starting the upload fields', () => {
	it('takes over the fields an update brings, once each, and stops what a field taken out was doing', async () => {
		const { adapter, added, done, unsubscribe } = fake();
		document.body.innerHTML = '<p>No field</p><div id="update"></div>';
		stop = startUploader(adapter);

		const update = document.getElementById('update')!;
		update.innerHTML = fixture('written.html');
		added.forEach((listener) => listener(update));
		added.forEach((listener) => listener(field()));
		state('taken');
		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(Request.sent).toHaveLength(1);

		update.innerHTML = '';
		done();
		expect(Request.sent[0].aborted).toBe(true);

		stop();
		expect(unsubscribe).toHaveBeenCalledTimes(2);
	});

	it('leaves alone a field without its parts or its endpoint', () => {
		document.body.innerHTML = fixture('written.html').replace('class="antilia-resumable-upload-announcer"', 'class="x"')
			+ fixture('written-one.html').replace('data-antilia-upload="/uploads"', 'data-antilia-upload=""');
		stop = startUploader(fake().adapter);
		expect(document.querySelectorAll('input[tabindex="-1"]')).toHaveLength(0);
	});

	it('sends at most a few uploads at once, of all the page\'s fields', async () => {
		page(fake().adapter, 'written.html', 'written-one.html');
		field().setAttribute('data-max-files', '9');
		stop?.();
		stop = startUploader(fake().adapter);

		choose(['a', 'b', 'c'].map((name) => file(`${name}.png`, 5, 'image/png')));
		choose([file('d.txt', 5, 'text/plain')], 'notes');
		await settled();
		expect(open().map(({ method }) => method)).toEqual(['POST', 'POST', 'POST']);
		expect(AT_ONCE).toBe(3);
		expect(find('li:nth-child(1)', 'notes').dataset.state).toBe('queued');
		expect(find('.antilia-upload-status', 'notes').textContent).toBe('Waiting for its turn');

		Request.sent[0].respond(201, { Location: '/uploads/u-1' });
		await settled();
		last().respond(204, { 'Upload-Offset': '5' });
		await settled();
		expect(find('li', 'notes').dataset.state).toBe('starting');
	});

	it('starts a document once, and stops it once: its requests, its timers and its listeners', async () => {
		const { adapter, unsubscribe } = fake();
		document.body.innerHTML = fixture('written.html');
		const first = startUploader(adapter);
		expect(startUploader(adapter)).toBe(first);
		expect(adapter.onNodeAdded).toHaveBeenCalledTimes(1);
		const patch = await started();

		first();
		first();
		expect(patch.aborted).toBe(true);
		expect(unsubscribe).toHaveBeenCalledTimes(2);
		choose([file('b.png', 5, 'image/png')]);
		window.dispatchEvent(new Event('online'));
		await settled();
		expect(Request.sent).toHaveLength(2);

		stop = startUploader(adapter);
		expect(stop).not.toBe(first);
	});

	it('leaves alone the fields of a document without an address to read their endpoint against', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.body.innerHTML = fixture('written.html');
		const stopOther = startUploader(noServer, other);

		expect(other.querySelector('input[tabindex="-1"]')).toBeNull();
		stopOther();
	});

	it('listens to the document it is given, and reads its language from it', () => {
		const other = document.implementation.createHTMLDocument('other');
		other.head.innerHTML = `<base href="${ORIGIN}/">`;
		other.documentElement.lang = 'en';
		other.body.innerHTML = fixture('written.html').replace(' data-locale="en"', '');
		const stopOther = startUploader(noServer, other);

		expect(other.querySelector('input[tabindex="-1"]')).not.toBeNull();
		stopOther();
	});

	it('leaves a field alone whose update brings no uploader, and asks nothing of fields with nothing waiting', () => {
		const { adapter, done } = fake();
		page(adapter, 'written.html');

		find('.antilia-resumable-upload').replaceWith(document.createElement('p'));
		done();
		window.dispatchEvent(new Event('online'));
		expect(field().querySelector('p')).not.toBeNull();
		expect(Request.sent).toEqual([]);
	});

	it('writes sizes in the browser\'s language where it does not know the field\'s', async () => {
		document.body.innerHTML = fixture('written.html').replace('data-locale="en"', 'data-locale="not a language!"');
		stop = startUploader(fake().adapter);

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(find('.antilia-resumable-upload-size').textContent).toBe(new Intl.NumberFormat(undefined,
			{ style: 'unit', unit: 'byte', unitDisplay: 'short', maximumFractionDigits: 0 }).format(33));
	});

	it('moves without a measure until the server takes an upload, and tries again only what it sent', async () => {
		page(fake().adapter, 'written.html');
		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		const progress = find<HTMLProgressElement>('li:nth-child(1) progress');
		const label = find('li:nth-child(1) .antilia-progress-bar-label');
		expect(progress.hasAttribute('value')).toBe(false);
		expect(progress.textContent).toBe('');
		expect(label.hidden).toBe(true);
		last().respond(201, { Location: '/uploads/u-1' });
		await settled();
		expect(progress.getAttribute('value')).toBe('0');
		expect(label.hidden).toBe(false);

		choose([file('big.png', 1001, 'image/png')]);
		await settled();
		expect(find('li:nth-child(2)').dataset.state).toBe('failed');
		expect(find<HTMLButtonElement>('li:nth-child(2) .antilia-resumable-upload-play').hidden).toBe(true);
		expect(find<HTMLButtonElement>('.antilia-resumable-upload-resume-all').hidden).toBe(true);
		expect(find('.antilia-resumable-upload-toolbar').hidden).toBe(false);

		choose([file('sea.png', 5, 'image/png')]);
		await settled();
		last().respond(400, { 'antilia-upload-error': 'antilia-upload-wrong-type' });
		await settled();
		expect(find('li:nth-child(3)').dataset.state).toBe('failed');
		expect(find<HTMLButtonElement>('li:nth-child(3) .antilia-resumable-upload-play').hidden).toBe(false);
		expect(find<HTMLButtonElement>('.antilia-resumable-upload-resume-all').hidden).toBe(false);
	});

	it('fails every upload of a page without a server, which makes no URL', async () => {
		page(noServer, 'written.html');

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(Request.sent).toEqual([]);
		expect(status()).toBe('The upload failed');
	});
});

describe('what the server hears and calls', () => {
	it('hears of an upload that ended, failed or was canceled, by the contract\'s events', async () => {
		const { adapter, fired } = fake();
		page(adapter, 'written.html');
		const patch = await started();
		patch.respond(204, { 'Upload-Offset': '33' });
		await settled();

		choose([file('big.png', 1001, 'image/png')]);
		await settled();
		choose([file('sea.png', 5, 'image/png')]);
		await settled();
		last().respond(400, { 'antilia-upload-error': 'antilia-upload-wrong-type' });
		await settled();
		choose([file('cove.png', 5, 'image/png')]);
		await settled();
		last().respond(201, { Location: '/uploads/u-3' });
		await settled();
		click(find('li:last-child .antilia-resumable-upload-stop'));

		expect(fired).toEqual([
			{ id: 'photos', event: 'uploaded', fields: { id: 'u-1', name: 'beach.png', type: 'image/png', size: 33 } },
			{ id: 'photos', event: 'failed', fields: { name: 'big.png', error: 'too-large' } },
			{ id: 'photos', event: 'failed', fields: { name: 'sea.png', error: 'antilia-upload-wrong-type' } },
			{ id: 'photos', event: 'canceled', fields: { name: 'cove.png' } }
		]);
	});

	it('hears of a file of no type as bytes, and of nothing when it takes no such event', async () => {
		const { adapter, fired } = fake();
		page(adapter, 'written-one.html');
		choose([file('notes.txt', 5, '')], 'notes');
		await settled();
		last().respond(201, { Location: '/uploads/u-2' });
		await settled();
		last().respond(204, { 'Upload-Offset': '5' });
		await settled();
		expect(fired).toEqual([{ id: 'notes', event: 'uploaded',
			fields: { id: 'u-2', name: 'notes.txt', type: 'application/octet-stream', size: 5 } }]);

		stop?.();
		fired.length = 0;
		page({ ...adapter, takes: () => false }, 'written.html');
		const patch = await started();
		patch.respond(204, { 'Upload-Offset': '33' });
		await settled();
		expect(find('li').dataset.state).toBe('done');
		expect(fired).toEqual([]);
	});

	it('starts, pauses, resumes and cancels a field\'s uploads as an answer calls the contract\'s functions', async () => {
		const { adapter, call, fired, registered } = fake();
		page(adapter, 'settings.html');
		expect([...registered.keys()].sort()).toEqual((CONTRACT.calls ?? []).map(({ name }) => name).sort());
		expect(Object.values(UPLOAD_CALLS).sort()).toEqual([...registered.keys()].sort());

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		call(UPLOAD_CALLS.start, { id: 'elsewhere' });
		call(UPLOAD_CALLS.start, { id: '' });
		call(UPLOAD_CALLS.start, 'photos');
		call(UPLOAD_CALLS.start, null);
		await settled();
		expect(Request.sent).toEqual([]);

		call(UPLOAD_CALLS.start, { id: 'photos' });
		await settled();
		last().respond(201, { Location: '/uploads/u-1' });
		await settled();
		const patch = last();
		expect(patch.method).toBe('PATCH');

		call(UPLOAD_CALLS.pause, { id: 'photos' });
		expect(patch.aborted).toBe(true);
		expect(find('li').dataset.state).toBe('paused');
		last().respond(200, { 'Upload-Offset': '0', 'Upload-Length': '33' });
		await settled();

		call(UPLOAD_CALLS.resume, { id: 'photos' });
		await settled();
		expect(last().method).toBe('HEAD');
		expect(find('li').dataset.state).toBe('uploading');

		call(UPLOAD_CALLS.cancel, { id: 'photos' });
		expect(find('li').dataset.state).toBe('canceled');
		expect(last().method).toBe('DELETE');
		expect(fired).toEqual([{ id: 'photos', event: 'canceled', fields: { name: 'beach.png' } }]);

		stop?.();
		stop = undefined;
		expect(registered.size).toBe(0);
	});
});

describe('the settings of a field', () => {
	/** Whether the page asks before it is left. */
	function leave(): boolean {
		const event = new Event('beforeunload', { cancelable: true });
		window.dispatchEvent(event);
		return event.defaultPrevented;
	}

	/** The states of the field's uploads. */
	function states(id = 'photos'): string[] {
		return Array.from(field(id).querySelectorAll<HTMLLIElement>('li.antilia-resumable-upload-item'))
			.map((item) => item.dataset.state ?? '');
	}

	it('hold a file until it is started, where the field does not start it by itself: the contract\'s ready state', async () => {
		document.body.innerHTML = fixture('settings.html');
		state('settings');
		stop = startUploader(fake().adapter);

		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(Request.sent).toEqual([]);
		state('ready');

		click(find('.antilia-resumable-upload-play'));
		await settled();
		expect(last().method).toBe('POST');
		expect(states()).toEqual(['starting']);
	});

	it('hold any number of files where the most is none, and send the field\'s own number at once', async () => {
		page(fake().adapter, 'settings.html');
		choose(['a', 'b', 'c'].map((name) => file(`${name}.png`, 5, 'image/png')));
		await settled();
		expect(states()).toEqual(['ready', 'ready', 'ready']);

		click(find('.antilia-resumable-upload-resume-all'));
		await settled();
		expect(states()).toEqual(['starting', 'starting', 'queued']);
	});

	it('send a field\'s own number at once, apart from the fields that say none', async () => {
		document.body.innerHTML = fixture('written.html') + fixture('written-one.html');
		field().setAttribute('data-at-once', '1');
		stop = startUploader(fake().adapter);

		choose(['a', 'b'].map((name) => file(`${name}.png`, 5, 'image/png')));
		choose([file('d.txt', 5, 'text/plain')], 'notes');
		await settled();
		expect(states()).toEqual(['starting', 'queued']);
		expect(states('notes')).toEqual(['starting']);
	});

	it('ask before the page is left while an upload goes, where the field says so, and remember nothing', async () => {
		page(fake().adapter, 'settings.html');
		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		expect(leave()).toBe(false);

		click(find('.antilia-resumable-upload-play'));
		await settled();
		expect(leave()).toBe(true);
		last().respond(201, { Location: '/uploads/u-1' });
		await settled();
		expect(localStorage.length).toBe(0);
		last().respond(204, { 'Upload-Offset': '33' });
		await settled();
		expect(leave()).toBe(false);

		stop?.();
		page(fake().adapter, 'written.html');
		await started();
		expect(leave()).toBe(false);
	});

	it('resume the uploads that waited for the network without asking, where the field says so', async () => {
		page(fake().adapter, 'settings.html');
		choose([file('beach.png', 33, 'image/png')]);
		click(find('.antilia-resumable-upload-play'));
		await settled();
		last().respond(201, { Location: '/uploads/u-1' });
		await settled();
		const patch = last();

		Object.defineProperty(navigator, 'onLine', { value: false, configurable: true });
		window.dispatchEvent(new Event('offline'));
		expect(patch.aborted).toBe(true);
		Object.defineProperty(navigator, 'onLine', { value: true, configurable: true });
		window.dispatchEvent(new Event('online'));
		await settled();
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect(last().method).toBe('HEAD');
	});

	it('neither ask for nor offer the uploads remembered, where the field does not recall them', async () => {
		const entries = JSON.stringify([{ url: `${ORIGIN}/uploads/u-9`, name: 'beach.png', size: 33, type: 'image/png',
			modified: 1, expires: Date.now() + 60_000 }]);
		localStorage.setItem(`${STORAGE}${ORIGIN}/uploads|/|form:photos`, entries);
		document.body.innerHTML = fixture('written.html');
		field().setAttribute('data-recall', 'false');
		stop = startUploader(fake().adapter);
		await settled();

		expect(Request.sent).toEqual([]);
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect(remembered()).toHaveLength(1);
	});
});

describe('the uploads the server offers', () => {
	/** The URL of the upload the server offers. */
	const OFFERED = `${ORIGIN}/uploads/2c95d482b64c6f5505db2b29d2790feb`;

	it('wait for their files, and go on from where the server has them: the contract\'s offering state', async () => {
		const { adapter, fired } = fake();
		document.body.innerHTML = fixture('offering.html');
		state('offering');
		stop = startUploader(adapter);
		await settled();
		expect(Request.sent).toEqual([]);
		state('recalled');

		const dialog = vi.spyOn(find<HTMLInputElement>('input[type="file"]'), 'click');
		click(find('.antilia-resumable-upload-play'));
		expect(dialog).toHaveBeenCalledTimes(1);
		choose([file('beach.png', 33, 'image/png')]);
		await settled();
		const head = last();
		expect([head.method, head.url]).toEqual(['HEAD', `${OFFERED}?grant=grant-of-photos`]);
		head.respond(200, { 'Upload-Offset': '16', 'Upload-Length': '33' });
		await settled();
		const patch = last();
		expect([patch.method, patch.headers['Upload-Offset'], patch.body?.size]).toEqual(['PATCH', '16', 17]);
		patch.respond(204, { 'Upload-Offset': '33' });
		await settled();

		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
		expect(fired).toEqual([{ id: 'photos', event: 'uploaded',
			fields: { id: '2c95d482b64c6f5505db2b29d2790feb', name: 'beach.png', type: 'image/png', size: 33 } }]);
	});

	it('are written again once only, and take a file of no type for one of bytes', async () => {
		const { adapter, done } = fake();
		document.body.innerHTML = fixture('offering.html').replace('data-type="image/png"',
			'data-type="application/octet-stream"');
		stop = startUploader(adapter);
		const item = find('li');

		const drawn = new DOMParser().parseFromString(fixture('offering.html'), 'text/html')
			.querySelector('.antilia-resumable-upload')!;
		find('.antilia-resumable-upload').replaceWith(document.adoptNode(drawn));
		done();
		expect(field().querySelectorAll('li.antilia-resumable-upload-item')).toHaveLength(1);
		expect(find('li')).toBe(item);

		choose([file('beach.png', 33, '')]);
		await settled();
		expect([last().method, last().url]).toEqual(['HEAD', `${OFFERED}?grant=grant-of-photos`]);
	});

	it('are discarded if told, which the server forgets, and taken from no endpoint of another origin', async () => {
		page(fake().adapter, 'offering.html');
		await settled();
		click(find('.antilia-resumable-upload-question-cancel'));
		expect([last().method, last().url]).toEqual(['DELETE', `${OFFERED}?grant=grant-of-photos`]);
		expect(field().querySelector('li')).toBeNull();

		stop?.();
		document.body.innerHTML = fixture('offering.html')
			.replace('data-antilia-upload="/uploads"', 'data-antilia-upload="https://elsewhere.example/uploads"');
		stop = startUploader(fake().adapter);
		await settled();
		expect(field().querySelector('li')).toBeNull();
		expect(find('.antilia-resumable-upload-question').hidden).toBe(true);
	});

	it('stay as they are in a disabled field, whatever an answer calls', () => {
		const { adapter, call } = fake();
		document.body.innerHTML = fixture('offering.html');
		find<HTMLInputElement>('input[type="file"]').disabled = true;
		stop = startUploader(adapter);

		call(UPLOAD_CALLS.cancel, { id: 'photos' });
		expect(find('li').dataset.state).toBe('interrupted');
		expect(Request.sent).toEqual([]);
	});
});

describe('the pickers', () => {
	it('of a button take files dropped on it and chosen, without a zone: the contract\'s written-button state', async () => {
		document.body.innerHTML = fixture('written-button.html');
		state('written-button');
		stop = startUploader(fake().adapter);
		const picker = find('.antilia-file-picker');

		drag('dragenter');
		expect(picker.classList.contains('antilia-file-picker-over')).toBe(true);
		drag('drop', [file('beach.png', 33, 'image/png')]);
		await settled();
		expect(picker.classList.contains('antilia-file-picker-over')).toBe(false);
		expect(last().method).toBe('POST');

		choose([file('notes.txt', 5, 'text/plain')]);
		expect(find('.antilia-file-picker-error').textContent).toBe('Not accepted: notes.txt');
	});

	it('open the file dialog by a click on the zone, but on its buttons, unless the field is disabled', () => {
		page(fake().adapter, 'written.html', 'disabled.html');
		const photos = vi.spyOn(find<HTMLInputElement>('input[type="file"]'), 'click');
		const notes = vi.spyOn(find<HTMLInputElement>('input[type="file"]', 'notes'), 'click');

		click(find('.antilia-file-picker-zone'));
		click(find('.antilia-file-picker-prompt'));
		click(find('.antilia-file-picker-choose .ant-button__label'));
		click(find('.antilia-file-picker-zone', 'notes'));
		expect(photos).toHaveBeenCalledTimes(3);
		expect(notes).not.toHaveBeenCalled();
	});
});
