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
 * The React adapter of the islands: a component becomes the module of a type of island.
 */

import { StrictMode, type ComponentType } from 'react';
import { createRoot } from 'react-dom/client';

import { LookProvider, lookOf } from '@antilia/react';

import type { IslandLife, IslandModule, IslandProps } from './runtime.js';

/**
 * @returns the module mounting the component into the root of each host, rendering it again with
 *          the props of each update, in the look of the page around it
 */
export function reactIsland<P>(Island: ComponentType<IslandProps<P>>): IslandModule<P> {
	return {
		mount(root, context) {
			const reactRoot = createRoot(root);
			const look = lookOf(root);
			const life: IslandLife = { mountedAt: Date.now(), updates: 0 };
			const render = (props: P) => reactRoot.render(
				<StrictMode>
					<LookProvider look={look}>
						<Island props={props} context={context} life={{ ...life }} />
					</LookProvider>
				</StrictMode>);
			render(context.props);
			return {
				update(props) {
					life.updates++;
					render(props);
				},
				unmount() {
					reactRoot.unmount();
				}
			};
		}
	};
}
