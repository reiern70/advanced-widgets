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

import { ANSWER_MOST, type Call, type CallPhase } from '../src/adapter.js';
import { WICKET_CALL_TOPIC, WICKET_PUSH_TOPIC, wicketAdapter, type WicketCallAttributes, type WicketGlobal }
	from '../src/adapters/wicket.js';

type Subscriber = (event: unknown, payload: unknown) => void;

/** A fake of the page's Wicket, which records the calls it makes and the topics it publishes. */
function fake(topics: Record<string, string> | undefined = { AJAX_CALL_INIT: '/ajax/call/init',
	DOM_NODE_ADDED: '/dom/node/added' }) {
	const calls: WicketCallAttributes[] = [];
	const published: Array<[string, unknown]> = [];
	const subscribers = new Map<string, Subscriber[]>();
	const wicket = {
		Ajax: {
			Call: class {
				ajax(attributes: WicketCallAttributes) {
					calls.push(attributes);
				}
			}
		},
		Event: {
			subscribe: (topic: string, subscriber: Subscriber) => {
				subscribers.set(topic, [...(subscribers.get(topic) ?? []), subscriber]);
			},
			unsubscribe: (topic: string, subscriber: Subscriber) => {
				subscribers.set(topic, (subscribers.get(topic) ?? []).filter((each) => each !== subscriber));
			},
			publish: (topic: string, payload: unknown) => {
				published.push([topic, payload]);
				(subscribers.get(topic) ?? []).forEach((each) => each({ type: topic }, payload));
			},
			Topic: topics
		}
	} satisfies WicketGlobal;
	/** Publishes the topic as Wicket does: its event, then what it publishes. */
	const publish = (topic: string, payload: unknown) =>
		(subscribers.get(topic) ?? []).forEach((each) => each({ type: topic }, payload));
	return { wicket, calls, published, subscribers, publish };
}

afterEach(() => {
	document.body.innerHTML = '';
	delete (window as { Wicket?: WicketGlobal }).Wicket;
});

describe('the adapter of a page Wicket wrote', () => {
	it('posts an event to the callback URL the element routes it to, with its fields', () => {
		const { wicket, calls, published } = fake();
		document.body.innerHTML = '<div id="dialog1" data-antilia-on-close="./page?1-1.0-dialog"><button id="b"></button></div>';

		expect(wicketAdapter(() => wicket).fire(document.getElementById('b')!, 'close', { reason: 'escape', n: [1, 2] }))
			.toBe(true);

		const sent = { u: './page?1-1.0-dialog', m: 'POST', e: 'close', c: 'dialog1', ep: [{ name: 'reason', value: 'escape' },
			{ name: 'n', value: '1' }, { name: 'n', value: '2' }] };
		expect(calls).toEqual([sent]);
		expect(published).toEqual([['/ajax/call/init', sent]]);
	});

	it('sends no component of a routing element without an id, and publishes the start of the call by its name', () => {
		const { wicket, calls, published } = fake({ AJAX_CALL_INIT: '/own/init' });
		document.body.innerHTML = '<button data-antilia-on-select="http://localhost:3000/page?1-1.0-tabs"></button>';

		expect(wicketAdapter(() => wicket).fire(document.querySelector('button')!, 'select')).toBe(true);
		expect(calls).toEqual([{ u: 'http://localhost:3000/page?1-1.0-tabs', m: 'POST', e: 'select', ep: [] }]);
		expect(published.map(([topic]) => topic)).toEqual(['/own/init']);
	});

	it('fires nothing the element does not route, nor without Wicket\'s Ajax', () => {
		const { wicket, calls } = fake();
		document.body.innerHTML = '<button id="b" data-antilia-on-close="./page?1-1.0-b"></button>';
		const button = document.getElementById('b')!;

		expect(wicketAdapter(() => wicket).fire(button, 'select')).toBe(false);
		expect(wicketAdapter(() => wicket).fire(button, 'close]')).toBe(false);
		expect(wicketAdapter(() => undefined).fire(button, 'close')).toBe(false);
		expect(wicketAdapter(() => ({ Event: wicket.Event })).fire(button, 'close')).toBe(false);
		expect(calls).toEqual([]);
	});

	it('refuses a URL of another origin or that is no http(s)', () => {
		const { wicket, calls } = fake();
		for (const url of ['https://other.example/page', '//other.example/page', 'javascript:alert(1)',
			' JavaScript:alert(1)', 'data:text/html,x', 'https://localhost:3000/page', 'http://localhost:3001/page', '',
			'   ', 'http://[x']) {
			document.body.innerHTML = '<button id="b"></button>';
			document.getElementById('b')!.setAttribute('data-antilia-on-close', url);

			expect(wicketAdapter(() => wicket).fire(document.getElementById('b')!, 'close'), url).toBe(false);
		}
		expect(calls).toEqual([]);
	});

	it('finds the page\'s Wicket when it fires', () => {
		const { wicket, calls } = fake();
		document.body.innerHTML = '<button id="b" data-antilia-on-close="./page?1-1.0-b"></button>';
		const adapter = wicketAdapter();

		expect(adapter.fire(document.getElementById('b')!, 'close')).toBe(false);
		(window as { Wicket?: WicketGlobal }).Wicket = wicket;
		expect(adapter.fire(document.getElementById('b')!, 'close')).toBe(true);
		expect(calls).toHaveLength(1);
	});

	it('tells of the elements Wicket\'s Ajax puts into the page, until told to stop', () => {
		const { wicket, subscribers } = fake();
		const listener = vi.fn();
		const added = document.createElement('div');

		const stop = wicketAdapter(() => wicket).onNodeAdded(listener);
		subscribers.get('/dom/node/added')!.forEach((each) => each({}, added));
		subscribers.get('/dom/node/added')!.forEach((each) => each({}, 'no element'));
		stop();

		expect(listener).toHaveBeenCalledOnce();
		expect(listener).toHaveBeenCalledWith(added);
		expect(subscribers.get('/dom/node/added')).toEqual([]);
	});

	it('listens to the topic by its own name when Wicket names none, and to nothing without Wicket\'s events', () => {
		const { wicket, subscribers } = fake(undefined);

		wicketAdapter(() => wicket).onNodeAdded(vi.fn());

		expect(subscribers.get('/dom/node/added')).toHaveLength(1);
		expect(() => wicketAdapter(() => ({})).onNodeAdded(vi.fn())()).not.toThrow();
	});

	it('tells whether the element itself sends the event to a callback of the page, with Wicket\'s Ajax', () => {
		const { wicket } = fake();
		document.body.innerHTML = '<a id="a" href="/x" data-antilia-on-select="./page?1-1.0-t"><b id="b"></b></a>' +
			'<a id="far" data-antilia-on-select="https://other.example/page"></a>';
		const link = document.getElementById('a')!;

		expect(wicketAdapter(() => wicket).takes(link, 'select')).toBe(true);
		expect(wicketAdapter(() => wicket).takes(document.getElementById('b')!, 'select')).toBe(false);
		expect(wicketAdapter(() => wicket).takes(link, 'close')).toBe(false);
		expect(wicketAdapter(() => wicket).takes(document.getElementById('far')!, 'select')).toBe(false);
		expect(wicketAdapter(() => ({ Event: wicket.Event })).takes(link, 'select')).toBe(false);
		expect(wicketAdapter(() => undefined).takes(link, 'select')).toBe(false);
	});

	it('tells of the elements Wicket\'s Ajax takes out of the page, until told to stop', () => {
		const { wicket, subscribers, publish } = fake({ DOM_NODE_REMOVING: '/own/removing' });
		const listener = vi.fn();
		const gone = document.createElement('div');

		const stop = wicketAdapter(() => wicket).onNodeRemoving(listener);
		publish('/own/removing', gone);
		publish('/own/removing', 'no element');
		stop();

		expect(listener).toHaveBeenCalledOnce();
		expect(listener).toHaveBeenCalledWith(gone);
		expect(subscribers.get('/own/removing')).toEqual([]);
		expect(() => wicketAdapter(() => undefined).onNodeRemoving(listener)()).not.toThrow();
	});

	it('tells of each moment of a call it fires, with the same call', () => {
		const { wicket, calls, publish } = fake();
		document.body.innerHTML = '<div id="tabs1" data-antilia-on-select="./page?1-1.0-tabs"><a id="t"></a></div>';
		const heard: Array<[Call, CallPhase]> = [];
		const adapter = wicketAdapter(() => wicket);
		const stop = adapter.onCall((call, phase) => heard.push([call, phase]));

		adapter.fire(document.getElementById('t')!, 'select', { tab: 2 });
		publish('/ajax/call/success', calls[0]);
		publish('/ajax/call/done', calls[0]);

		expect(heard.map(([, phase]) => phase)).toEqual(['start', 'success', 'done']);
		const [[call]] = heard;
		expect(call).toEqual({ element: document.getElementById('tabs1'), event: 'select', fields: { tab: '2' } });
		expect(heard.every(([each]) => each === call)).toBe(true);
		stop();
		publish('/ajax/call/done', calls[0]);
		expect(heard).toHaveLength(3);
	});

	it('tells of the calls Wicket makes itself: the element by its id, the event of the browser or the attributes', () => {
		const { wicket, publish } = fake({ AJAX_CALL_INIT: '/own/init', AJAX_CALL_SUCCESS: '/own/success',
			AJAX_CALL_DONE: '/own/done' });
		document.body.innerHTML = '<select id="s1"></select>';
		const select = document.getElementById('s1')!;
		const listener = vi.fn();
		wicketAdapter(() => wicket).onCall(listener);

		publish('/own/init', { c: 's1', e: ['click', 'change'], event: { type: 'change' }, ep: { v: 'a' } });
		publish('/own/success', { c: 's1', e: ['blur', 'change'], ep: [{ name: 'v', value: 'b' }] });
		publish('/own/done', { c: 's1', e: 'keyup' });
		publish('/own/done', { c: 's1', e: 'keyup', event: { type: '' } });
		for (const ignored of [{ c: 'gone', e: 'click' }, { c: '', e: 'click' }, { e: 'click' }, { c: 's1' },
			{ c: 's1', e: '' }, { c: 's1', e: [1] }, null]) {
			publish('/own/done', ignored);
		}

		expect(listener.mock.calls).toEqual([
			[{ element: select, event: 'change', fields: { v: 'a' } }, 'start'],
			[{ element: select, event: 'blur', fields: { v: 'b' } }, 'success'],
			[{ element: select, event: 'keyup', fields: {} }, 'done'],
			[{ element: select, event: 'keyup', fields: {} }, 'done']
		]);
	});

	it('listens to no call without Wicket\'s events', () => {
		expect(() => wicketAdapter(() => undefined).onCall(vi.fn())()).not.toThrow();
		expect(() => wicketAdapter(() => ({ Event: {} })).onCall(vi.fn())()).not.toThrow();
	});

	it('registers a function an answer calls through its topic, with its argument, until told to stop', () => {
		const { wicket, subscribers, publish } = fake();
		const fn = vi.fn();
		const adapter = wicketAdapter(() => wicket);

		const stop = adapter.register('antilia.notifications.show', fn);
		publish(`${WICKET_CALL_TOPIC}antilia.notifications.show`, { type: 'info' });
		expect(fn).toHaveBeenCalledWith({ type: 'info' });
		expect(() => adapter.register('antilia.notifications.show', vi.fn())).toThrow('registered as ' +
			'"antilia.notifications.show" already');

		stop();
		stop();
		expect(subscribers.get('/antilia/call/antilia.notifications.show')).toEqual([]);
		const again = vi.fn();
		adapter.register('antilia.notifications.show', again)();
	});

	it('hands a message the web socket pushes to the function registered as its call, as an answer does', () => {
		const { wicket, subscribers, publish } = fake();
		const rows = vi.fn();
		const other = vi.fn();
		const adapter = wicketAdapter(() => wicket);
		const stopRows = adapter.register('antilia-table-rows', rows);
		const stopOther = adapter.register('antilia.other', other);

		publish(WICKET_PUSH_TOPIC, JSON.stringify({ call: 'antilia-table-rows', args: { id: 'people' } }));
		expect(rows).toHaveBeenCalledWith({ id: 'people' });

		for (const message of [JSON.stringify({ call: 'antilia-unknown', args: {} }),
			JSON.stringify({ call: 'Antilia/rows', args: {} }), JSON.stringify({ tableId: 'people', typeId: 'refresh' }),
			'{"call":', ' {"call":"antilia-table-rows","args":{}}', { call: 'antilia-table-rows', args: {} },
			`{"call":"antilia-table-rows","args":"${'x'.repeat(ANSWER_MOST)}"}`]) {
			publish(WICKET_PUSH_TOPIC, message);
		}
		expect(rows).toHaveBeenCalledTimes(1);
		expect(other).not.toHaveBeenCalled();

		stopRows();
		publish(WICKET_PUSH_TOPIC, JSON.stringify({ call: 'antilia-table-rows', args: {} }));
		expect(rows).toHaveBeenCalledTimes(1);
		expect(subscribers.get(WICKET_PUSH_TOPIC)).toHaveLength(1);
		stopOther();
		expect(subscribers.get(WICKET_PUSH_TOPIC)).toEqual([]);
	});

	it('refuses a name an answer could not call, and registers nothing without Wicket\'s events', () => {
		const { wicket, subscribers } = fake();

		expect(() => wicketAdapter(() => wicket).register('a/b', vi.fn())).toThrow(TypeError);
		expect(subscribers.size).toBe(0);
		expect(() => wicketAdapter(() => undefined).register('antilia.x', vi.fn())()).not.toThrow();
		expect(() => wicketAdapter(() => ({ Event: {} })).register('antilia.x', vi.fn())()).not.toThrow();
	});

	it('makes the URL of a module\'s own request with its fields, of the page\'s origin only', () => {
		const adapter = wicketAdapter(() => undefined);

		expect(adapter.resourceUrl('./page?1-1.0-c-choices', { term: 'a b' })).toBe('./page?1-1.0-c-choices&term=a%20b');
		expect(adapter.resourceUrl('/choices')).toBe('/choices');
		for (const url of ['https://other.example/choices', 'javascript:alert(1)', '']) {
			expect(adapter.resourceUrl(url, { term: 'a' }), url).toBeNull();
		}
	});

	it('has no request token, and no headers for a module\'s own requests', () => {
		expect(wicketAdapter().token()).toBeNull();
		expect(wicketAdapter().headers()).toEqual({});
		expect(Object.isFrozen(wicketAdapter().headers())).toBe(true);
		expect(wicketAdapter().name).toBe('wicket');
	});
});
