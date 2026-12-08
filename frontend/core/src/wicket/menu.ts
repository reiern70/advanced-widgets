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
 * antilia-menu.js: the menus of @antilia/rendered on the markup Menu writes, started with the Wicket adapter once the
 * document is ready; and Wicket.Menu, deprecated: attach(id, options) and of(id) do nothing, as the server writes the
 * menu and its options. The links of the items call the server themselves.
 */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startMenu } from '@antilia/rendered/menu';

import { wicket } from './host.js';

const Wicket = wicket();
if (Wicket.Menu === undefined) {
	Wicket.Menu = {
		/** @deprecated Menu writes the menu and its options on the server: nothing to attach. */
		attach(): null {
			return null;
		},
		/** @deprecated the menu is the markup Menu writes: there is no object of it. */
		of(): null {
			return null;
		}
	};
	const start = (): void => {
		startMenu(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
