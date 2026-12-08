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

import { afterEach, describe, expect, it, vi } from 'vitest';

import { type Adapter, type Call, type CallPhase, noServer, type Unsubscribe } from '../src/adapter.js';
import { BUSY_CALL, isButtonBusy, MAX_ID, setButtonBusy, startButtons } from '../src/button.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startButtons as exported } from '../src/index.js';
import button from '../contract/button.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/button/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = button as unknown as Contract;

/** An adapter that records the functions registered with it and the listeners of calls, and plays both. */
function server() {
	const registered = new Map<string, (args: unknown) => void>();
	const calls: Array<(call: Call, phase: CallPhase) => void> = [];
	const stopped: string[] = [];
	const adapter: Adapter = {
		...noServer,
		register: vi.fn((name: string, fn: (args: unknown) => void) => {
			registered.set(name, fn);
			return () => {
				stopped.push(name);
				registered.delete(name);
			};
		}),
		onCall: vi.fn((listener: (call: Call, phase: CallPhase) => void) => {
			calls.push(listener);
			return () => {
				stopped.push('onCall');
			};
		})
	};
	const answer = (args: unknown): void => registered.get(BUSY_CALL)?.(args);
	const call = (element: Element, phase: CallPhase, made: Call = { element, event: 'click', fields: {} }): Call => {
		calls.forEach((listener) => listener(made, phase));
		return made;
	};
	return { adapter, answer, call, stopped };
}

let stop: Unsubscribe | undefined;

/** Puts the fixture into the page and starts the buttons with the adapter. */
function page(name: string, adapter: Adapter = noServer): HTMLElement {
	document.body.innerHTML = FIXTURES[`../contract/button/${name}`];
	stop = startButtons(adapter);
	return document.querySelector<HTMLElement>('.ant-button')!;
}

afterEach(() => {
	stop?.();
	stop = undefined;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('the buttons', () => {
	it('are started from the package, once for a document', () => {
		expect(exported).toBe(startButtons);
		const { adapter } = server();
		stop = startButtons(adapter);
		expect(startButtons(adapter)).toBe(stop);
		expect(adapter.register).toHaveBeenCalledTimes(1);
	});

	it('keep a button of data-antilia-busy="call" busy from its first call\'s start to its last one\'s end', () => {
		const { adapter, call } = server();
		const calling = page('calling.html', adapter);

		const first = call(calling, 'start');
		expect(checkFixture(CONTRACT, 'busy', document.body.innerHTML)).toEqual([]);
		const second = call(calling, 'start');
		call(calling, 'success', first);
		call(calling, 'done', first);
		expect(isButtonBusy(calling)).toBe(true);
		call(calling, 'done', second);

		expect(isButtonBusy(calling)).toBe(false);
		expect(checkFixture(CONTRACT, 'calling', document.body.innerHTML)).toEqual([]);
	});

	it('leave a button without data-antilia-busy as it is while it calls', () => {
		const { adapter, call } = server();
		const text = page('text.html', adapter);

		call(text, 'start');

		expect(isButtonBusy(text)).toBe(false);
		expect(checkFixture(CONTRACT, 'text', document.body.innerHTML)).toEqual([]);
	});

	it('ignore clicks while busy, and take them again once done', () => {
		const calling = page('calling.html');
		const clicked = vi.fn();
		calling.addEventListener('click', clicked);

		setButtonBusy(calling, true);
		const stopped = !calling.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
		calling.querySelector('.ant-button__label')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
		expect(stopped).toBe(true);
		expect(clicked).not.toHaveBeenCalled();

		setButtonBusy(calling, false);
		calling.click();
		expect(clicked).toHaveBeenCalledTimes(1);
	});

	it('mark the button of an answer\'s id busy, then done', () => {
		const { adapter, answer } = server();
		const text = page('text.html', adapter);
		text.id = 'save';

		answer({ id: 'save', busy: true });
		expect(text.getAttribute('aria-busy')).toBe('true');
		expect(isButtonBusy(text)).toBe(true);
		answer({ id: 'save', busy: false });

		expect(text.hasAttribute('aria-busy')).toBe(false);
		expect(isButtonBusy(text)).toBe(false);
	});

	it('mark nothing for an answer of no button, a long id or a busy that is no boolean', () => {
		const { adapter, answer } = server();
		const text = page('text.html', adapter);
		const label = text.querySelector('.ant-button__label')!;
		label.id = 'label';
		text.id = 'b'.repeat(MAX_ID + 1);

		answer({ id: 'label', busy: true });
		answer({ id: text.id, busy: true });
		text.id = 'save';
		answer({ id: 'save', busy: 'true' });
		answer(null);
		answer('save');

		expect(isButtonBusy(label)).toBe(false);
		expect(isButtonBusy(text)).toBe(false);
	});

	it('stop listening once stopped', () => {
		const { adapter, stopped } = server();
		const calling = page('calling.html', adapter);
		stop?.();
		stop = undefined;
		const clicked = vi.fn();
		calling.addEventListener('click', clicked);

		setButtonBusy(calling, true);
		calling.click();

		expect(clicked).toHaveBeenCalledTimes(1);
		expect(stopped).toEqual([BUSY_CALL, 'onCall']);
	});
});
