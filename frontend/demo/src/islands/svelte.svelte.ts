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
 * The Svelte adapter of the islands: a component becomes the module of a type of island. The same
 * runtime mounts it as the React islands, whose bundle may have brought the runtime.
 */

import { mount, unmount, type Component } from 'svelte';

import { LOOK_CONTEXT, lookOf } from '@antilia/svelte';

import type { IslandLife, IslandModule, IslandProps } from './runtime.js';

/**
 * @returns the module mounting the component into the root of each host; an update gives it the
 *          new props, which Svelte renders as any change of state
 */
export function svelteIsland<P>(Island: Component<IslandProps<P>>): IslandModule<P> {
	return {
		mount(root, context) {
			// the props as the server sent them, never changed by the island: not made deep state
			let props = $state.raw(context.props);
			const life: IslandLife = $state({ mountedAt: Date.now(), updates: 0 });
			const island = mount(Island, {
				target: root,
				props: {
					get props() {
						return props;
					},
					context,
					life
				},
				context: new Map([[LOOK_CONTEXT, lookOf(root)]])
			});
			return {
				update(next) {
					props = next;
					life.updates++;
				},
				unmount() {
					void unmount(island);
				}
			};
		}
	};
}
