/**
 * The part of Wicket's client-side API the runtime uses. Both Ajax libraries,
 * wicket-ajax-jquery.js and wicket-ajax.js, provide it.
 */
export interface WicketApi {
    Event: {
        subscribe(topic: string, subscriber: (event: unknown, ...args: never[]) => void): void;
    };
    Ajax: {
        ajax(attributes: WicketAjaxAttributes): void;
    };
}
/**
 * Wicket's Ajax request attributes, as rendered by the island's endpoint behavior.
 */
export interface WicketAjaxAttributes {
    u: string;
    ep?: Record<string, string>;
    fh?: unknown[];
    dh?: unknown[];
    [name: string]: unknown;
}
export declare const TOPIC_DOM_NODE_ADDED = "/dom/node/added";
export declare const TOPIC_DOM_NODE_REMOVING = "/dom/node/removing";
export declare const TOPIC_AJAX_CALL_DATA = "/ajax/call/data";
export declare const TOPIC_AJAX_CALL_DONE = "/ajax/call/done";
export declare const TOPIC_AJAX_CALL_SUCCESS = "/ajax/call/success";
export declare function wicket(): WicketApi;
