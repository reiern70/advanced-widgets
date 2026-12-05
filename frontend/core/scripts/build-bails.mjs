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
 * dist/bails, which the packed @antilia/core carries and Bails copies into its crate bails-widgets as they are:
 *
 * - <widget>.js: an ES module per widget, from src/bails/widgets/<widget>.ts, with what it takes of the core; the
 *   code the widgets share goes into chunk-<hash>.js, named by a hash of its content, so a page has one mounter and
 *   one host of the core whatever widgets it loads;
 * - <widget>.css: each widget's style sheet, the core's in styles/ and then the glue's own in styles/bails/;
 * - look.css: the looks, light, dark and the browser's, from styles/bails/look.css;
 * - fixtures/<name>.json: examples of the JSON the Rust side of the widgets writes, which the glue's tests start the
 *   widgets with and Bails' tests compare its structs with; bails-client.d.ts: what the glue knows of the Bails client;
 * - manifest.json: the widgets, each with its module, the chunks it imports and its style sheets; the looks; the
 *   fixtures; and every file Bails serves, with its kind: script, chunk or style.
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
	files.set('look.css', await stylesheet(looks(await readFile(join(root, 'styles', 'bails', 'look.css'), 'utf8'))));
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
 * The looks with the browser's dark one: the declarations of the dark look for the browser's, when it prefers dark
 * colors.
 *
 * @param {string} css styles/bails/look.css
 */
function looks(css) {
	const dark = /\.antilia-theme-dark\s*\{([^}]*)\}/.exec(css);
	if (!dark) {
		throw new Error('styles/bails/look.css has no .antilia-theme-dark');
	}
	return `${css}\n@media (prefers-color-scheme: dark) {\n.antilia-theme-browser {${dark[1]}}\n}\n`;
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
