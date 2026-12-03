/*
 * Licensed to the Apache Software Foundation (ASF) under one or more
 * contributor license agreements.  See the NOTICE file distributed with
 * this work for additional information regarding copyright ownership.
 * The ASF licenses this file to You under the Apache License, Version 2.0
 * (the "License"); you may not use this file except in compliance with
 * the License.  You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
import { getContext, mount, onDestroy, unmount } from 'svelte';
import { readable } from 'svelte/store';
export { IslandCallError, cspNonce } from '@apache-wicket/islands';
const BINDING = Symbol('wicket-islands-svelte');
/**
 * Makes a Svelte component the client-side peer of a Wicket island. The component receives the
 * island's props as its own props, and keeps its state when the server sends new ones.
 *
 * ```ts
 * export default defineIsland(TreasureHint);
 * ```
 */
export function defineIsland(component) {
    return {
        mount(root, context) {
            const props = $state(copy(context.props));
            const binding = {
                context: context,
                updates: new Set()
            };
            const instance = mount(component, {
                target: root,
                props: props,
                context: new Map([[BINDING, binding]])
            });
            return {
                update(next) {
                    for (const name of Object.keys(props)) {
                        if (!next || !Object.hasOwn(next, name)) {
                            delete props[name];
                        }
                    }
                    Object.assign(props, next);
                    binding.updates.forEach(listener => listener());
                },
                unmount() {
                    void unmount(instance);
                }
            };
        }
    };
}
function copy(props) {
    return { ...props };
}
/**
 * The island of the component being initialized. Like every function of this module that reads
 * the island, it can only be called while a component inside an island initializes.
 */
export function getIsland() {
    const context = islandContext('getIsland');
    return {
        key: context.key,
        signal: context.signal,
        call: context.call
    };
}
/**
 * The page's client store of the given name as a Svelte store. Every island on the page using the
 * same name shares the value, whatever framework the island is written in; it is not sent to the
 * server unless a call includes it.
 *
 * ```svelte
 * const hover = islandStore<Cell>('treasure-hover');
 * ...
 * {$hover?.row}
 * ```
 */
export function islandStore(name) {
    const store = islandContext('islandStore').store(name);
    return {
        subscribe: run => {
            run(store.get());
            return store.subscribe(() => run(store.get()));
        },
        set: value => store.set(value),
        update: updater => store.set(updater(store.get()))
    };
}
/**
 * Fetches data with a call of the island while the store has subscribers, and fetches it again
 * whenever the server marks `name` as stale (`invalidate(name)`), or re-renders the island with
 * another handle for a page-less call. The data of the previous call is kept while the next one
 * runs. Nothing is cached across islands.
 */
export function islandQuery(name, payload) {
    const { context, updates } = binding('islandQuery');
    const scope = () => JSON.stringify(context.queryKey(name, payload));
    return readable({ loading: true }, set => {
        let latest = 0;
        let state = { loading: true };
        const change = (next) => {
            state = next;
            set(next);
        };
        const fetch = () => {
            const call = ++latest;
            if (!state.loading) {
                change({ ...state, loading: true });
            }
            context.call(name, payload).then(data => call === latest && change({ data, loading: false }), (error) => call === latest
                && change({ data: state.data, error, loading: false }));
        };
        let fetchedScope = scope();
        fetch();
        const stop = context.onInvalidate(names => {
            if (names.includes(name)) {
                fetch();
            }
        });
        const rescope = () => {
            if (scope() !== fetchedScope) {
                fetchedScope = scope();
                fetch();
            }
        };
        updates.add(rescope);
        return () => {
            latest++;
            stop();
            updates.delete(rescope);
        };
    });
}
/**
 * Calls the listener whenever the response to any request of the page marks one of the given
 * names as stale (`invalidate(name)`), with the names among them that it marked, until the
 * component is destroyed. For data the component loads itself rather than with
 * {@link islandQuery}, such as a table with its own paging and sorting, or a map.
 *
 * ```svelte
 * onIslandInvalidation(['rows'], () => table.reload());
 * ```
 */
export function onIslandInvalidation(names, listener) {
    const stop = islandContext('onIslandInvalidation').onInvalidate(invalidated => {
        const matching = invalidated.filter(name => names.includes(name));
        if (matching.length > 0) {
            listener(matching);
        }
    });
    onDestroy(stop);
}
/**
 * The value of a form island as a Svelte store. Setting it updates the hidden input Wicket submits
 * with the form, and fires its input and change events.
 */
export function formValue() {
    const form = formBinding('formValue');
    return {
        subscribe: run => {
            run(form.getValue());
            return form.subscribe(() => run(form.getValue()));
        },
        set: value => form.setValue(value),
        update: updater => form.setValue(updater(form.getValue()))
    };
}
/**
 * What the server says about a form island, as a Svelte store: required, enabled, its label and
 * its feedback messages, as of the last time Wicket rendered it.
 */
export function formState() {
    const form = formBinding('formState');
    return {
        subscribe: run => {
            run(form.getState());
            return form.subscribe(() => run(form.getState()));
        }
    };
}
function formBinding(name) {
    const form = islandContext(name).form;
    if (!form) {
        throw new Error(`${name}() can only be used inside a form island.`);
    }
    return form;
}
function islandContext(name) {
    return binding(name).context;
}
function binding(name) {
    const found = getContext(BINDING);
    if (!found) {
        throw new Error(`${name}() can only be used while a component passed to defineIsland() initializes.`);
    }
    return found;
}
