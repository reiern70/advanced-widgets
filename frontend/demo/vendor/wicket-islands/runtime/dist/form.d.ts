/**
 * What the server says about a form island.
 */
export interface FormState {
    readonly required: boolean;
    readonly enabled: boolean;
    readonly label: string | null;
    /**
     * The feedback messages of the form island of level error and up, e.g. validation errors.
     */
    readonly errors: readonly string[];
}
/**
 * The value of a form island, kept in the hidden input Wicket submits with the form.
 */
export interface FormBinding<T> {
    /**
     * The current value; the same object until it changes, as framework stores require.
     */
    getValue(): T | undefined;
    /**
     * Writes the value into the hidden input and fires its input and change events, so Wicket
     * Ajax behaviors on the form island react as they would to any other form component.
     */
    setValue(value: T | undefined): void;
    /**
     * The current state; the same object until it changes.
     */
    getState(): FormState;
    /**
     * Notifies the listener of every change of the value or the state.
     */
    subscribe(listener: () => void): () => void;
}
/**
 * The binding of a mounted form island. Its host can change when Wicket re-renders the island;
 * {@link refresh} reads the value and state from the current host.
 */
export declare class HostFormBinding implements FormBinding<unknown> {
    private readonly host;
    private value;
    private state;
    private readonly listeners;
    constructor(host: () => HTMLElement, state: () => FormState);
    private readonly readState;
    getValue(): unknown;
    setValue(value: unknown): void;
    getState(): FormState;
    subscribe(listener: () => void): () => void;
    refresh(): void;
    /**
     * Reads the state again, leaving the value as it is.
     */
    refreshState(): void;
    private input;
    private notify;
}
