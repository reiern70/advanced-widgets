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

import { describe, expect, test, vi } from 'vitest';

import { bailsHost, type BailsApi } from '../../src/bails/host.js';

describe('the host of @antilia/core in a Bails page', () => {
	test('listens to the client and logs errors', () => {
		const stop = vi.fn();
		const bails: BailsApi = {
			fire: vi.fn(() => true),
			register: vi.fn(),
			onNodeAdded: vi.fn(() => stop),
			onNodeRemoving: vi.fn(() => stop),
			onMessage: vi.fn(() => stop)
		};
		const log = { error: vi.fn() };
		const host = bailsHost(bails, log);
		const listener = () => undefined;

		expect(host.onNodeAdded(listener)).toBe(stop);
		expect(host.onNodeRemoving(listener)).toBe(stop);
		expect(host.onMessage(listener)).toBe(stop);
		host.log.error('broken', 42);

		expect(bails.onNodeAdded).toHaveBeenCalledWith(listener);
		expect(bails.onNodeRemoving).toHaveBeenCalledWith(listener);
		expect(bails.onMessage).toHaveBeenCalledWith(listener);
		expect(log.error).toHaveBeenCalledWith('broken', 42);
	});
});
