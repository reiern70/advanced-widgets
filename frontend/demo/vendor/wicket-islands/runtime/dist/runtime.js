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
import { IslandCallError } from "./types.js";
import { HostFormBinding } from "./form.js";
import { PROTOCOL } from "./protocol.js";
import { ClientStores } from "./store.js";
import { captureViewState, restoreViewState } from "./view-state.js";
import { TOPIC_AJAX_CALL_DATA, TOPIC_AJAX_CALL_DONE, TOPIC_AJAX_CALL_SUCCESS, TOPIC_DOM_NODE_ADDED, TOPIC_DOM_NODE_REMOVING, wicket } from "./wicket.js";
const ATTR_TYPE = 'data-wicket-island';
const ATTR_KEY = 'data-wicket-island-key';
const ATTR_PROTOCOL = 'data-wicket-island-protocol';
const SELECTOR_STATE = ':scope > script[data-wicket-island-state]';
const SELECTOR_ROOT = ':scope > [data-wicket-island-root]';
const DATA_NAME = 'wicket-islands';
const PARAM_CALL = 'island-call';
const PARAM_CALL_ID = 'island-call-id';
const PARAM_PAYLOAD = 'island-payload';
const PARAM_KEY = 'island-key';
const PAGELESS_HEADER = 'X-Wicket-Islands';
const HANDLE_HEADER = 'X-Wicket-Islands-Handle';
/**
 * Finds island hosts in the page, mounts the module registered for their type, keeps them alive
 * when Wicket re-renders them, unmounts them when they are gone, and carries their calls.
 */
export class IslandRuntime {
    modules = new Map();
    mounted = new Map();
    pending = new Map();
    refused = new WeakSet();
    invalidationListeners = new Set();
    stores = new ClientStores();
    api;
    callSequence = 0;
    register(type, module) {
        this.modules.set(type, module);
        this.connect();
        this.scan(document.documentElement);
    }
    /**
     * Listens to the query keys the server marks as stale. The same function for the life of the
     * runtime; every island context hands it out.
     */
    onInvalidate = (listener) => {
        this.invalidationListeners.add(listener);
        return () => this.invalidationListeners.delete(listener);
    };
    connect() {
        if (this.api) {
            return;
        }
        const api = wicket();
        this.api = api;
        api.Event.subscribe(TOPIC_DOM_NODE_REMOVING, (_event, element) => this.captureViewStates(element));
        api.Event.subscribe(TOPIC_DOM_NODE_ADDED, (_event, element) => this.scan(element));
        api.Event.subscribe(TOPIC_AJAX_CALL_DATA, (_event, _attributes, name, value) => {
            if (name === DATA_NAME) {
                this.receive(value);
            }
        });
        api.Event.subscribe(TOPIC_AJAX_CALL_DONE, () => this.sweep());
        api.Event.subscribe(TOPIC_AJAX_CALL_SUCCESS, () => this.sweep());
    }
    captureViewStates(element) {
        for (const island of this.mounted.values()) {
            if (element.contains(island.root)) {
                island.viewState = captureViewState(island.root);
            }
        }
    }
    scan(element) {
        const hosts = [];
        if (element.matches(`[${ATTR_TYPE}]`)) {
            hosts.push(element);
        }
        hosts.push(...element.querySelectorAll(`[${ATTR_TYPE}]`));
        for (const host of hosts) {
            try {
                this.attach(host);
            }
            catch (e) {
                console.error(`Wicket Islands: cannot mount island host ${host.id}`, e);
            }
        }
    }
    attach(host) {
        const key = host.getAttribute(ATTR_KEY);
        const type = host.getAttribute(ATTR_TYPE);
        if (!key || !type) {
            return;
        }
        const existing = this.mounted.get(key);
        if (existing) {
            if (existing.host !== host && !existing.host.isConnected) {
                this.transfer(existing, host);
            }
            return;
        }
        const module = this.modules.get(type);
        if (!module) {
            return;
        }
        if (host.getAttribute(ATTR_PROTOCOL) !== String(PROTOCOL)) {
            this.refuse(host, type);
            return;
        }
        const island = {
            type,
            key,
            host,
            root: findRoot(host),
            state: readState(host),
            abort: new AbortController()
        };
        if (island.state.form) {
            island.form = new HostFormBinding(() => island.host, () => island.state.form);
        }
        this.mounted.set(key, island);
        try {
            island.instance = module.mount(island.root, this.createContext(island));
        }
        catch (e) {
            this.mounted.delete(key);
            island.abort.abort();
            throw e;
        }
    }
    /**
     * Leaves an island unmounted that the server rendered for another protocol, and says why once.
     */
    refuse(host, type) {
        if (this.refused.has(host)) {
            return;
        }
        this.refused.add(host);
        const rendered = host.getAttribute(ATTR_PROTOCOL) ?? 'none';
        console.error(`Wicket Islands: island ${host.id} of type '${type}' is not mounted. The ` +
            `server rendered it for protocol ${rendered}, but its module was built for protocol ` +
            `${PROTOCOL}: build it against the wicket-islands version the server runs.`);
    }
    /**
     * Moves a mounted island into the host Wicket rendered in place of its old one, and gives it
     * back the focus and scroll offsets that leaving the document dropped.
     */
    transfer(island, host) {
        findRoot(host).replaceWith(island.root);
        island.host = host;
        island.state = readState(host);
        island.instance?.update(island.state.props);
        island.form?.refresh();
        if (island.viewState) {
            restoreViewState(island.root, island.viewState);
            island.viewState = undefined;
        }
    }
    sweep() {
        for (const island of [...this.mounted.values()]) {
            if (!island.host.isConnected) {
                this.unmount(island);
            }
        }
    }
    unmount(island) {
        this.mounted.delete(island.key);
        island.abort.abort();
        try {
            island.instance?.unmount();
        }
        catch (e) {
            console.error(`Wicket Islands: unmounting island ${island.type} failed`, e);
        }
    }
    createContext(island) {
        return {
            get props() {
                return island.state.props;
            },
            key: island.key,
            signal: island.abort.signal,
            form: island.form,
            onInvalidate: this.onInvalidate,
            queryKey: (name, payload) => {
                const key = [name, this.queryScope(island, name)];
                return payload === undefined ? key : [...key, payload];
            },
            store: name => this.stores.get(name),
            call: (name, payload) => this.call(island, name, payload)
        };
    }
    /**
     * Who shares the cached results of a call: the island itself for a page-bound call, whose
     * answer can depend on the island; every island with the same handle, or without one the same
     * endpoint, for a page-less call.
     */
    queryScope(island, name) {
        const pageless = this.pageless(island, name);
        if (!pageless) {
            return `island:${island.key}`;
        }
        return pageless.handle ? `handle:${pageless.handle}` : `endpoint:${pageless.url}`;
    }
    pageless(island, name) {
        const pageless = island.state.pageless;
        return pageless && Object.hasOwn(pageless, name) ? pageless[name] : undefined;
    }
    call(island, name, payload) {
        if (island.abort.signal.aborted) {
            return Promise.reject(unmounted());
        }
        const pageless = this.pageless(island, name);
        if (pageless) {
            return this.callPageless(pageless, payload, island.abort.signal);
        }
        const ajax = island.state.ajax;
        if (!ajax) {
            return Promise.reject(new IslandCallError('invalid', [`Unknown call '${name}'.`]));
        }
        const id = String(++this.callSequence);
        const parameters = {
            [PARAM_CALL]: name,
            [PARAM_CALL_ID]: id,
            [PARAM_KEY]: island.key
        };
        if (payload !== undefined) {
            parameters[PARAM_PAYLOAD] = JSON.stringify(payload);
        }
        return new Promise((resolve, reject) => {
            this.pending.set(id, { resolve, reject });
            let sent = false;
            let redirected = false;
            this.api.Ajax.ajax({
                ...ajax,
                ep: parameters,
                bsh: [() => {
                        sent = true;
                    }],
                fh: [(_attributes, xhr) => this.fail(id, ...(xhr ? failureOf(xhr.status) : unreadable()))],
                coh: [(_attributes, xhr) => {
                        redirected = Boolean(xhr?.getResponseHeader(AJAX_LOCATION));
                    }],
                dh: [() => this.unanswered(id, sent, redirected)]
            });
        });
    }
    /**
     * Ends a page-bound call whose response carried no answer. After a redirect the page goes
     * away, so the call is left unsettled rather than failed.
     */
    unanswered(id, sent, redirected) {
        if (redirected) {
            this.pending.delete(id);
            return;
        }
        this.fail(id, 'error', sent ? 'The server did not answer the call.'
            : 'The call was not sent.');
    }
    async callPageless(pageless, payload, signal) {
        const headers = {
            'Content-Type': 'application/json',
            [PAGELESS_HEADER]: '1'
        };
        if (pageless.handle) {
            headers[HANDLE_HEADER] = pageless.handle;
        }
        let response;
        try {
            response = await fetch(pageless.url, {
                method: 'POST',
                credentials: 'same-origin',
                headers,
                body: payload === undefined ? '' : JSON.stringify(payload),
                signal
            });
        }
        catch {
            throw signal.aborted ? unmounted() : new IslandCallError('network', ['The call did not complete.']);
        }
        if (!response.ok) {
            const [kind, message] = failureOf(response.status);
            throw new IslandCallError(kind, [message]);
        }
        let envelope;
        try {
            envelope = await response.json();
        }
        catch {
            throw signal.aborted ? unmounted()
                : new IslandCallError('error', ['The server did not answer the call.']);
        }
        this.invalidate(envelope);
        if (!envelope.ok) {
            throw new IslandCallError(envelope.error?.kind ?? 'error', envelope.error?.messages ?? []);
        }
        return envelope.value;
    }
    invalidate(envelope) {
        if (envelope.invalidate && envelope.invalidate.length > 0) {
            for (const listener of this.invalidationListeners) {
                listener(envelope.invalidate);
            }
        }
    }
    receive(value) {
        let envelope;
        try {
            envelope = JSON.parse(value);
        }
        catch (e) {
            console.error('Wicket Islands: cannot read the answer of a call', e);
            return;
        }
        this.sweep();
        this.invalidate(envelope);
        if (envelope.form) {
            this.applyFormState(envelope.form.key, envelope.form.state);
        }
        if (envelope.call === undefined) {
            return;
        }
        const pending = this.pending.get(envelope.call);
        if (!pending) {
            return;
        }
        this.pending.delete(envelope.call);
        if (envelope.ok) {
            pending.resolve(envelope.value);
        }
        else {
            pending.reject(new IslandCallError(envelope.error?.kind ?? 'error', envelope.error?.messages ?? []));
        }
    }
    applyFormState(key, state) {
        const island = this.mounted.get(key);
        if (island?.form) {
            island.state = { ...island.state, form: state };
            island.form.refreshState();
        }
    }
    fail(id, kind, message) {
        const pending = this.pending.get(id);
        if (pending) {
            this.pending.delete(id);
            pending.reject(new IslandCallError(kind, [message]));
        }
    }
}
const AJAX_LOCATION = 'Ajax-Location';
function unmounted() {
    return new IslandCallError('error', ['The island is no longer mounted.']);
}
/**
 * Why a request failed, from the HTTP status of its response; none, or 0, when no response came.
 */
function failureOf(status) {
    if (status === 403) {
        return ['forbidden', 'The call is not allowed.'];
    }
    if (status) {
        return ['error', `The server answered ${status}.`];
    }
    return ['network', 'The call did not complete.'];
}
function unreadable() {
    return ['error', 'The answer of the server could not be read.'];
}
function findRoot(host) {
    const root = host.querySelector(SELECTOR_ROOT);
    if (!root) {
        throw new Error(`Wicket Islands: island host ${host.id} has no root element.`);
    }
    return root;
}
function readState(host) {
    const script = host.querySelector(SELECTOR_STATE);
    if (!script?.textContent) {
        throw new Error(`Wicket Islands: island host ${host.id} has no state.`);
    }
    return JSON.parse(script.textContent);
}
