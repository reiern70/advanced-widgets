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

type Subscriber = (event: unknown, ...payload: unknown[]) => void;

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

/** A notification as the template or the server writes it. */
function notification(type: string, title: string, body: string, attributes = '', button = 'button'): string {
	return `<div class="antilia-notification antilia-notification-${type}" role="status" data-type="${type}" ` +
		`data-timeout="0"${attributes}><div class="antilia-notification-header"><span class="antilia-notification-title"` +
		`>${title}</span><button type="${button}" class="antilia-notification-close">×</button></div>` +
		`<div class="antilia-notification-body">${body}</div><div class="antilia-notification-countdown" hidden=""></div>` +
		'</div>';
}

/** The notifications as Notifications writes them, one written. */
const MARKUP = '<div id="notifications"><div class="antilia-notifications" data-antilia-notifications="top-right">' +
	'<section class="antilia-notifications-stack" aria-live="polite" data-antilia-notifications-live=""></section>' +
	'<form method="post"><section class="antilia-notifications-stack" data-antilia-notifications-incoming="">' +
	notification('success', 'Saved', 'Written', ' id="notifications~1" aria-labelledby="notifications~1-title"',
		'submit') + '</section></form>' +
	['success', 'info', 'warning', 'error']
		.map((type) => `<template data-antilia-notification="${type}">${notification(type, type, '')}</template>`)
		.join('') + '</div></div>';

const events = wicketEvent();

type Notifications = {
	attach(id: string, options: unknown): void;
	show(id: string, notification: unknown): unknown;
	closeAll(id: string): void;
	of(id: string): unknown;
	detach(id: string): void;
};

/** The texts of the bodies of the notifications shown and not leaving. */
function shown(): string[] {
	return Array.from(document.querySelectorAll(
		'[data-antilia-notifications-live] > .antilia-notification:not(.antilia-notification-leaving)'))
		.map((element) => element.querySelector('.antilia-notification-body')?.textContent ?? '');
}

/** Lets the calls' notifications show. */
async function settled(): Promise<void> {
	for (let i = 0; i < 3; i++) {
		await Promise.resolve();
	}
}

beforeAll(() => {
	window.Wicket = { Event: events };
	document.body.innerHTML = MARKUP;
});

afterAll(() => {
	Reflect.deleteProperty(document, 'readyState');
	delete window.Wicket;
	document.body.innerHTML = '';
});

describe('antilia-notifications.js', () => {
	it('starts the notifications of @antilia/rendered with the Wicket adapter once the document is ready', async () => {
		Object.defineProperty(document, 'readyState', { value: 'loading', configurable: true });
		await import('../src/wicket/notifications.js');
		expect(shown()).toEqual([]);

		document.dispatchEvent(new Event('DOMContentLoaded'));
		expect(shown()).toEqual(['Written']);
		expect(document.querySelector('[data-antilia-notifications-live] button')!.getAttribute('type')).toBe('button');
		expect(events.topics.get('/dom/node/added')).toHaveLength(1);
		expect(events.topics.get('/dom/node/removing')).toHaveLength(1);
	});

	it('shows the notification a call sends, and through Wicket.Notifications.show, which is that call', async () => {
		events.publish('/antilia/call/antilia.notifications.show', { type: 'info', body: 'Called' });
		await settled();
		expect(shown()).toEqual(['Called', 'Written']);

		const notifications = window.Wicket!.Notifications as Notifications;
		expect(notifications.show('notifications', { type: 'warning', title: 'T', body: '<b>Shown</b>', html: true,
			position: 'bottom-left' })).toBeUndefined();
		await settled();
		expect(shown()).toEqual(['<b>Shown</b>', 'Called', 'Written']);
		notifications.show('notifications', null);
		await settled();
		expect(shown()).toHaveLength(3);
	});

	it('closes all by a call, and through Wicket.Notifications.closeAll, which is that call', async () => {
		events.publish('/antilia/call/antilia.notifications.close-all', {});
		expect(shown()).toEqual([]);

		events.publish('/antilia/call/antilia.notifications.show', { body: 'Again' });
		await settled();
		expect(shown()).toEqual(['Again']);
		(window.Wicket!.Notifications as Notifications).closeAll('notifications');
		expect(shown()).toEqual([]);
	});

	it('keeps attach, of and detach, which do nothing', () => {
		const notifications = window.Wicket!.Notifications as Notifications;
		notifications.attach('notifications', { position: 'top-left' });
		expect(notifications.of('notifications')).toBeUndefined();
		notifications.detach('notifications');
		expect(document.querySelector('[data-antilia-notifications]')!.getAttribute('data-antilia-notifications'))
			.toBe('top-right');
	});

	it('starts once, however often the script runs', async () => {
		const notifications = window.Wicket!.Notifications;
		vi.resetModules();
		Object.defineProperty(document, 'readyState', { value: 'complete', configurable: true });
		await import('../src/wicket/notifications.js');
		expect(window.Wicket!.Notifications).toBe(notifications);
		expect(events.topics.get('/dom/node/added')).toHaveLength(1);
		expect(events.topics.get('/antilia/call/antilia.notifications.show')).toHaveLength(1);
		expect(events.topics.get('/antilia/call/antilia.notifications.close-all')).toHaveLength(1);
	});
});
