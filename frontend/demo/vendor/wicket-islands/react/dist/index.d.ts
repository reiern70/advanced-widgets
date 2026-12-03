import { type UseMutationOptions, type UseMutationResult, type UseQueryOptions, type UseQueryResult } from '@tanstack/react-query';
import { type ComponentType } from 'react';
import type { FormState, IslandCallError, IslandModule } from '@apache-wicket/islands';
export { IslandCallError, cspNonce } from '@apache-wicket/islands';
export type { FormState, IslandCallErrorKind } from '@apache-wicket/islands';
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
export declare function defineIsland<P extends object>(Component: ComponentType<P>): IslandModule<P>;
/**
 * What a component inside an island can use.
 */
export interface UseIsland<P> {
    /**
     * The island's current props.
     */
    props: P;
    /**
     * The key identifying the island across re-renders.
     */
    key: string;
    /**
     * Aborted when the island is unmounted.
     */
    signal: AbortSignal;
    /**
     * Calls the island on the server. The promise settles after every update the response carries
     * has been applied, so the props are current when it does.
     */
    call<R = unknown>(name: string, payload?: unknown): Promise<R>;
}
/**
 * Reads and writes the page's client store of the given name. Every island on the page using the
 * same name shares the value; it is not sent to the server unless a call includes it.
 *
 * ```tsx
 * const [hover, setHover] = useStore<Cell | null>('treasure-hover');
 * ```
 */
export declare function useStore<S>(name: string): [S | undefined, (value: S) => void];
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
export declare function useIslandQuery<R>(name: string, payload?: unknown, options?: Omit<UseQueryOptions<R, IslandCallError>, 'queryKey' | 'queryFn'>): UseQueryResult<R, IslandCallError>;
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
export declare function useIslandInvalidation(names: readonly string[], listener: (names: readonly string[]) => void): void;
/**
 * Changes data with a call of the island, e.g. for optimistic updates with TanStack Query's
 * mutation callbacks.
 */
export declare function useIslandMutation<Q, R = unknown>(name: string, options?: Omit<UseMutationOptions<R, IslandCallError, Q>, 'mutationFn'>): UseMutationResult<R, IslandCallError, Q>;
/**
 * The value of a form island, and the function to change it. Changing it updates the hidden input
 * Wicket submits with the form, and fires its input and change events.
 *
 * ```tsx
 * const [player, setPlayer] = useFormValue<PlayerEntry>();
 * ```
 */
export declare function useFormValue<T>(): [T | undefined, (value: T | undefined) => void];
/**
 * What the server says about a form island: required, enabled, its label and its feedback
 * messages, as of the last time Wicket rendered it.
 */
export declare function useFormState(): FormState;
/**
 * Gives a component anywhere inside an island access to it.
 */
export declare function useIsland<P>(): UseIsland<P>;
