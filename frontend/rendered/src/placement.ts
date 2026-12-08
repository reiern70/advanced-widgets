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

/* Where a bubble pointing at its trigger goes: the side asked, else one it fits on, slid into the window. */

/** A side of its trigger a bubble opens on. */
export type BubbleSide = 'top' | 'bottom' | 'left' | 'right';

/** Where a bubble opens: a side of its trigger and the edge it starts at, or auto for the side with the most room. */
export type BubblePlacement = 'top-left' | 'top-center' | 'top-right' | 'right-top' | 'right-center' |
	'right-bottom' | 'bottom-right' | 'bottom-center' | 'bottom-left' | 'left-bottom' | 'left-center' | 'left-top' |
	'auto';

/** Where along its side a bubble is: from the start edge of the trigger, centered, or the end. */
export type BubbleAlignment = 'start' | 'center' | 'end';

export const BUBBLE_PLACEMENTS: readonly BubblePlacement[] = ['top-left', 'top-center', 'top-right', 'right-top',
	'right-center', 'right-bottom', 'bottom-right', 'bottom-center', 'bottom-left', 'left-bottom', 'left-center',
	'left-top', 'auto'];

/** The box of a trigger in the window, as getBoundingClientRect gives it. */
export interface Box {
	readonly top: number;
	readonly bottom: number;
	readonly left: number;
	readonly right: number;
	readonly width: number;
	readonly height: number;
}

/** Where a bubble goes, in pixels of the window. */
export interface Placed {
	side: BubbleSide;
	align: BubbleAlignment;
	x: number;
	y: number;
	/** Where along its side the arrow points. */
	arrow: number;
	/** Whether it was pushed into the window, over its trigger. */
	cramped: boolean;
}

/** How far the bubble stays from its trigger, beyond its arrow, and from the edges, in pixels. */
const GAP = 10;
const MARGIN = 8;
/** How close to a corner of the bubble its arrow may come, in pixels. */
const ARROW_INSET = 14;
/** How far from its corner the arrow of a bubble along an edge of a small trigger is, in pixels. */
const ARROW_EDGE = 20;

const OPPOSITE: Record<BubbleSide, BubbleSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

const ALIGNMENTS: Record<string, BubbleAlignment> = { left: 'start', top: 'start', right: 'end', bottom: 'end' };

/** @returns the side and the alignment of a placement other than auto, bottom-center for one unknown */
function parse(placement: string): [BubbleSide, BubbleAlignment] {
	const [side, edge] = placement.split('-');
	if (!(side in OPPOSITE)) {
		return ['bottom', 'center'];
	}
	const vertical = side === 'top' || side === 'bottom';
	const along = edge && (vertical ? edge === 'left' || edge === 'right' : edge === 'top' || edge === 'bottom') ?
		ALIGNMENTS[edge] : 'center';
	return [side as BubbleSide, along];
}

/** @returns where a bubble of the size goes next to the trigger's box, in the window */
export function placeBubble(anchor: Box, width: number, height: number,
	viewport: { width: number; height: number }, placement: string): Placed {
	const room: Record<BubbleSide, number> = {
		top: anchor.top - MARGIN,
		bottom: viewport.height - anchor.bottom - MARGIN,
		left: anchor.left - MARGIN,
		right: viewport.width - anchor.right - MARGIN
	};
	const vertical = (side: BubbleSide) => side === 'top' || side === 'bottom';
	const needs = (side: BubbleSide) => (vertical(side) ? height : width) + GAP;
	const fits = (side: BubbleSide) => room[side] >= needs(side) &&
		(vertical(side) ? width <= viewport.width - 2 * MARGIN : height <= viewport.height - 2 * MARGIN);
	const byRoom = (sides: BubbleSide[]) => [...sides].sort((a, b) => room[b] - room[a]);
	let candidates: BubbleSide[];
	let along: BubbleAlignment;
	if (placement === 'auto') {
		candidates = byRoom(['bottom', 'top', 'right', 'left']);
		along = 'center';
	} else {
		let first: BubbleSide;
		[first, along] = parse(placement);
		candidates = [first, OPPOSITE[first], ...byRoom(vertical(first) ? ['left', 'right'] : ['top', 'bottom'])];
	}
	const side = candidates.find(fits) ?? candidates.reduce((best, each) =>
		room[each] - needs(each) > room[best] - needs(best) ? each : best);
	const clamp = (value: number, min: number, max: number) => Math.min(Math.max(value, min), Math.max(min, max));
	const upright = vertical(side);
	const start = upright ? anchor.left : anchor.top;
	const length = upright ? anchor.width : anchor.height;
	const size = upright ? width : height;
	const limit = (upright ? viewport.width : viewport.height) - size - MARGIN;
	const middle = start + length / 2;
	const offset = along === 'start' ? Math.min(start, middle - ARROW_EDGE) :
		along === 'end' ? Math.max(start + length - size, middle + ARROW_EDGE - size) : middle - size / 2;
	const position = clamp(offset, MARGIN, limit);
	const arrow = clamp(middle - position, ARROW_INSET, size - ARROW_INSET);
	const beside = side === 'bottom' ? anchor.bottom + GAP : side === 'top' ? anchor.top - GAP - height :
		side === 'right' ? anchor.right + GAP : anchor.left - GAP - width;
	const across = clamp(beside, MARGIN, (upright ? viewport.height - height : viewport.width - width) - MARGIN);
	const [x, y] = upright ? [position, across] : [across, position];
	return { side, align: along, x, y, arrow, cramped: Math.round(across) !== Math.round(beside) };
}
