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
import { PROTOCOL } from "./protocol.js";
import { IslandRuntime } from "./runtime.js";
export { PROTOCOL } from "./protocol.js";
export { IslandRuntime } from "./runtime.js";
export { IslandCallError } from "./types.js";
const GLOBAL_KEY = '__wicketIslandsRuntimes';
/**
 * The runtime of the page for this package's protocol. It is kept on the window, so the copies of
 * this package in separate builds, such as an application's and a library's, share one runtime
 * when they speak the same protocol. A copy speaking another protocol gets a runtime of its own,
 * which refuses the islands the server rendered.
 */
export function runtime() {
    const scope = globalThis;
    const runtimes = scope[GLOBAL_KEY] ??= {};
    return runtimes[PROTOCOL] ??= new IslandRuntime();
}
/**
 * The nonce of the page's Content Security Policy, for style or script elements a component
 * library injects; undefined when the policy uses no nonces. Wicket renders it in a
 * <code>csp-nonce</code> meta tag, as Vite expects.
 */
export function cspNonce() {
    const meta = document.querySelector('meta[property="csp-nonce"]');
    return meta?.nonce || meta?.getAttribute('nonce') || undefined;
}
/**
 * Registers the module for an island type and mounts every island of that type on the page.
 * Called by the entry modules the Vite plugin generates.
 */
export function registerIsland(type, module) {
    runtime().register(type, module);
}
