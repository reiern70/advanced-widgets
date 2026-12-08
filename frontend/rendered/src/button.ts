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

/* The buttons whose markup a server writes (contract/button.json): a busy one ignores clicks. */

import type { Adapter, Call, CallPhase, Unsubscribe } from './adapter.js';

/** The class of a busy button. */
export const BUSY_CLASS = 'ant-button--busy';

/** The attribute of a button busy while its calls run, of the value "call". */
export const BUSY_ON = 'data-antilia-busy';

/** The name of the function an answer calls to mark a button busy or done, its fields id and busy. */
export const BUSY_CALL = 'antilia.button.busy';

/** The longest id an answer names, in characters. */
export const MAX_ID = 256;

/** The calls each button waits for. */
const running = new WeakMap<Element, number>();

/** The documents started, with what stops each. */
const started = new WeakMap<Document, Unsubscribe>();

/** Marks the button busy, or done. */
export function setButtonBusy(button: Element | null | undefined, busy: boolean): void {
	if (!button) {
		return;
	}
	button.classList.toggle(BUSY_CLASS, busy);
	if (busy) {
		button.setAttribute('aria-busy', 'true');
	} else {
		button.removeAttribute('aria-busy');
	}
}

/** @returns whether the button is busy */
export function isButtonBusy(button: Element | null | undefined): boolean {
	return !!button?.classList.contains(BUSY_CLASS);
}

/** Stops a click on a busy button before its listeners hear it. */
function guard(event: Event): void {
	const target = event.target instanceof Element ? event.target : null;
	if (isButtonBusy(target?.closest(`.${BUSY_CLASS}`))) {
		event.preventDefault();
		event.stopImmediatePropagation();
	}
}

/** Marks the button of an answer's id busy or done. */
function busySent(page: Document, sent: unknown): void {
	const { id, busy } = (typeof sent === 'object' && sent !== null ? sent : {}) as { id?: unknown; busy?: unknown };
	if (typeof id !== 'string' || id === '' || id.length > MAX_ID || typeof busy !== 'boolean') {
		return;
	}
	const button = page.getElementById(id);
	if (button?.classList.contains('ant-button')) {
		setButtonBusy(button, busy);
	}
}

/** Keeps a button of BUSY_ON busy from the start of its first call to the end of its last. */
function onCall(call: Call, phase: CallPhase): void {
	const button = call.element;
	if (button.getAttribute(BUSY_ON) !== 'call' || phase === 'success') {
		return;
	}
	const calls = Math.max(0, (running.get(button) ?? 0) + (phase === 'start' ? 1 : -1));
	if (calls === 0) {
		running.delete(button);
	} else {
		running.set(button, calls);
	}
	setButtonBusy(button, calls > 0);
}

/**
 * Starts the buttons of the document; once for a document.
 *
 * @param adapter the server's, which tells of the calls and calls BUSY_CALL
 * @param page the document
 * @returns stops them
 */
export function startButtons(adapter: Adapter, page: Document = document): Unsubscribe {
	const before = started.get(page);
	if (before) {
		return before;
	}
	page.addEventListener('click', guard, true);
	const unsubscribe = [adapter.register(BUSY_CALL, (sent) => busySent(page, sent)), adapter.onCall(onCall)];
	const stop = (): void => {
		if (started.get(page) === stop) {
			started.delete(page);
			page.removeEventListener('click', guard, true);
			unsubscribe.forEach((each) => each());
		}
	};
	started.set(page, stop);
	return stop;
}
