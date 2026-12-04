import type { FormBinding } from './form.ts';
import type { ClientStore } from './store.ts';
/**
 * The client-side half of an island: what a framework adapter provides for an island type.
 */
export interface IslandModule<P> {
    /**
     * Mounts the island into its root element.
     */
    mount(root: HTMLElement, context: IslandContext<P>): IslandInstance<P>;
}
/**
 * A mounted island.
 */
export interface IslandInstance<P> {
    /**
     * Delivers new props from the server. The island keeps its client-side state.
     */
    update(props: P): void;
    /**
     * Unmounts the island; it is not used again.
     */
    unmount(): void;
}
/**
 * What the runtime gives a mounted island.
 */
export interface IslandContext<P> {
    /**
     * The current props.
     */
    readonly props: P;
    /**
     * The key identifying the island across re-renders.
     */
    readonly key: string;
    /**
     * Aborted when the island is unmounted, before any of its pending calls settles.
     */
    readonly signal: AbortSignal;
    /**
     * The value and form state of a form island; absent for other islands.
     */
    readonly form?: FormBinding<unknown>;
    /**
     * Notifies the listener of the names the server marks as stale, for an adapter to refetch
     * what it cached under {@link queryKey} keys starting with one of them. Returns the function
     * that stops the notifications. It is the same function for every island of the page, so an
     * adapter can keep its page-wide cache keyed by it.
     */
    readonly onInvalidate: (listener: (names: readonly string[]) => void) => () => void;
    /**
     * The key to cache the results of a call under: the name first, so the server's invalidation
     * of the name reaches it, then who shares the results, then the payload, when there is one.
     * Who shares them is `island:<key>` for a page-bound call, whose answer is the island's own;
     * for a page-less call it is `handle:<handle>`, or `endpoint:<url>` without a handle, so
     * every island calling the same endpoint with the same context shares the results.
     */
    queryKey(name: string, payload?: unknown): readonly unknown[];
    /**
     * The page's client store of the given name, shared by every island on the page.
     */
    store<S>(name: string): ClientStore<S>;
    /**
     * Calls the island on the server. The returned promise settles after every update the
     * response carries has been applied: components, props of other islands, invalidations. A
     * name the island registered as page-less is called with a plain request instead, outside
     * the page lock; its answer carries invalidations but no component updates.
     *
     * A page-bound call the server answers with a redirect, such as to the sign-in page after
     * the session expired, never settles: the browser leaves the page instead.
     */
    call<R = unknown>(name: string, payload?: unknown): Promise<R>;
}
/**
 * Why a call failed.
 */
export type IslandCallErrorKind = 'invalid' | 'forbidden' | 'expired' | 'error' | 'network';
/**
 * The rejection of a failed island call.
 *
 * `instanceof IslandCallError` also holds for the errors of another copy of this package: the
 * islands of separately built bundles share the runtime of the bundle that loaded first, so the
 * error a call rejects with may come from that bundle's copy.
 */
export declare class IslandCallError extends Error {
    static [Symbol.hasInstance](value: unknown): boolean;
    readonly kind: IslandCallErrorKind;
    readonly messages: readonly string[];
    constructor(kind: IslandCallErrorKind, messages: readonly string[]);
}
