import { IslandRuntime } from './runtime.ts';
import type { IslandModule } from './types.ts';
export { PROTOCOL } from './protocol.ts';
export { IslandRuntime } from './runtime.ts';
export type { FormBinding, FormState } from './form.ts';
export type { ClientStore } from './store.ts';
export { IslandCallError } from './types.ts';
export type { IslandCallErrorKind, IslandContext, IslandInstance, IslandModule } from './types.ts';
/**
 * The runtime of the page for this package's protocol. It is kept on the window, so the copies of
 * this package in separate builds, such as an application's and a library's, share one runtime
 * when they speak the same protocol. A copy speaking another protocol gets a runtime of its own,
 * which refuses the islands the server rendered.
 */
export declare function runtime(): IslandRuntime;
/**
 * The nonce of the page's Content Security Policy, for style or script elements a component
 * library injects; undefined when the policy uses no nonces. Wicket renders it in a
 * <code>csp-nonce</code> meta tag, as Vite expects.
 */
export declare function cspNonce(): string | undefined;
/**
 * Registers the module for an island type and mounts every island of that type on the page.
 * Called by the entry modules the Vite plugin generates.
 */
export declare function registerIsland<P>(type: string, module: IslandModule<P>): void;
