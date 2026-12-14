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

import { countDown, END_MARGIN, ownPath, readSettings, SessionGuardWatch, type GuardSettings }
	from '../src/session-guard.js';
import { isEnd, startSessionGuard } from '../src/wicket/session-guard.js';
import fixture from '../src/bails/fixtures/session-guard.json';

function json(answer: unknown, status = 200): Response {
	return new Response(JSON.stringify(answer), { status, headers: { 'Content-Type': 'application/json' } });
}

class Server {
	readonly requests: Array<{ url: string; init: RequestInit; answer(response: Response): void }> = [];
	readonly ask = vi.fn((url: string, init: RequestInit) => new Promise<Response>((resolve, reject) => {
		this.requests.push({ url, init, answer: resolve });
		init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
	}));

	async answer(response: Response): Promise<void> {
		this.requests[this.requests.length - 1].answer(response);
		await vi.advanceTimersByTimeAsync(0);
	}

	get methods(): string[] {
		return this.requests.map((request) => String(request.init.method));
	}
}

const SETTINGS: GuardSettings = readSettings(JSON.stringify(fixture.settings))!;

let server: Server;
let go: ReturnType<typeof vi.fn<(url: string) => void>>;
let watch: SessionGuardWatch;

function dialog(): HTMLDialogElement | null {
	return document.querySelector('dialog.antilia-session-guard');
}

async function pass(seconds: number): Promise<void> {
	await vi.advanceTimersByTimeAsync(seconds * 1_000);
}

beforeEach(() => {
	vi.useFakeTimers();
	server = new Server();
	go = vi.fn<(url: string) => void>();
	watch = new SessionGuardWatch(document, SETTINGS, server.ask, go);
});

afterEach(() => {
	watch.stop();
	expect(vi.getTimerCount()).toBe(0);
	vi.useRealTimers();
	document.head.replaceChildren();
	document.body.replaceChildren();
});

describe('the settings', () => {
	it('read the shared contract, and only the paths of the own site', () => {
		expect(SETTINGS).toEqual(fixture.read);
		for (const bad of fixture.refused) {
			expect(readSettings(JSON.stringify(bad))).toBeNull();
		}
		expect(readSettings('not JSON')).toBeNull();
		expect(ownPath('/\\evil.example')).toBe(false);
		expect(countDown(65)).toBe('1:05');
	});

	it('know the push of the end', () => {
		expect(isEnd('{"antiliaSession":"ended"}')).toBe(true);
		expect(isEnd('{"antiliaSession":"other"}')).toBe(false);
		expect(isEnd('antiliaSession')).toBe(false);
		expect(isEnd({ antiliaSession: 'ended' })).toBe(false);
	});
});

describe('the guard', () => {
	it('warns before the end with a count-down, and keeps the session at its button', async () => {
		watch.arm();
		await pass(239);
		expect(server.requests).toHaveLength(0);
		await pass(1);
		expect(server.methods).toEqual(['GET']);
		expect(server.requests[0].url).toBe('/app/antilia/session');
		await server.answer(json(fixture.answers.near));

		const shown = dialog()!;
		expect(shown.getAttribute('role')).toBe('alertdialog');
		expect(shown.querySelector('h2')!.textContent).toBe(SETTINGS.warning!.title);
		expect(shown.querySelector('b')).toBeNull();
		const count = shown.querySelector('.antilia-session-guard-count')!;
		expect(count.textContent).toBe('1:00');
		const button = shown.querySelector('button')!;
		expect(document.activeElement).toBe(button);
		await pass(5);
		expect(count.textContent).toBe('0:55');
		shown.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab' }));
		expect(document.activeElement).toBe(button);

		button.click();
		expect(server.methods).toEqual(['GET', 'POST']);
		await server.answer(json(fixture.answers.kept));
		expect(dialog()).toBeNull();
	});

	it('goes to the page the server names once the count-down ran out', async () => {
		watch.arm();
		await pass(240);
		await server.answer(json(fixture.answers.near));
		await pass(60 + END_MARGIN / 1_000);
		expect(server.methods).toEqual(['GET', 'GET']);
		await server.answer(json(fixture.answers.ended));
		expect(go).toHaveBeenCalledWith(fixture.answers.ended.redirect);
		expect(dialog()).toBeNull();
	});

	it('never goes to another site', async () => {
		watch.arm();
		await pass(240);
		await server.answer(json({ redirect: '//evil.example/' }));
		expect(go).not.toHaveBeenCalled();
	});

	it('keeps the session rather than warn while a hold keeps it', async () => {
		const letGo = watch.hold();
		watch.arm();
		await pass(240);
		await server.answer(json(fixture.answers.near));
		expect(dialog()).toBeNull();
		expect(server.methods).toEqual(['GET', 'POST']);
		await server.answer(json(fixture.answers.kept));
		letGo();
		letGo();
		await pass(240);
		await server.answer(json(fixture.answers.near));
		expect(dialog()).not.toBeNull();
	});

	it('goes to the end page at the push of the end', () => {
		watch.arm();
		watch.ended();
		expect(go).toHaveBeenCalledWith(SETTINGS.end);
	});

	it('asks again a minute after a failure, and no more once refused', async () => {
		watch.arm();
		await pass(240);
		await server.answer(json({}, 503));
		await pass(60);
		expect(server.requests).toHaveLength(2);
		await server.answer(json({}, 403));
		expect(vi.getTimerCount()).toBe(0);
	});
});

describe('the Wicket page', () => {
	it('starts from its meta, and holds the session while files go', async () => {
		const meta = document.createElement('meta');
		meta.name = 'antilia-session-guard';
		meta.content = JSON.stringify(fixture.settings);
		document.head.append(meta);
		const fetch = vi.spyOn(window, 'fetch')
			.mockImplementation((url, init) => server.ask(String(url), init ?? {}));
		const started = startSessionGuard(document)!;
		expect(started).not.toBeNull();
		document.dispatchEvent(new CustomEvent('antilia-upload:start', { detail: { source: 'files' } }));
		await pass(240);
		await server.answer(json(fixture.answers.near));
		expect(server.methods).toEqual(['GET', 'POST']);
		await server.answer(json(fixture.answers.kept));
		document.dispatchEvent(new CustomEvent('antilia-upload:end', { detail: { source: 'files' } }));
		started.stop();
		fetch.mockRestore();
		expect(startSessionGuard(document.implementation.createHTMLDocument())).toBeNull();
	});
});
