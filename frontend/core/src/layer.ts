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
 * The layer at the end of the body of the page, where the dialog of Wicket's Modal and the
 * calendar of a date picker are shown while they are open. Where the page has them, a dialog in an
 * element making a stacking context, such as the panels of a tabbed panel, cannot rise above that
 * element's siblings, and a calendar in a box that scrolls or hides what overflows is cut off by
 * it. In the layer, above the whole page, neither happens.
 *
 * Layer.raise(element) moves an element into the layer, in an element of its own, its carrier,
 * and leaves a comment in its place. The carrier takes what the element took from the elements
 * around its place, unless the layer has it already: the look (data-antilia-look and the classes
 * antilia-look-<name>), the theme (the classes antilia-* of the element marked antilia-theme, and
 * the custom properties --antilia-theme-*, set through the CSSOM so that a strict Content Security
 * Policy lets them), the language and the direction, the color modes of Bootstrap (data-bs-theme)
 * and daisyUI (data-theme), and the font and color of the text. Other rules of a style sheet that
 * reach the element through the elements around its place do not reach it in the layer.
 *
 * The element keeps its id, and the page may update it in the layer. In a page that tells of its
 * updates, as Wicket does of those via Ajax, the element goes back to its place just before the
 * page replaces or removes it, so that its new version comes where the old one was; and when the
 * page removes its place, with an element around it, the element leaves the layer too. lower()
 * puts it back in its place.
 *
 * Layer.container says where the layer is: an element, its id, or a function giving it. By
 * default it is a <div class="antilia-layer"> the script makes at the end of the body, out of the
 * flow of the page; null leaves the dialogs and calendars where the page has them. The setting is
 * shared by every script of the components in the page; Wicket's scripts have it as Wicket.Layer.
 *
 * Layer.contains(container, node) tells whether a node is in an element, following the elements
 * in the layer back to their places: a dialog keeping the focus lets it go to the calendar of a
 * date picker in the dialog, which is in the layer.
 */

import { onRemoving, type Unsubscribe } from './host.js';
import { LOOK_ATTRIBUTE, THEME_PROPERTIES } from './look.js';

/** The class of the layer the script makes at the end of the body. */
export const LAYER_CLASS = 'antilia-layer';

/** The class of the element carrying an element in the layer. */
export const LAYER_CARRIER_CLASS = 'antilia-layer-carrier';

/** The class marking the element of a theme, as Wicket's ThemeBehavior writes it. */
const THEME_MARKER_CLASS = 'antilia-theme';

/** The attributes an element takes from those around it, which the carrier takes to the layer. */
const CONTEXT_ATTRIBUTES = ['lang', 'dir', 'data-bs-theme', 'data-theme'];

/** The properties of the text an element inherits, which the carrier takes to the layer. */
const TEXT_PROPERTIES = ['color', 'font-family', 'font-size', 'line-height'];

/**
 * Where the layer is: an element, its id, or a function giving it; undefined for the one the script
 * makes at the end of the body, null for none.
 */
export type LayerContainer = HTMLElement | string | (() => HTMLElement | null | undefined) | null |
	undefined;

/**
 * An element in the layer.
 */
export interface RaisedElement {
	/** The element. */
	readonly element: HTMLElement;
	/** The element carrying it in the layer. */
	readonly carrier: HTMLElement;
	/** @returns whether the element is still in the layer */
	isRaised(): boolean;
	/** Puts the element back in its place, and takes its carrier out of the layer. */
	lower(): void;
	/** Takes the element out of the page, with its carrier, and leaves its place empty. */
	remove(): void;
}

/**
 * What raising an element is told.
 */
export interface RaiseOptions {
	/**
	 * Called when the page removed the place of the element, with an element around it, and the
	 * element left the layer for good.
	 */
	onGone?: () => void;
}

interface Settings {
	container: LayerContainer;
}

/** The setting and the elements in the layer are shared by the scripts of the page. */
const SETTINGS = Symbol.for('antilia.layer.settings');

const RAISED = Symbol.for('antilia.layer.raised');

type Shared = typeof globalThis & { [SETTINGS]?: Settings };

type Carrier = HTMLElement & { [RAISED]?: RaisedElement & { place: Comment } };

function settings(): Settings {
	const shared = globalThis as Shared;
	shared[SETTINGS] ??= { container: undefined };
	return shared[SETTINGS];
}

/**
 * @returns the layer the script makes at the end of the body, the one there already if another
 *          script made it
 */
function defaultLayer(): HTMLElement | null {
	const body = document.body;
	if (!body) {
		return null;
	}
	let layer = Array.from(body.children).find((child): child is HTMLElement =>
		child instanceof HTMLElement && child.classList.contains(LAYER_CLASS));
	if (!layer) {
		layer = document.createElement('div');
		layer.className = LAYER_CLASS;
		// out of the flow: a body laid out as a flex box or a grid gets no other item, nor gap
		layer.style.position = 'absolute';
		layer.style.top = '0';
		layer.style.left = '0';
		layer.style.width = '0';
		layer.style.height = '0';
		body.append(layer);
	}
	return layer;
}

/**
 * @returns the classes of an element matching a pattern
 */
function classesOf(element: Element, pattern: RegExp): string[] {
	return Array.from(element.classList).filter((name) => pattern.test(name));
}

/**
 * Gives the carrier what an element in a place takes from the elements around it, unless the
 * layer has it already.
 *
 * @param place the element around the place, whose context is taken
 * @param carrier the carrier in the layer
 * @param layer the layer
 */
function takeContext(place: Element, carrier: HTMLElement, layer: HTMLElement): void {
	const outside = (holder: Element | null): Element | null =>
		holder && !holder.contains(layer) ? holder : null;
	const look = outside(place.closest(`[${LOOK_ATTRIBUTE}]`));
	if (look) {
		carrier.setAttribute(LOOK_ATTRIBUTE, look.getAttribute(LOOK_ATTRIBUTE) ?? '');
		carrier.classList.add(...classesOf(look, /^antilia-look-/));
	}
	const theme = outside(place.closest('.' + THEME_MARKER_CLASS));
	if (theme) {
		carrier.classList.add(...classesOf(theme, /^antilia-/));
	}
	CONTEXT_ATTRIBUTES.forEach((attribute) => {
		const holder = outside(place.closest(`[${attribute}]`));
		if (holder) {
			carrier.setAttribute(attribute, holder.getAttribute(attribute) ?? '');
		}
	});
	const here = getComputedStyle(place);
	const there = getComputedStyle(layer);
	[...THEME_PROPERTIES, ...TEXT_PROPERTIES].forEach((property) => {
		const value = here.getPropertyValue(property).trim();
		if (value && value !== there.getPropertyValue(property).trim()) {
			carrier.style.setProperty(property, value);
		}
	});
}

/**
 * @returns the carrier an element is in, if it is in the layer
 */
function carrierOf(node: Node | null): Carrier | null {
	const element = node instanceof Element ? node : node?.parentElement;
	let carrier = element?.closest<HTMLElement>('.' + LAYER_CARRIER_CLASS) as Carrier | null;
	while (carrier && !carrier[RAISED]) {
		carrier = carrier.parentElement?.closest<HTMLElement>('.' + LAYER_CARRIER_CLASS) as
			Carrier | null;
	}
	return carrier ?? null;
}

export const Layer = {

	/**
	 * Where the layer is: an element, its id, or a function giving it; by default (undefined) the
	 * <div class="antilia-layer"> the script makes at the end of the body; null for none, leaving
	 * every element where the page has it. Shared by the scripts of the components in the page.
	 */
	get container(): LayerContainer {
		return settings().container;
	},

	set container(container: LayerContainer) {
		settings().container = container;
	},

	/**
	 * @returns the layer, made at the end of the body if it is the default one; null when there is
	 *          none, or the element named is not in the page
	 */
	element(): HTMLElement | null {
		const container = settings().container;
		if (container === null) {
			return null;
		}
		if (container === undefined) {
			return defaultLayer();
		}
		const element = typeof container === 'function' ? container() :
			typeof container === 'string' ? document.getElementById(container) : container;
		return element?.isConnected ? element : null;
	},

	/**
	 * Moves an element into the layer, leaving a comment in its place.
	 *
	 * @param element an element in the page
	 * @param options what the element in the layer is told
	 * @returns the element in the layer; that of the element if it is there already; null when
	 *          there is no layer, the element is not in the page, or the layer is in the element.
	 *          An element in another one in the layer, the calendar of a date picker in a dialog
	 *          there, gets a carrier of its own after the other's, above it.
	 */
	raise(element: HTMLElement, options: RaiseOptions = {}): RaisedElement | null {
		const existing = Layer.raisedOf(element);
		if (existing) {
			return existing;
		}
		const layer = Layer.element();
		const parent = element.parentElement;
		if (!layer || !parent || parent === layer || !element.isConnected ||
			element.contains(layer)) {
			return null;
		}
		const carrier: Carrier = document.createElement('div');
		carrier.className = LAYER_CARRIER_CLASS;
		takeContext(parent, carrier, layer);
		const place = document.createComment(LAYER_CARRIER_CLASS);
		element.replaceWith(place);
		carrier.append(element);
		layer.append(carrier);

		let raised = true;
		const watches: Unsubscribe[] = [];
		const stop = () => {
			raised = false;
			watches.forEach((unsubscribe) => unsubscribe());
			watches.length = 0;
			delete carrier[RAISED];
		};
		const handle = {
			element,
			carrier,
			place,
			isRaised: () => raised,
			lower(): void {
				if (!raised) {
					return;
				}
				stop();
				if (place.parentNode) {
					place.replaceWith(element);
				} else {
					element.remove();
				}
				carrier.remove();
			},
			remove(): void {
				if (!raised) {
					return;
				}
				stop();
				place.remove();
				carrier.remove();
			}
		};
		carrier[RAISED] = handle;
		// the page replacing or removing the element does it in its place
		watches.push(onRemoving(element, () => handle.lower()));
		// the page removing the place, the element goes away with it
		watches.push(onRemoving(place, () => {
			handle.remove();
			options.onGone?.();
		}));
		return handle;
	},

	/**
	 * @param element an element
	 * @returns the element in the layer, if it is there, raised by itself
	 */
	raisedOf(element: Element): RaisedElement | null {
		const carrier = element.parentElement as Carrier | null;
		const raised = carrier?.classList.contains(LAYER_CARRIER_CLASS) ? carrier[RAISED] : undefined;
		return raised && raised.element === element ? raised : null;
	},

	/**
	 * @param node a node
	 * @returns the place in the page of the element in the layer the node is in, the comment left
	 *          there; null when the node is not in the layer
	 */
	placeOf(node: Node | null): Node | null {
		return carrierOf(node)?.[RAISED]?.place ?? null;
	},

	/**
	 * Tells whether a node is in an element, or in an element in the layer whose place is in it:
	 * the calendar of a date picker in a dialog is in the dialog, wherever it is shown.
	 *
	 * @param container an element
	 * @param node a node
	 */
	contains(container: Node, node: Node | null): boolean {
		const seen = new Set<Node>();
		let current = node;
		while (current && !seen.has(current)) {
			if (container.contains(current)) {
				return true;
			}
			seen.add(current);
			current = Layer.placeOf(current);
		}
		return false;
	}
};
