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
 * Builds the widgets for Bails (https://github.com/reiern70/bails) from the core and its glue in src/bails, into
 * dist/bails, which the packed @antilia/core carries and Bails copies into its crate antilia-widgets as they are:
 *
 * - <widget>.js: an ES module per widget, from src/bails/widgets/<widget>.ts, with what it takes of the core; the
 *   code the widgets share goes into chunk-<hash>.js, named by a hash of its content, so a page has one mounter and
 *   one host of the core whatever widgets it loads;
 * - <widget>.css: each widget's style sheet, the core's in styles/ and then the glue's own in styles/bails/;
 * - look.css: the page's colors under a theme, the browser's choice of theme, and the canvas's color scheme under each
 *   theme, from styles/bails/look.css;
 * - themes.css: the twelve themes of ui-components, its antilia-theme.css as it is;
 * - look-bootstrap.css and look-daisyui.css: the style sheets of the Bootstrap and daisyUI looks of ui-components,
 *   antilia-look-bootstrap.css and antilia-look-daisyui.css, with the icons they use inlined; the page brings
 *   Bootstrap's or daisyUI's own style sheet, as a Wicket page does;
 * - looks.json: the table of the looks, src/look.ts: the aspects, the aspect of every part and the classes each look
 *   gives it, each look's style sheet, and the themes, each with its class and whether it is dark;
 * - fixtures/<name>.json: examples of the JSON the Rust side of the widgets writes, which the glue's tests start the
 *   widgets with and Bails' tests compare its structs with; bails-client.d.ts: what the glue knows of the Bails client;
 * - manifest.json: the widgets, each with its module, the chunks it imports and its style sheets; the looks, the
 *   themes, the looks' style sheets and their table; the fixtures; and every file Bails serves, with its kind: script,
 *   chunk or style.
 *
 * The files of ui-components stay where they are, for Wicket: this build copies them.
 *
 *     node scripts/build-bails.mjs     writes dist/bails
 */

import { build as esbuild } from 'esbuild';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Where the build goes. */
export const OUT = join(root, 'dist', 'bails');

/** The sources of the glue. */
const GLUE = join(root, 'src', 'bails');

/** The themes and the looks' style sheets of ui-components. */
const THEME = join(root, '..', '..', 'ui-components', 'src', 'main', 'java', 'com', 'antiliacode', 'widgets', 'theme');

/** The looks with a style sheet of their own, which the page brings with the framework's: the file each is built to. */
export const LOOK_STYLES = {
	bootstrap: { from: 'antilia-look-bootstrap.css', to: 'look-bootstrap.css' },
	daisyui: { from: 'antilia-look-daisyui.css', to: 'look-daisyui.css' }
};

/**
 * The widgets: each its module, src/bails/widgets/<name>.ts, the style sheets of the core it takes, from styles/,
 * and those of the glue, from styles/bails/, after them; a widget the server draws alone, as the wizard, has no
 * module (script: false).
 */
export const WIDGETS = [
	{ name: 'autocomplete', styles: ['autocomplete.css', 'chips.css', 'scrollbar.css'] },
	{ name: 'chips', styles: ['autocomplete.css', 'chips.css', 'scrollbar.css'] },
	{ name: 'clipboard', styles: ['clipboard.css'], own: ['clipboard.css'] },
	{ name: 'data-table', styles: ['data-table.css'] },
	{ name: 'date-picker', styles: ['date-picker.css'] },
	{ name: 'dialog', styles: ['modal.css'] },
	{ name: 'dropdown', styles: ['dropdown.css', 'chips.css', 'scrollbar.css'] },
	{ name: 'menu', styles: ['menu.css'] },
	{ name: 'notifications', styles: ['notifications.css'] },
	{ name: 'tabs', styles: ['tabs.css', 'menu.css'], own: ['tabs.css'] },
	{ name: 'uploader', styles: ['button.css', 'progress-bar.css', 'upload.css'] },
	{ name: 'wizard', styles: ['wizard.css', 'button.css'], script: false }
];

/** The first line of every script and style sheet. */
export const BANNER =
	'/* Advanced Widgets (https://github.com/reiern70/advanced-widgets) for Bails, built from frontend/core by ' +
	'scripts/build-bails.mjs. Apache-2.0. */';

/**
 * @returns {Promise<Map<string, string>>} the built files, by their paths in dist/bails
 */
export async function build() {
	const files = new Map();
	const scripts = await esbuild({
		absWorkingDir: root,
		entryPoints: WIDGETS.filter(({ script }) => script !== false).map(({ name }) => ({
			in: join(GLUE, 'widgets', `${name}.ts`),
			out: name
		})),
		bundle: true,
		splitting: true,
		format: 'esm',
		target: 'es2022',
		minify: true,
		legalComments: 'none',
		charset: 'utf8',
		banner: { js: BANNER },
		entryNames: '[name]',
		chunkNames: 'chunk-[hash]',
		outdir: 'out',
		write: false,
		metafile: true,
		logLevel: 'silent'
	});
	for (const file of scripts.outputFiles) {
		files.set(file.path.split('/').pop(), file.text);
	}
	for (const { name, styles, own = [] } of WIDGETS) {
		const css = [
			...styles.map((style) => join(root, 'styles', style)),
			...own.map((style) => join(root, 'styles', 'bails', style))
		].map((path) => `@import ${JSON.stringify(path)};`);
		files.set(`${name}.css`, await stylesheet(css.join('\n')));
	}
	const themeCss = await readFile(join(THEME, 'antilia-theme.css'), 'utf8');
	const themes = themesOf(themeCss);
	files.set(
		'look.css',
		await stylesheet(looks(await readFile(join(root, 'styles', 'bails', 'look.css'), 'utf8'), themes))
	);
	files.set('themes.css', await stylesheet(`@import ${JSON.stringify(join(THEME, 'antilia-theme.css'))};`));
	for (const { from, to } of Object.values(LOOK_STYLES)) {
		files.set(to, await stylesheet(`@import ${JSON.stringify(join(THEME, from))};`));
	}
	files.set('looks.json', await table(themes));
	files.set('bails-client.d.ts', await readFile(join(GLUE, 'bails-client.d.ts'), 'utf8'));
	const fixtures = (await readdir(join(GLUE, 'fixtures'))).filter((file) => file.endsWith('.json')).sort();
	for (const fixture of fixtures) {
		files.set(`fixtures/${fixture}`, await readFile(join(GLUE, 'fixtures', fixture), 'utf8'));
	}
	files.set('manifest.json', manifest(files, scripts.metafile, fixtures));
	return files;
}

/**
 * @param {string} css a style sheet, which may import others
 * @returns {Promise<string>} it with what it imports, minified
 */
async function stylesheet(css) {
	const built = await esbuild({
		stdin: { contents: css, loader: 'css', resolveDir: root },
		bundle: true,
		minify: true,
		legalComments: 'none',
		charset: 'utf8',
		loader: { '.svg': 'dataurl' },
		banner: { css: BANNER },
		write: false,
		logLevel: 'silent'
	});
	return built.outputFiles[0].text;
}

/**
 * The page's colors with the browser's dark ones, the declarations of the dark theme for the browser's choice when it
 * prefers dark colors, and the canvas's color scheme under each theme that look.css does not name itself.
 *
 * @param {string} css styles/bails/look.css
 * @param {Array<{ name: string, class: string, dark: boolean }>} themes the themes of antilia-theme.css
 */
function looks(css, themes) {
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
 * The table of the looks, from src/look.ts, which esbuild builds for this script, and the themes.
 *
 * @param {Array<{ name: string, class: string, dark: boolean }>} themes the themes of antilia-theme.css
 * @returns {Promise<string>} looks.json
 */
async function table(themes) {
	const built = await esbuild({
		entryPoints: [join(root, 'src', 'look.ts')],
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
	const looks = [ANTILIA_LOOK, BOOTSTRAP_LOOK, DAISYUI_LOOK].map((look) => ({
		name: look.name,
		style: LOOK_STYLES[look.name]?.to ?? null,
		classes: look.classes
	}));
	return `${JSON.stringify(
		{ attribute: LOOK_ATTRIBUTE, aspects: LOOK_ASPECTS, parts: LOOK_PARTS, looks, themes },
		null,
		'\t'
	)}\n`;
}

/**
 * @param {Map<string, string>} files the built files
 * @param {import('esbuild').Metafile} metafile what esbuild tells of the scripts it built
 * @param {string[]} fixtures the names of the fixtures
 * @returns {string} the manifest, as JSON
 */
function manifest(files, metafile, fixtures) {
	/** The chunks each script imports, by its name. */
	const imports = new Map(
		Object.entries(metafile.outputs).map(([path, output]) => [
			path.split('/').pop(),
			output.imports.filter(({ kind }) => kind === 'import-statement').map(({ path }) => path.split('/').pop())
		])
	);
	/** The chunks a script imports, and those they import. */
	const chunks = (script) => {
		const found = new Set();
		const visit = (file) => {
			for (const chunk of imports.get(file) ?? []) {
				if (!found.has(chunk)) {
					found.add(chunk);
					visit(chunk);
				}
			}
		};
		visit(script);
		return [...found].sort();
	};
	const kinds = Object.fromEntries(
		[...files.keys()]
			.filter((file) => file.endsWith('.js') || file.endsWith('.css'))
			.sort()
			.map((file) => [file, file.startsWith('chunk-') ? 'chunk' : file.endsWith('.css') ? 'style' : 'script'])
	);
	const widgets = WIDGETS.map(({ name, script }) => ({
		name,
		script: script === false ? null : `${name}.js`,
		chunks: script === false ? [] : chunks(`${name}.js`),
		styles: [`${name}.css`]
	}));
	return `${JSON.stringify(
		{
			widgets,
			looks: 'look.css',
			themes: 'themes.css',
			lookStyles: Object.fromEntries(Object.entries(LOOK_STYLES).map(([look, { to }]) => [look, to])),
			table: 'looks.json',
			client: 'bails-client.d.ts',
			fixtures: fixtures.map((fixture) => `fixtures/${fixture}`),
			files: kinds
		},
		null,
		'\t'
	)}\n`;
}

/**
 * Writes the built files into dist/bails, which it empties first.
 *
 * @param {Map<string, string>} files the built files
 */
export async function write(files) {
	await rm(OUT, { recursive: true, force: true });
	for (const [file, text] of files) {
		await mkdir(dirname(join(OUT, file)), { recursive: true });
		await writeFile(join(OUT, file), text);
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const files = await build();
	await write(files);
	console.log(`Built ${WIDGETS.length} widgets for Bails into ${OUT}: ${files.size} files`);
}
