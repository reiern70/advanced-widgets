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
const BRAND = Symbol.for('wicket-islands.IslandCallError');
/**
 * The rejection of a failed island call.
 *
 * `instanceof IslandCallError` also holds for the errors of another copy of this package: the
 * islands of separately built bundles share the runtime of the bundle that loaded first, so the
 * error a call rejects with may come from that bundle's copy.
 */
export class IslandCallError extends Error {
    static [Symbol.hasInstance](value) {
        if (this !== IslandCallError) {
            return Function.prototype[Symbol.hasInstance].call(this, value);
        }
        return typeof value === 'object' && value !== null
            && value[BRAND] === true;
    }
    kind;
    messages;
    constructor(kind, messages) {
        super(messages.length > 0 ? messages.join('; ') : kind);
        this.name = 'IslandCallError';
        this.kind = kind;
        this.messages = messages;
        Object.defineProperty(this, BRAND, { value: true });
    }
}
