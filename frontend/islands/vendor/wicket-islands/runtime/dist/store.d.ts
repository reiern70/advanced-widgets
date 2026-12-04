/**
 * A named value shared by the islands of a page, without a round trip to the server.
 */
export interface ClientStore<S> {
    /**
     * The current value, `undefined` until one is set.
     */
    get(): S | undefined;
    /**
     * Sets the value and notifies the subscribers when it changed.
     */
    set(value: S): void;
    /**
     * Notifies the listener of every change; returns the function that stops it.
     */
    subscribe(listener: () => void): () => void;
}
/**
 * The stores of a page, by name. A store lives as long as the page in the browser, so it outlasts
 * the islands that use it.
 */
export declare class ClientStores {
    private readonly stores;
    get<S>(name: string): ClientStore<S>;
}
