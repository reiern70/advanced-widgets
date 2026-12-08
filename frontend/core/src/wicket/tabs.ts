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

/* antilia-tabs.js: @antilia/rendered's tabs with the Wicket adapter; Wicket.Tabs is deprecated. */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startTabs } from '@antilia/rendered/tabs';

import { wicket } from './host.js';

const Wicket = wicket();
if (Wicket.Tabs === undefined) {
	Wicket.Tabs = {
		/** @deprecated TabbedPanel writes the tabs. */
		attach(): null {
			return null;
		},
		/** @deprecated TabbedPanel writes the tabs. */
		of(): null {
			return null;
		}
	};
	const start = (): void => {
		startTabs(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
