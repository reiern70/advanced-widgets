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
const SELECTOR_VALUE = ':scope > input[data-wicket-island-value]';
/**
 * The binding of a mounted form island. Its host can change when Wicket re-renders the island;
 * {@link refresh} reads the value and state from the current host.
 */
export class HostFormBinding {
    host;
    value;
    state;
    listeners = new Set();
    constructor(host, state) {
        this.host = host;
        this.readState = state;
        this.state = state();
        this.value = parse(this.input().value);
    }
    readState;
    getValue() {
        return this.value;
    }
    setValue(value) {
        const input = this.input();
        input.value = value === undefined ? '' : JSON.stringify(value);
        this.value = value;
        this.notify();
        input.dispatchEvent(new Event('input', { bubbles: true }));
        input.dispatchEvent(new Event('change', { bubbles: true }));
    }
    getState() {
        return this.state;
    }
    subscribe(listener) {
        this.listeners.add(listener);
        return () => this.listeners.delete(listener);
    }
    refresh() {
        this.value = parse(this.input().value);
        this.state = this.readState();
        this.notify();
    }
    /**
     * Reads the state again, leaving the value as it is.
     */
    refreshState() {
        this.state = this.readState();
        this.notify();
    }
    input() {
        const input = this.host().querySelector(SELECTOR_VALUE);
        if (!input) {
            throw new Error(`Wicket Islands: form island ${this.host().id} has no value input.`);
        }
        return input;
    }
    notify() {
        for (const listener of [...this.listeners]) {
            listener();
        }
    }
}
function parse(json) {
    if (json === '') {
        return undefined;
    }
    try {
        return JSON.parse(json);
    }
    catch {
        return undefined;
    }
}
