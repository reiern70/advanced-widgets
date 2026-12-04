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
/**
 * The stores of a page, by name. A store lives as long as the page in the browser, so it outlasts
 * the islands that use it.
 */
export class ClientStores {
    stores = new Map();
    get(name) {
        let store = this.stores.get(name);
        if (!store) {
            store = createStore();
            this.stores.set(name, store);
        }
        return store;
    }
}
function createStore() {
    let value;
    const listeners = new Set();
    return {
        get: () => value,
        set(next) {
            if (Object.is(value, next)) {
                return;
            }
            value = next;
            for (const listener of [...listeners]) {
                listener();
            }
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };
}
