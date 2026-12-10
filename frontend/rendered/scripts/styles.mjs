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
 * The style sheets of the widgets built into one file each, with what they import and the images they use inlined:
 * this package's build and @antilia/core's build for Bails both use it.
 */

import { build as esbuild } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

/** This package's folder. */
export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The style sheets. */
export const STYLES = join(ROOT, 'styles');

/** The themes and the looks' style sheets. */
export const THEME = join(STYLES, 'theme');

/** The table of the looks, in @antilia/core. */
const LOOK = join(ROOT, '..', 'core', 'src', 'look.ts');

/** The looks with a style sheet of their own, which the page brings with the framework's: the file each is built to. */
export const LOOK_STYLES = {
	bootstrap: { from: 'antilia-look-bootstrap.css', to: 'look-bootstrap.css' },
	daisyui: { from: 'antilia-look-daisyui.css', to: 'look-daisyui.css' }
};

/**
 * The widgets: the sheets of styles/ each takes, then those of styles/bails/ (own), and the sheet of styles/server/
 * for the markup a server writes (server).
 */
export const SHEETS = [
	{ name: 'autocomplete', styles: ['autocomplete.css', 'chips.css', 'scrollbar.css'], server: true },
	{ name: 'button', styles: ['button.css'] },
	{ name: 'chips', styles: ['autocomplete.css', 'chips.css', 'scrollbar.css'] },
	{ name: 'clipboard', styles: ['clipboard.css'], own: ['clipboard.css'], server: true },
	{ name: 'collapsible', styles: ['collapsible.css', 'button.css'] },
	{ name: 'data-table', styles: ['data-table.css'], server: true },
	{ name: 'date-picker', styles: ['date-picker.css'], server: true },
	{ name: 'dialog', styles: ['modal.css'] },
	{ name: 'dropdown', styles: ['dropdown.css', 'chips.css', 'scrollbar.css'], server: true },
	{ name: 'menu', styles: ['menu.css'] },
	{ name: 'notifications', styles: ['notifications.css'] },
	{ name: 'palette', styles: ['palette.css', 'scrollbar.css'], server: true },
	{ name: 'popover', styles: ['popover.css'], server: true },
	{ name: 'progress-bar', styles: ['progress-bar.css'] },
	{ name: 'scrollbar', styles: ['scrollbar.css'] },
	{ name: 'tabs', styles: ['tabs.css', 'menu.css'] },
	{ name: 'uploader', styles: ['button.css', 'progress-bar.css', 'upload.css'], server: true },
	{ name: 'wizard', styles: ['breadcrumb.css', 'wizard.css', 'button.css'] }
];

/**
 * @param {string} css a style sheet, which may import others
 * @param {string} banner the first line
 * @returns {Promise<string>} it with what it imports, minified
 */
export async function stylesheet(css, banner) {
	const built = await esbuild({
		stdin: { contents: css, loader: 'css', resolveDir: ROOT },
		bundle: true,
		minify: true,
		legalComments: 'none',
		charset: 'utf8',
		loader: { '.svg': 'dataurl' },
		banner: { css: banner },
		write: false,
		logLevel: 'silent'
	});
	return built.outputFiles[0].text;
}

/** @param {string[]} paths style sheets @returns {string} a sheet importing them */
function importing(paths) {
	return paths.map((path) => `@import ${JSON.stringify(path)};`).join('\n');
}

/**
 * The page's colors with the browser's dark ones, the declarations of the dark theme for the browser's choice when it
 * prefers dark colors, and the canvas's color scheme under each theme that look.css does not name itself.
 *
 * @param {string} css styles/bails/look.css
 * @param {Array<{ name: string, class: string, dark: boolean }>} themes the themes of antilia-theme.css
 */
export function looks(css, themes) {
	const dark = /\.antilia-theme-dark\s*\{([^}]*)\}/.exec(css);
	if (!dark) {
		throw new Error('styles/bails/look.css has no .antilia-theme-dark');
	}
	const canvas = themes
		.filter((theme) => !css.includes(`body.${theme.class})`))
		.map((theme) => `:root:has(> body.${theme.class}) {\n\tcolor-scheme: ${theme.dark ? 'dark' : 'light'};\n}\n`);
	return `${css}\n@media (prefers-color-scheme: dark) {\n.antilia-theme-browser {${dark[1]}}\n}\n${canvas.join('')}`;
}

/**
 * The themes of antilia-theme.css, in its order: each class that a rule of its own (the class alone, not inside
 * another element) gives a color scheme, and whether the last such rule makes it dark.
 *
 * @param {string} css antilia-theme.css
 * @returns {Array<{ name: string, class: string, dark: boolean }>} the themes
 */
export function themesOf(css) {
	const themes = new Map();
	const rules = css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{([^{}]*)\}/g);
	for (const [, selectors, body] of rules) {
		const scheme = /--antilia-theme-color-scheme\s*:\s*(light|dark)\s*;/.exec(body);
		if (!scheme) {
			continue;
		}
		for (const selector of selectors.split(',').map((part) => part.trim())) {
			const theme = /^\.antilia-theme-([a-z0-9-]+)$/.exec(selector);
			if (theme) {
				themes.set(theme[1], { name: theme[1], class: `antilia-theme-${theme[1]}`, dark: scheme[1] === 'dark' });
			}
		}
	}
	if (themes.size === 0) {
		throw new Error('antilia-theme.css has no theme');
	}
	return [...themes.values()];
}

/**
 * The table of the looks, from @antilia/core's src/look.ts, which esbuild builds for this script, and the themes.
 *
 * @param {Array<{ name: string, class: string, dark: boolean }>} themes the themes of antilia-theme.css
 * @returns {Promise<string>} looks.json
 */
export async function table(themes) {
	const built = await esbuild({
		entryPoints: [LOOK],
		bundle: true,
		format: 'esm',
		platform: 'neutral',
		write: false,
		logLevel: 'silent'
	});
	const source = Buffer.from(built.outputFiles[0].text).toString('base64');
	const { ANTILIA_LOOK, BOOTSTRAP_LOOK, DAISYUI_LOOK, LOOK_ASPECTS, LOOK_ATTRIBUTE, LOOK_PARTS } = await import(
		`data:text/javascript;base64,${source}`
	);
	const all = [ANTILIA_LOOK, BOOTSTRAP_LOOK, DAISYUI_LOOK].map((look) => ({
		name: look.name,
		style: LOOK_STYLES[look.name]?.to ?? null,
		classes: look.classes
	}));
	return `${JSON.stringify(
		{ attribute: LOOK_ATTRIBUTE, aspects: LOOK_ASPECTS, parts: LOOK_PARTS, looks: all, themes },
		null,
		'\t'
	)}\n`;
}

/**
 * Each widget's style sheet, <widget>.css; the page's colors, look.css; the themes, themes.css; the looks' style
 * sheets; and the table of the looks, looks.json.
 *
 * @param {string} banner the first line of every style sheet
 * @returns {Promise<Map<string, string>>} the files, by their names
 */
export async function styles(banner) {
	const files = new Map();
	for (const { name, styles: sheets, own = [] } of SHEETS) {
		const paths = [...sheets.map((sheet) => join(STYLES, sheet)), ...own.map((sheet) => join(STYLES, 'bails', sheet))];
		files.set(`${name}.css`, await stylesheet(importing(paths), banner));
	}
	const themes = themesOf(await readFile(join(THEME, 'antilia-theme.css'), 'utf8'));
	files.set('look.css', await stylesheet(looks(await readFile(join(STYLES, 'bails', 'look.css'), 'utf8'), themes), banner));
	files.set('themes.css', await stylesheet(importing([join(THEME, 'antilia-theme.css')]), banner));
	for (const { from, to } of Object.values(LOOK_STYLES)) {
		files.set(to, await stylesheet(importing([join(THEME, from)]), banner));
	}
	files.set('looks.json', await table(themes));
	return files;
}

/**
 * The sheets of styles/server/, for the markup a server writes, each as server/<widget>.css.
 *
 * @param {string} banner the first line of every style sheet
 * @returns {Promise<Map<string, string>>} the files, by their names
 */
export async function serverStyles(banner) {
	const files = new Map();
	for (const { name } of SHEETS.filter(({ server }) => server)) {
		files.set(`server/${name}.css`, await stylesheet(importing([join(STYLES, 'server', `${name}.css`)]), banner));
	}
	return files;
}
