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

/* antilia-collapsible.js: @antilia/rendered's collapsible panels with the Wicket adapter; their reports leave the page veil down. */

import type { Adapter, Fields } from '@antilia/rendered';
import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startCollapsibles } from '@antilia/rendered/collapsible';

/** The field that keeps Wicket's page veil down, PageVeilBehavior.noVeil's. */
export const NO_VEIL = 'wicket_nb';

/** @returns the adapter, whose calls keep the veil down */
export function unveiled(adapter: Adapter): Adapter {
	return {
		...adapter,
		fire: (element: Element, event: string, fields?: Fields): boolean =>
			adapter.fire(element, event, { ...fields, [NO_VEIL]: true })
	};
}

const start = (): void => {
	startCollapsibles(unveiled(wicketAdapter()));
};
if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', start, { once: true });
} else {
	start();
}
