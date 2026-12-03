import { type Component } from 'svelte';
import { type Readable, type Writable } from 'svelte/store';
import type { FormState, IslandCallError, IslandModule } from '@apache-wicket/islands';
export { IslandCallError, cspNonce } from '@apache-wicket/islands';
export type { FormState, IslandCallErrorKind } from '@apache-wicket/islands';
type Props = Record<string, unknown>;
/**
 * Makes a Svelte component the client-side peer of a Wicket island. The component receives the
 * island's props as its own props, and keeps its state when the server sends new ones.
 *
 * ```ts
 * export default defineIsland(TreasureHint);
 * ```
 */
export declare function defineIsland<P extends Props>(component: Component<P>): IslandModule<P>;
/**
 * What a component inside an island can use.
 */
export interface Island {
    /**
     * The key identifying the island across re-renders.
     */
    readonly key: string;
    /**
     * Aborted when the island is unmounted.
     */
    readonly signal: AbortSignal;
    /**
     * Calls the island on the server. The promise settles after every update the response carries
     * has been applied, so the props are current when it does.
     */
    call<R = unknown>(name: string, payload?: unknown): Promise<R>;
}
/**
 * The island of the component being initialized. Like every function of this module that reads
 * the island, it can only be called while a component inside an island initializes.
 */
export declare function getIsland(): Island;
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
export declare function islandStore<S>(name: string): Writable<S | undefined>;
/**
 * The state of a call made by {@link islandQuery}.
 */
export interface IslandQueryState<R> {
    readonly data?: R;
    readonly error?: IslandCallError;
    readonly loading: boolean;
}
/**
 * Fetches data with a call of the island while the store has subscribers, and fetches it again
 * whenever the server marks `name` as stale (`invalidate(name)`), or re-renders the island with
 * another handle for a page-less call. The data of the previous call is kept while the next one
 * runs. Nothing is cached across islands.
 */
export declare function islandQuery<R>(name: string, payload?: unknown): Readable<IslandQueryState<R>>;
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
export declare function onIslandInvalidation(names: readonly string[], listener: (names: readonly string[]) => void): void;
/**
 * The value of a form island as a Svelte store. Setting it updates the hidden input Wicket submits
 * with the form, and fires its input and change events.
 */
export declare function formValue<T>(): Writable<T | undefined>;
/**
 * What the server says about a form island, as a Svelte store: required, enabled, its label and
 * its feedback messages, as of the last time Wicket rendered it.
 */
export declare function formState(): Readable<FormState>;
