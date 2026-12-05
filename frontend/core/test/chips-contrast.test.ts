/// <reference types="vite/client" />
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

import { describe, expect, it } from 'vitest';

import { THEME_PROPERTIES } from '../src/look.js';
import chips from '../styles/chips.css?raw';
import themeCss from '../../../ui-components/src/main/java/com/antiliacode/widgets/theme/antilia-theme.css?raw';
import bootstrapLook from '../../../ui-components/src/main/java/com/antiliacode/widgets/theme/antilia-look-bootstrap.css?raw';
import daisyuiLook from '../../../ui-components/src/main/java/com/antiliacode/widgets/theme/antilia-look-daisyui.css?raw';

/*
 * The contrast of the text of the chips to the chips, in every theme of ui-components (#198):
 * the colors are worked out from the style sheets as a browser does, through var() and
 * color-mix(in srgb, ...), which jsdom does not compute.
 */

type Rgb = readonly [number, number, number];

type Declarations = Readonly<Record<string, string>>;

/** WCAG's minimum contrast of normal text to its background (level AA). */
const AA = 4.5;

/**
 * @returns the rules of a style sheet: their selectors, as written, and their declarations, each
 *          value on one line
 */
function rules(css: string): { selector: string, declarations: Declarations }[] {
	return [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g)]
		.map(([, selector, body]) => ({
			selector: selector.trim().replace(/\s+/g, ' '),
			declarations: Object.fromEntries([...body.matchAll(/([-a-z0-9]+)\s*:\s*([^;]+);/g)]
				.map(([, name, value]) => [name, value.trim().replace(/\s+/g, ' ')]))
		}));
}

/** @returns the declarations of the rule of the selector given */
function rule(css: string, selector: string): Declarations {
	const found = rules(css).find((each) => each.selector === selector);
	expect(found, selector).toBeDefined();
	return found!.declarations;
}

/** @returns the arguments of a function, split at the commas outside the parentheses in them */
function args(text: string): string[] {
	const result: string[] = [];
	let depth = 0;
	let start = 0;
	[...text].forEach((char, index) => {
		if (char === '(') {
			depth++;
		} else if (char === ')') {
			depth--;
		} else if (char === ',' && depth === 0) {
			result.push(text.slice(start, index).trim());
			start = index + 1;
		}
	});
	return [...result, text.slice(start).trim()];
}

/**
 * @returns the color of a value: a hexadecimal color, var() taking the custom properties given,
 *          or color-mix() in sRGB of two opaque colors
 */
function color(value: string, properties: Declarations): Rgb {
	const call = /^([a-z-]+)\((.*)\)$/s.exec(value.trim());
	if (call?.[1] === 'var') {
		const [name, ...fallback] = args(call[2]);
		const own = properties[name];
		if (own === undefined && !fallback.length) {
			throw new Error(name + ' is not set');
		}
		return color(own ?? fallback.join(','), properties);
	}
	if (call?.[1] === 'color-mix') {
		const [space, first, second] = args(call[2]);
		expect(space).toBe('in srgb');
		const [a, aShare] = share(first);
		const [b, bShare] = share(second);
		const weight = aShare ?? (bShare === undefined ? 50 : 100 - bShare);
		const colorA = color(a, properties);
		const colorB = color(b, properties);
		return colorA.map((channel, index) => (channel * weight + colorB[index] * (100 - weight)) /
			100) as unknown as Rgb;
	}
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
	if (!hex) {
		throw new Error('not a color worked out here: ' + value);
	}
	const digits = hex[1].length === 3 ? [...hex[1]].map((digit) => digit + digit) :
		hex[1].match(/../g)!;
	return digits.map((pair) => parseInt(pair, 16)) as unknown as Rgb;
}

/** @returns the color of an argument of color-mix() and its share in percent, if given */
function share(argument: string): [string, number | undefined] {
	const match = /^(.*?)(?:\s+([0-9.]+)%)?$/s.exec(argument)!;
	return [match[1], match[2] === undefined ? undefined : Number(match[2])];
}

/** @returns WCAG's relative luminance of a color */
function luminance(rgb: Rgb): number {
	const [r, g, b] = rgb.map((channel) => {
		const value = channel / 255;
		return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** @returns WCAG's contrast ratio of two colors, from 1 to 21 */
function contrast(a: Rgb, b: Rgb): number {
	const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (lighter + 0.05) / (darker + 0.05);
}

/** The themes of ui-components with colors of their own: every one but Bootstrap's. */
const THEMES = rules(themeCss)
	.filter(({ selector, declarations }) => /^\.antilia-theme-[a-z-]+$/.test(selector) &&
		declarations['--antilia-theme-primary']?.startsWith('#'))
	.map(({ selector, declarations }) => [selector.slice(1), declarations] as const);

/** The colors of Bootstrap 5.3 that the Bootstrap themes take, in its light and dark modes. */
const BOOTSTRAP = {
	light: { '--bs-primary': '#0d6efd', '--bs-body-bg': '#ffffff',
		'--bs-primary-text-emphasis': '#052c65' },
	dark: { '--bs-primary': '#0d6efd', '--bs-body-bg': '#212529',
		'--bs-primary-text-emphasis': '#6ea8fe' }
};

const CHIP = rule(chips, '.antilia-chip');

/** @returns the text and the background of a chip in a theme */
function chip(theme: Declarations): { text: Rgb, background: Rgb } {
	return { text: color(CHIP.color, theme), background: color(CHIP.background, theme) };
}

describe('the text of the chips in the themes (#198)', () => {
	it('knows the light and the dark themes', () => {
		const names = THEMES.map(([name]) => name);
		expect(names).toContain('antilia-theme-default');
		expect(names).toContain('antilia-theme-dark');
		expect(names.length).toBeGreaterThan(5);
	});

	it.each(THEMES)('is readable on a chip in %s', (_name, theme) => {
		const { text, background } = chip(theme);
		expect(contrast(text, background)).toBeGreaterThanOrEqual(AA);
	});

	it('is light on a dark chip in the dark theme, and dark on a light one in the default', () => {
		const dark = chip(Object.fromEntries(THEMES)['antilia-theme-dark']);
		expect(luminance(dark.text)).toBeGreaterThan(luminance(dark.background));
		const light = chip(Object.fromEntries(THEMES)['antilia-theme-default']);
		expect(luminance(light.text)).toBeLessThan(luminance(light.background));
	});

	it.each(THEMES)('is readable on the surface, behind the chip counting the others, in %s',
		(_name, theme) => {
			expect(rule(chips, '.antilia-chip-more').background).toBe('transparent');
			expect(contrast(color(CHIP.color, theme), color('var(--antilia-theme-surface)', theme)))
				.toBeGreaterThanOrEqual(AA);
		});

	it.each(Object.entries(BOOTSTRAP))('is readable on a chip in Bootstrap\'s %s mode',
		(_mode, bootstrap) => {
			const theme = { ...rules(themeCss).find(({ selector }) =>
				selector.startsWith('.antilia-theme-bootstrap,'))!.declarations, ...bootstrap };
			const { text, background } = chip(theme);
			expect(contrast(text, background)).toBeGreaterThanOrEqual(AA);
		});

	it('is the dark primary color in a theme of one\'s own without the primary color as text',
		() => {
			expect(color(CHIP.color, { '--antilia-theme-primary-dark': '#123456' }))
				.toEqual([0x12, 0x34, 0x56]);
		});

	it('is taken from the place of a dialog or a calendar shown in the layer, or a popover', () => {
		expect(THEME_PROPERTIES).toContain('--antilia-theme-primary-text');
	});
});

/** The style sheets of the core, by their paths. */
const STYLES = import.meta.glob<string>('../styles/*.css',
	{ query: '?raw', import: 'default', eager: true });

/** @returns whether a property colors text, rather than a border or a background */
function colorsText(property: string): boolean {
	return property === 'color' || property === '--ant-button-fg' || property.endsWith('-fg') ||
		(property.endsWith('-color') && !/(border|bg|background|outline|shadow)-color$/.test(property));
}

describe('the dark primary color (#198)', () => {
	it('colors no text of the components, as it is dark in a dark theme too', () => {
		const sheets: Record<string, string> = { ...STYLES,
			'antilia-look-bootstrap.css': bootstrapLook, 'antilia-look-daisyui.css': daisyuiLook };
		expect(Object.keys(STYLES)).toContain('../styles/chips.css');
		const offending = Object.entries(sheets).flatMap(([path, css]) => rules(css)
			.flatMap(({ selector, declarations }) => Object.entries(declarations)
				.filter(([property, value]) => colorsText(property) &&
					value.startsWith('var(--antilia-theme-primary-dark'))
				.map(([property]) => path + ' ' + selector + ' ' + property)));
		expect(offending).toEqual([]);
	});
});
