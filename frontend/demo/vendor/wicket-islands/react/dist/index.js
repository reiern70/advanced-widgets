import { jsx as _jsx } from "react/jsx-runtime";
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
import { QueryClientProvider, useMutation, useQuery } from '@tanstack/react-query';
import { createContext, useContext, useEffect, useRef, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { queryClientOf } from "./query.js";
export { IslandCallError, cspNonce } from '@apache-wicket/islands';
function createPropsStore(initial) {
    let current = { props: initial };
    const listeners = new Set();
    return {
        get: () => current,
        set(props) {
            // a new snapshot even for equal props: the handle behind the island's queries may differ
            current = { props };
            listeners.forEach(listener => listener());
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
}
const BindingContext = createContext(null);
/**
 * Makes a React component the client-side peer of a Wicket island. The component receives the
 * island's props as its own props, and is re-rendered in place, keeping its state, whenever the
 * server sends new ones. Every React island on the page shares one TanStack Query client, which
 * `useQueryClient()` returns inside the component.
 *
 * ```tsx
 * export default defineIsland(TreasureBoard);
 * ```
 */
export function defineIsland(Component) {
    function IslandView({ binding }) {
        const props = useSyncExternalStore(binding.props.subscribe, binding.props.get).props;
        return (_jsx(QueryClientProvider, { client: binding.queryClient, children: _jsx(BindingContext.Provider, { value: binding, children: _jsx(Component, { ...props }) }) }));
    }
    return {
        mount(root, context) {
            const binding = {
                context: context,
                props: createPropsStore(context.props),
                queryClient: queryClientOf(context)
            };
            const reactRoot = createRoot(root);
            reactRoot.render(_jsx(IslandView, { binding: binding }));
            return {
                update: props => binding.props.set(props),
                unmount: () => reactRoot.unmount()
            };
        }
    };
}
/**
 * Reads and writes the page's client store of the given name. Every island on the page using the
 * same name shares the value; it is not sent to the server unless a call includes it.
 *
 * ```tsx
 * const [hover, setHover] = useStore<Cell | null>('treasure-hover');
 * ```
 */
export function useStore(name) {
    const binding = useContext(BindingContext);
    if (!binding) {
        throw new Error('useStore() can only be used inside a component passed to defineIsland().');
    }
    const store = binding.context.store(name);
    const value = useSyncExternalStore(store.subscribe, store.get);
    return [value, store.set];
}
/**
 * Fetches data with a call of the island, cached in the page's query client. The cache is the
 * island's own for a page-bound call, and shared by the islands calling the same page-less endpoint
 * with the same handle. When the server marks `name` as stale (`invalidate(name)`), every island
 * showing it fetches it again.
 *
 * ```tsx
 * const scores = useIslandQuery<Score[]>('scores', { size });
 * ```
 */
export function useIslandQuery(name, payload, options) {
    const binding = useContext(BindingContext);
    if (!binding) {
        throw new Error('useIslandQuery() can only be used inside a component passed to defineIsland().');
    }
    const { context } = binding;
    return useQuery({
        ...options,
        queryKey: context.queryKey(name, payload),
        queryFn: () => context.call(name, payload)
    });
}
/**
 * Calls the listener whenever the response to any request of the page marks one of the given
 * names as stale (`invalidate(name)`), with the names among them that it marked, until the
 * component unmounts. For data the component loads itself rather than with
 * {@link useIslandQuery}, such as a table with its own paging and sorting, or a map.
 *
 * ```tsx
 * useIslandInvalidation(['rows'], () => table.reload());
 * ```
 */
export function useIslandInvalidation(names, listener) {
    const binding = useContext(BindingContext);
    if (!binding) {
        throw new Error('useIslandInvalidation() can only be used inside a component passed to defineIsland().');
    }
    const latest = useRef({ names, listener });
    useEffect(() => {
        latest.current = { names, listener };
    });
    const { onInvalidate } = binding.context;
    useEffect(() => onInvalidate(invalidated => {
        const matching = invalidated.filter(name => latest.current.names.includes(name));
        if (matching.length > 0) {
            latest.current.listener(matching);
        }
    }), [onInvalidate]);
}
/**
 * Changes data with a call of the island, e.g. for optimistic updates with TanStack Query's
 * mutation callbacks.
 */
export function useIslandMutation(name, options) {
    const { call } = useIsland();
    return useMutation({
        ...options,
        mutationFn: payload => call(name, payload)
    });
}
/**
 * The value of a form island, and the function to change it. Changing it updates the hidden input
 * Wicket submits with the form, and fires its input and change events.
 *
 * ```tsx
 * const [player, setPlayer] = useFormValue<PlayerEntry>();
 * ```
 */
export function useFormValue() {
    const form = formBinding('useFormValue');
    const value = useSyncExternalStore(form.subscribe, form.getValue);
    return [value, form.setValue];
}
/**
 * What the server says about a form island: required, enabled, its label and its feedback
 * messages, as of the last time Wicket rendered it.
 */
export function useFormState() {
    const form = formBinding('useFormState');
    return useSyncExternalStore(form.subscribe, form.getState);
}
function formBinding(hook) {
    const binding = useContext(BindingContext);
    if (!binding?.context.form) {
        throw new Error(`${hook}() can only be used inside a form island.`);
    }
    return bound(binding.context.form);
}
const boundBindings = new WeakMap();
/**
 * The binding with its methods bound, so they can be passed around; the same object every time,
 * so hooks don't resubscribe on every render.
 */
function bound(form) {
    let result = boundBindings.get(form);
    if (!result) {
        result = {
            getValue: () => form.getValue(),
            setValue: value => form.setValue(value),
            getState: () => form.getState(),
            subscribe: listener => form.subscribe(listener)
        };
        boundBindings.set(form, result);
    }
    return result;
}
/**
 * Gives a component anywhere inside an island access to it.
 */
export function useIsland() {
    const binding = useContext(BindingContext);
    if (!binding) {
        throw new Error('useIsland() can only be used inside a component passed to defineIsland().');
    }
    const props = useSyncExternalStore(binding.props.subscribe, binding.props.get).props;
    const { context } = binding;
    return {
        props,
        key: context.key,
        signal: context.signal,
        call: context.call
    };
}
