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

import { type Adapter, noServer, type Unsubscribe } from '../src/adapter.js';
import { EXPANDED, startCollapsibles, TOGGLE } from '../src/collapsible.js';
import { checkFixture, type Contract } from '../src/contract.js';
import { startCollapsibles as exported } from '../src/index.js';
import collapsible from '../contract/collapsible.json';

/** The fixtures, by their names. */
const FIXTURES = import.meta.glob<string>('../contract/collapsible/*.html', { query: '?raw', import: 'default', eager: true });

/** The contract. */
const CONTRACT = collapsible as unknown as Contract;

let stop: Unsubscribe | undefined;

/** An adapter that takes the events, or not. */
function server(takes = true): Adapter {
	return { ...noServer, fire: vi.fn(() => takes) };
}

/** Puts the fixture into the page, starts the panels with the adapter and gives the <details>. */
function page(name: string, adapter: Adapter): HTMLDetailsElement {
	document.body.innerHTML = FIXTURES[`../contract/collapsible/${name}`];
	stop = startCollapsibles(adapter);
	return document.querySelector<HTMLDetailsElement>('details')!;
}

/** Opens or closes the <details> as the user does, and has it fire toggle. */
function toggle(details: HTMLDetailsElement, open: boolean): void {
	details.open = open;
	details.dispatchEvent(new Event(TOGGLE));
}

afterEach(() => {
	stop?.();
	stop = undefined;
	document.body.innerHTML = '';
});

describe('the collapsible panels', () => {
	it('are started from the package, once for a document', () => {
		expect(exported).toBe(startCollapsibles);
		stop = startCollapsibles(noServer);
		expect(startCollapsibles(noServer)).toBe(stop);
	});

	it('report a toggle of one the server remembers, which then holds the state the server knows', () => {
		const adapter = server();
		const details = page('remembered.html', adapter);

		toggle(details, true);
		expect(adapter.fire).toHaveBeenCalledExactlyOnceWith(details, TOGGLE, { open: true });
		expect(details.getAttribute(EXPANDED)).toBe('true');
		expect(checkFixture(CONTRACT, 'remembered-open', document.body.innerHTML)).toEqual([]);

		toggle(details, false);
		expect(adapter.fire).toHaveBeenLastCalledWith(details, TOGGLE, { open: false });
		expect(checkFixture(CONTRACT, 'remembered', document.body.innerHTML)).toEqual([]);
	});

	it('leave out the toggle of a state the server knows, as of a <details open> put into the page', () => {
		const adapter = server();
		const details = page('remembered-open.html', adapter);

		details.dispatchEvent(new Event(TOGGLE));
		expect(adapter.fire).not.toHaveBeenCalled();
	});

	it('report nothing of one the server does not remember, nor of other <details>', () => {
		const adapter = server();
		toggle(page('expanded.html', adapter), false);
		const other = document.body.appendChild(document.createElement('details'));
		other.setAttribute(EXPANDED, 'false');
		toggle(other, true);

		expect(adapter.fire).not.toHaveBeenCalled();
	});

	it('keep the state the server knows while no server takes the toggle', () => {
		const details = page('remembered.html', server(false));

		toggle(details, true);
		expect(details.getAttribute(EXPANDED)).toBe('false');
	});

	it('stop reporting once stopped', () => {
		const adapter = server();
		const details = page('remembered.html', adapter);
		stop?.();

		toggle(details, true);
		expect(adapter.fire).not.toHaveBeenCalled();
	});
});
