import { QueryClient } from '@tanstack/react-query';
import { type IslandContext } from '@apache-wicket/islands';
type Subscription = IslandContext<unknown>['onInvalidate'];
/**
 * The query client of the page the island belongs to, shared by every React island on it. The
 * runtime hands every island of a page the same invalidation subscription, so it identifies the
 * page.
 */
export declare function queryClientOf(context: IslandContext<unknown>): QueryClient;
/**
 * A query client that refetches what the server marks as stale, retries only network failures,
 * and refetches page-less data, but not the island's own, when the window gets the focus again.
 */
export declare function createQueryClient(onInvalidate: Subscription): QueryClient;
export {};
