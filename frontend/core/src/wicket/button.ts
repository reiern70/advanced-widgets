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

/* antilia-button.js: @antilia/rendered's buttons with the Wicket adapter; Wicket.Button.busy(id, busy) is deprecated. */

import { WICKET_CALL_TOPIC, wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { BUSY_CALL, startButtons } from '@antilia/rendered/button';

import { wicket } from './host.js';

type Publish = (topic: string, ...payload: unknown[]) => void;

const Wicket = wicket();
if (Wicket.Button === undefined) {
	Wicket.Button = {
		/** @deprecated ButtonDownloadBehavior.busy(component, busy) on the server. */
		busy(id: string, busy: boolean): void {
			(Wicket.Event as { publish?: Publish } | undefined)?.publish?.(WICKET_CALL_TOPIC + BUSY_CALL, { id, busy });
		}
	};
	const start = (): void => {
		startButtons(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
