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

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import scrolled from '@antilia/rendered/contract/data-table/scrolled.html?raw';

type Subscriber = (event: unknown, ...payload: unknown[]) => void;

interface Options {
	proportions?: number[];
	measure?: (cells: Element[]) => number[];
}

/** Wicket.Event as Wicket's Ajax has it: each subscriber gets an event of the topic, then what was published. */
function wicketEvent() {
	const topics = new Map<string, Subscriber[]>();
	return {
		subscribe(topic: string, subscriber: Subscriber): void {
			topics.set(topic, [...(topics.get(topic) ?? []), subscriber]);
		},
		unsubscribe(topic: string, subscriber: Subscriber): void {
			topics.set(topic, (topics.get(topic) ?? []).filter((each) => each !== subscriber));
		},
		publish(topic: string, ...payload: unknown[]): void {
			(topics.get(topic) ?? []).forEach((subscriber) => subscriber({ type: topic }, ...payload));
		},
		topics
	};
}

const events = wicketEvent();
const attach = vi.fn();
const resizable = {
	instances: {} as Record<string, { adjustToParent: boolean }>,
	tableOptions: {} as Record<string, Options>
};

/** @returns the header cells of the table of the id */
function headers(id: string): HTMLTableCellElement[] {
	return Array.from(document.querySelectorAll<HTMLTableCellElement>(`#${id} tr.ant-data-table-headers > th`));
}

beforeAll(() => {
	window.Wicket = { Event: events, Scrollbar: { attach }, ResizableColumns: resizable };
	document.body.innerHTML = scrolled;
	resizable.tableOptions.people = { proportions: [1, 2, 1, 1] };
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	vi.restoreAllMocks();
	document.body.innerHTML = '';
});

describe('antilia-data-table.js', () => {
	it('starts the data tables of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/rendered-data-table.js');
		const body = document.querySelector<HTMLElement>('#people .ant-data-table-body')!;
		expect(body.style.height).toBe('');
		expect(attach).not.toHaveBeenCalled();

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(body.style.height).toBe('320px');
		expect(attach).toHaveBeenCalledWith(body, { axis: 'y' });
		expect(events.topics.get('/dom/node/added')!.length).toBeGreaterThan(0);
	});

	it('has the resizable columns of a table with a body of a height measured by the rows too', () => {
		const options = resizable.tableOptions.people;
		expect(options.proportions).toEqual([1, 2, 1, 1]);

		const cells = headers('people');
		expect(options.measure!(cells)).toHaveLength(cells.length);
		resizable.instances.people = { adjustToParent: true };
		expect(options.measure!(cells.slice(1))).toHaveLength(cells.length - 1);
		expect(document.querySelector('#people table.ant-data-table-rows > thead')).toBeNull();
	});

	it('gives the body of a table an Ajax update brings its scroll bars and measure', () => {
		const wrapper = document.createElement('div');
		wrapper.innerHTML = scrolled.replace('id="people"', 'id="others"');
		const table = wrapper.firstElementChild!;
		document.body.append(table);

		events.publish('/dom/node/added', table);
		expect(attach).toHaveBeenLastCalledWith(table.querySelector('.ant-data-table-body'), { axis: 'y' });
		expect(resizable.tableOptions.others.measure).toBeTypeOf('function');

		const body = document.createElement('div');
		body.className = 'ant-data-table-body';
		table.querySelector('.ant-data-table-body')!.replaceWith(body);
		events.publish('/dom/node/added', body);
		expect(attach).toHaveBeenLastCalledWith(body, { axis: 'y' });
	});

	it('needs neither scroll bars nor resizable columns, nor a table of an id', () => {
		const page = window.Wicket!;
		window.Wicket = { Event: events };
		const wrapper = document.createElement('div');
		wrapper.innerHTML = scrolled.replace(' id="people"', '');
		const table = wrapper.firstElementChild!;
		document.body.append(table);
		const calls = attach.mock.calls.length;

		events.publish('/dom/node/added', table);
		expect(attach.mock.calls).toHaveLength(calls);
		window.Wicket = { Event: events, ResizableColumns: resizable };
		events.publish('/dom/node/added', table);
		expect(Object.keys(resizable.tableOptions)).toEqual(['people', 'others']);
		window.Wicket = page;
	});

	it('starts once, however often the script runs', async () => {
		const subscribed = events.topics.get('/dom/node/added')!.length;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/rendered-data-table.js');
		expect(events.topics.get('/dom/node/added')).toHaveLength(subscribed);
	});
});
