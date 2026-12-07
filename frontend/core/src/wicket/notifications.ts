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
 * antilia-notifications.js: the notifications of @antilia/rendered on the markup Notifications of ui-components writes,
 * started with the Wicket adapter once the document is ready; and Wicket.Notifications, deprecated, whose show and
 * closeAll are the calls Notifications.show and closeAll make in an Ajax answer.
 */

import { WICKET_CALL_TOPIC, wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { CLOSE_ALL, SHOW, startNotifications } from '@antilia/rendered/notifications';

import { wicket } from './host.js';

type Publish = (topic: string, ...payload: unknown[]) => void;

/** Publishes the call of the name, as an Ajax answer does. */
function call(name: string, payload: unknown): void {
	(wicket().Event as { publish?: Publish } | undefined)?.publish?.(WICKET_CALL_TOPIC + name, payload);
}

const Wicket = wicket();
if (Wicket.Notifications === undefined) {
	Wicket.Notifications = {
		/** @deprecated Notifications writes its markup, which the notifications start on. */
		attach(): void {},

		/**
		 * @deprecated Notifications.show(notification) on the server; shows a notification of its type, title, body and
		 *             timeout, in the notifications of the page, the element aside.
		 */
		show(_id: string, notification: unknown): undefined {
			const { type, title, body, timeout } = (typeof notification === 'object' && notification !== null
				? notification : {}) as Record<string, unknown>;
			call(SHOW, { type, title, body, timeout });
			return undefined;
		},

		/** @deprecated Notifications.closeAll() on the server; closes every notification of the page. */
		closeAll(): void {
			call(CLOSE_ALL, {});
		},

		/** @deprecated the notifications have no object of their own. */
		of(): undefined {
			return undefined;
		},

		/** @deprecated the notifications of an element go with it. */
		detach(): void {}
	};
	const start = (): void => {
		startNotifications(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
