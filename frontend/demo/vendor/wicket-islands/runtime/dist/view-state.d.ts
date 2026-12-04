/**
 * What the browser forgets about the content of an island root when it leaves the document for a
 * moment: the focused element with its text selection, and the scroll offsets.
 */
export interface ViewState {
    readonly focus?: HTMLElement;
    readonly selection?: {
        start: number;
        end: number;
        direction: 'forward' | 'backward' | 'none';
    };
    readonly scroll: readonly {
        element: Element;
        top: number;
        left: number;
    }[];
}
export declare function captureViewState(root: HTMLElement): ViewState;
/**
 * Restores what {@link captureViewState} recorded, for the elements still inside the root. The
 * focus is only restored when nothing else took it in the meantime.
 */
export declare function restoreViewState(root: HTMLElement, state: ViewState): void;
