import { type IslandModule } from './types.ts';
import { ClientStores } from './store.ts';
/**
 * Finds island hosts in the page, mounts the module registered for their type, keeps them alive
 * when Wicket re-renders them, unmounts them when they are gone, and carries their calls.
 */
export declare class IslandRuntime {
    private readonly modules;
    private readonly mounted;
    private readonly pending;
    private readonly refused;
    private readonly invalidationListeners;
    readonly stores: ClientStores;
    private api?;
    private callSequence;
    register(type: string, module: IslandModule<unknown>): void;
    /**
     * Listens to the query keys the server marks as stale. The same function for the life of the
     * runtime; every island context hands it out.
     */
    readonly onInvalidate: (listener: (keys: readonly string[]) => void) => (() => void);
    private connect;
    private captureViewStates;
    private scan;
    private attach;
    /**
     * Leaves an island unmounted that the server rendered for another protocol, and says why once.
     */
    private refuse;
    /**
     * Moves a mounted island into the host Wicket rendered in place of its old one, and gives it
     * back the focus and scroll offsets that leaving the document dropped.
     */
    private transfer;
    private sweep;
    private unmount;
    private createContext;
    /**
     * Who shares the cached results of a call: the island itself for a page-bound call, whose
     * answer can depend on the island; every island with the same handle, or without one the same
     * endpoint, for a page-less call.
     */
    private queryScope;
    private pageless;
    private call;
    /**
     * Ends a page-bound call whose response carried no answer. After a redirect the page goes
     * away, so the call is left unsettled rather than failed.
     */
    private unanswered;
    private callPageless;
    private invalidate;
    private receive;
    private applyFormState;
    private fail;
}
