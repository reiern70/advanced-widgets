/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

/*
 * Islands in Wicket 11 pages, without Wicket Islands: the three ideas of Wicket Islands
 * (apache/wicket#1834) that issue #176 proposes for the widgets, tried out in the demo.
 *
 * 1. A promise per call. context.call(name, payload) sends one of Wicket's Ajax requests, queued
 *    with the other requests of the page. The server answers in the same Ajax response that updates
 *    its components, and the promise settles only once those were replaced. A failed call rejects
 *    with an IslandCallError of a kind: invalid, forbidden, expired, error or network.
 * 2. A key per island. When Wicket replaces an island, or one of its ancestors, the island lives
 *    on: the runtime moves its root into the host the response brought, with the same key, and
 *    gives it the new props. What lives only in the browser stays: a draft, the focus, how far a
 *    list is scrolled. An island whose host does not come back is unmounted once the Ajax call is
 *    done.
 * 3. Props as JSON data in the markup. The host holds them in a script element of type
 *    application/json, which no browser runs: no init script per island, nothing a user typed
 *    inside a script, one runtime mounting every host it finds.
 *
 * The host, as Island.java renders it:
 *
 *   <div id="chat1" data-island="chat-react" data-island-key="k7Hq0Zr8yVh2">
 *     <script type="application/json" data-island-state>{"props":{...},"calls":["ask"],
 *       "ajax":{"u":"./islands?0-1.0-react","m":"POST"}}</script>
 *     <div data-island-root></div>
 *   </div>
 *
 * The islands of separately built bundles share one runtime: the first bundle that runs puts it on
 * window.AntiliaIslands and the others register their islands with it. The server settles calls
 * through it too, AntiliaIslands.settle(envelope) in the script of its Ajax response: Wicket 11 has
 * no other way into an Ajax response; Wicket 12 would have the <data> part of apache/wicket#1907.
 */

/** The version of the contract between the runtime and Island.java. */
export const ISLANDS_PROTOCOL = 1;

/**
 * The browser half of an island: what mounts it into the root element of its host. One module for
 * each type of island, whatever the framework.
 */
export interface IslandModule<P> {
	mount(root: HTMLElement, context: IslandContext<P>): IslandInstance<P>;
}

/** A mounted island. */
export interface IslandInstance<P> {
	/** New props from the server, when Wicket rendered the island again; the island lives on. */
	update(props: P): void;
	/** The island is gone for good. */
	unmount(): void;
}

/** What the runtime gives a mounted island. */
export interface IslandContext<P> {
	/** The props of the last render of the host. */
	readonly props: P;
	/** The key of the island, the same across the renders of its Wicket component. */
	readonly key: string;
	/** Aborted when the island is unmounted. */
	readonly signal: AbortSignal;
	/**
	 * Calls the island's component on the server. The promise settles once Wicket replaced the
	 * components of the response, the hosts of other islands among them, which got their props.
	 */
	call<R = unknown>(name: string, payload?: unknown): Promise<R>;
}

/** How long an island has lived: when it mounted, and how many props it got since. */
export interface IslandLife {
	mountedAt: number;
	updates: number;
}

/** The props an adapter gives the component of an island, in React or in Svelte. */
export interface IslandProps<P> {
	props: P;
	context: IslandContext<P>;
	life: IslandLife;
}

/** Why a call failed. */
export type IslandCallErrorKind = 'invalid' | 'forbidden' | 'expired' | 'error' | 'network';

const ERROR_BRAND = Symbol.for('antilia-islands.IslandCallError');

/**
 * The rejection of a failed call. instanceof holds for the errors of another bundle's copy of this
 * module too, since the runtime of the bundle that ran first makes them all.
 */
export class IslandCallError extends Error {
	static override [Symbol.hasInstance](value: unknown): boolean {
		return typeof value === 'object' && value !== null
			&& (value as { [ERROR_BRAND]?: unknown })[ERROR_BRAND] === true;
	}

	readonly kind: IslandCallErrorKind;

	/** What the server said, in the language of the page; none when it said nothing. */
	readonly messages: readonly string[];

	constructor(kind: IslandCallErrorKind, messages: readonly string[] = []) {
		super(messages.length > 0 ? messages.join(' ') : kind);
		this.name = 'IslandCallError';
		this.kind = kind;
		this.messages = messages;
		Object.defineProperty(this, ERROR_BRAND, { value: true });
	}
}

/** The answer of the server to a call, as its Ajax response hands it to settle(). */
export interface IslandEnvelope {
	call: string;
	ok: boolean;
	value?: unknown;
	error?: { kind: IslandCallErrorKind; messages?: string[] };
}

interface IslandState {
	props: unknown;
	calls?: string[];
	ajax?: Record<string, unknown>;
}

/** Where the user was in an island when Wicket took its host away. */
interface Kept {
	scrolls: { element: Element; top: number; left: number }[];
	focus?: { element: HTMLElement; start?: number | null; end?: number | null;
		direction?: 'forward' | 'backward' | 'none' | null };
}

interface MountedIsland {
	readonly type: string;
	readonly key: string;
	readonly root: HTMLElement;
	readonly abort: AbortController;
	host: HTMLElement;
	state: IslandState;
	instance?: IslandInstance<unknown>;
	kept?: Kept;
}

interface PendingCall {
	resolve(value: unknown): void;
	reject(error: IslandCallError): void;
}

type Subscriber = (event: unknown, ...args: unknown[]) => void;

interface AjaxResponse {
	status?: number;
	getResponseHeader?(name: string): string | null;
}

interface WicketApi {
	Event: { subscribe(topic: string, subscriber: Subscriber): void };
	Ajax: { ajax(attributes: Record<string, unknown>): unknown };
}

const SELECTOR_HOST = '[data-island]';
const SELECTOR_STATE = ':scope > script[data-island-state]';
const SELECTOR_ROOT = ':scope > [data-island-root]';

/**
 * Finds the hosts of islands, mounts them, keeps them across Wicket's re-renders, unmounts them
 * when they are gone, and carries their calls.
 */
export class IslandRuntime {
	readonly protocol = ISLANDS_PROTOCOL;

	private readonly modules = new Map<string, IslandModule<unknown>>();

	private readonly mounted = new Map<string, MountedIsland>();

	private readonly pending = new Map<string, PendingCall>();

	private connected = false;

	private sequence = 0;

	/**
	 * Registers the module of a type of island, mounting the hosts of that type already in the page.
	 */
	register(type: string, module: IslandModule<unknown>): void {
		this.modules.set(type, module);
		this.connect();
		this.scan(document.documentElement);
	}

	/**
	 * Settles a call with the answer of the server: the script of the Ajax response calls it, after
	 * Wicket replaced the components of the response.
	 */
	settle(envelope: IslandEnvelope): void {
		const pending = this.pending.get(envelope.call);
		if (!pending) {
			return;
		}
		this.pending.delete(envelope.call);
		if (envelope.ok) {
			pending.resolve(envelope.value);
		} else {
			pending.reject(new IslandCallError(envelope.error?.kind ?? 'error',
				envelope.error?.messages ?? []));
		}
	}

	private connect(): void {
		const api = wicket();
		if (this.connected || !api) {
			return;
		}
		this.connected = true;
		api.Event.subscribe('/dom/node/removing', (_event, element) => this.keep(element));
		api.Event.subscribe('/dom/node/added', (_event, element) => {
			if (element instanceof Element) {
				this.scan(element);
			}
		});
		api.Event.subscribe('/ajax/call/done', () => this.sweep());
	}

	/** Notes where the user is in the islands an Ajax response is about to take away. */
	private keep(element: unknown): void {
		if (!(element instanceof Element)) {
			return;
		}
		for (const island of this.mounted.values()) {
			if (element.contains(island.host)) {
				island.kept = snapshot(island.root);
			}
		}
	}

	private scan(element: Element): void {
		const hosts = Array.from(element.querySelectorAll<HTMLElement>(SELECTOR_HOST));
		if (element instanceof HTMLElement && element.matches(SELECTOR_HOST)) {
			hosts.unshift(element);
		}
		for (const host of hosts) {
			try {
				this.attach(host);
			} catch (e) {
				console.error(`Islands: cannot mount the island of ${host.id}`, e);
			}
		}
	}

	private attach(host: HTMLElement): void {
		const key = host.dataset.islandKey;
		const type = host.dataset.island;
		if (!key || !type) {
			return;
		}
		const existing = this.mounted.get(key);
		if (existing) {
			if (existing.host !== host && !existing.host.isConnected) {
				this.transfer(existing, host);
			}
			return;
		}
		const module = this.modules.get(type);
		if (!module) {
			// its bundle registers it once it runs
			return;
		}
		const island: MountedIsland = { type, key, host, root: rootOf(host), state: stateOf(host),
			abort: new AbortController() };
		this.mounted.set(key, island);
		try {
			island.instance = module.mount(island.root, this.contextOf(island));
		} catch (e) {
			this.mounted.delete(key);
			island.abort.abort();
			throw e;
		}
	}

	/**
	 * Moves a mounted island into the host Wicket rendered in place of its old one, puts the user
	 * back where they were in it, and gives it the new props.
	 */
	private transfer(island: MountedIsland, host: HTMLElement): void {
		rootOf(host).replaceWith(island.root);
		island.host = host;
		island.state = stateOf(host);
		if (island.kept) {
			restore(island.kept);
			island.kept = undefined;
		}
		island.instance?.update(island.state.props);
	}

	/** Unmounts the islands whose hosts are gone and did not come back. */
	private sweep(): void {
		for (const island of [...this.mounted.values()]) {
			island.kept = undefined;
			if (!island.host.isConnected) {
				this.mounted.delete(island.key);
				island.abort.abort();
				try {
					island.instance?.unmount();
				} catch (e) {
					console.error(`Islands: unmounting the island ${island.type} failed`, e);
				}
			}
		}
	}

	private contextOf(island: MountedIsland): IslandContext<unknown> {
		return {
			get props() {
				return island.state.props;
			},
			key: island.key,
			signal: island.abort.signal,
			call: <R>(name: string, payload?: unknown) =>
				this.call(island, name, payload) as Promise<R>
		};
	}

	private call(island: MountedIsland, name: string, payload: unknown): Promise<unknown> {
		const api = wicket();
		const ajax = island.state.ajax;
		if (island.abort.signal.aborted) {
			return Promise.reject(new IslandCallError('error', ['The island is no longer mounted.']));
		}
		if (!api || !ajax || !(island.state.calls ?? []).includes(name)) {
			return Promise.reject(new IslandCallError('invalid', [`No call ${name}.`]));
		}
		const id = String(++this.sequence);
		return new Promise((resolve, reject) => {
			this.pending.set(id, { resolve, reject });
			let redirected = false;
			api.Ajax.ajax({
				...ajax,
				ep: {
					'island-call': name,
					'island-call-id': id,
					'island-key': island.key,
					'island-payload': JSON.stringify(payload ?? null)
				},
				fh: [(_attributes: unknown, response: AjaxResponse | null) =>
					this.fail(id, response ? failureOf(response.status) : 'error')],
				coh: [(_attributes: unknown, response: AjaxResponse | null) => {
					redirected = Boolean(response?.getResponseHeader?.('Ajax-Location'));
				}],
				dh: [() => {
					if (redirected) {
						// the page goes, to the page of an expired session for example
						this.pending.delete(id);
					} else {
						this.fail(id, 'error');
					}
				}]
			});
		});
	}

	private fail(id: string, kind: IslandCallErrorKind): void {
		const pending = this.pending.get(id);
		if (pending) {
			this.pending.delete(id);
			pending.reject(new IslandCallError(kind));
		}
	}
}

declare global {
	interface Window {
		AntiliaIslands?: IslandRuntime;
	}
}

/**
 * @returns the runtime of the page, the one of the bundle that ran first
 */
export function islands(): IslandRuntime {
	const runtime = window.AntiliaIslands ??= new IslandRuntime();
	if (runtime.protocol !== ISLANDS_PROTOCOL) {
		console.error(`Islands: the page runs protocol ${runtime.protocol}, this bundle ` +
			`${ISLANDS_PROTOCOL}; build the bundles of the page together.`);
	}
	return runtime;
}

/**
 * Registers the module of a type of island with the runtime of the page.
 */
export function registerIsland<P>(type: string, module: IslandModule<P>): void {
	islands().register(type, module as IslandModule<unknown>);
}

function wicket(): WicketApi | undefined {
	return (window as { Wicket?: WicketApi }).Wicket;
}

function failureOf(status: number | undefined): IslandCallErrorKind {
	if (status === 403) {
		return 'forbidden';
	}
	return status ? 'error' : 'network';
}

function rootOf(host: HTMLElement): HTMLElement {
	const root = host.querySelector<HTMLElement>(SELECTOR_ROOT);
	if (!root) {
		throw new Error(`Islands: the host ${host.id} has no root element`);
	}
	return root;
}

function stateOf(host: HTMLElement): IslandState {
	const script = host.querySelector(SELECTOR_STATE);
	if (!script?.textContent) {
		throw new Error(`Islands: the host ${host.id} has no state`);
	}
	return JSON.parse(script.textContent) as IslandState;
}

/**
 * @returns how far the elements of an island are scrolled and what has the focus in it: taken out
 *          of the page, even for a moment, an element forgets both
 */
function snapshot(root: HTMLElement): Kept {
	const kept: Kept = { scrolls: [] };
	for (const element of [root, ...Array.from(root.querySelectorAll('*'))]) {
		if (element.scrollTop !== 0 || element.scrollLeft !== 0) {
			kept.scrolls.push({ element, top: element.scrollTop, left: element.scrollLeft });
		}
	}
	const active = document.activeElement;
	if (active instanceof HTMLElement && root.contains(active)) {
		const text = active instanceof HTMLTextAreaElement || active instanceof HTMLInputElement;
		kept.focus = text ? { element: active, start: selectionOf(active, 'start'),
			end: selectionOf(active, 'end'), direction: active.selectionDirection }
			: { element: active };
	}
	return kept;
}

function selectionOf(input: HTMLInputElement | HTMLTextAreaElement,
	edge: 'start' | 'end'): number | null {
	try {
		return edge === 'start' ? input.selectionStart : input.selectionEnd;
	} catch {
		// an input without a selection, a check box for one
		return null;
	}
}

function restore(kept: Kept): void {
	for (const { element, top, left } of kept.scrolls) {
		element.scrollTop = top;
		element.scrollLeft = left;
	}
	const focus = kept.focus;
	if (focus?.element.isConnected) {
		focus.element.focus({ preventScroll: true });
		const input = focus.element;
		if ((input instanceof HTMLTextAreaElement || input instanceof HTMLInputElement)
			&& focus.start != null && focus.end != null) {
			try {
				input.setSelectionRange(focus.start, focus.end, focus.direction ?? undefined);
			} catch {
				// an input without a selection
			}
		}
	}
}
