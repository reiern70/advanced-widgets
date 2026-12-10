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
 * Builds the style sheets into dist/css, for servers that take them built, as Bails does: each widget's, the server's
 * sheets of the widgets that have one, the page's colors, the themes, the looks' sheets, the table of the looks and
 * manifest.json, which lists them. It bundles the modules into dist/modules, each a file that imports nothing, for
 * servers that serve them or put them into their own. npm pack then packs the package into target/.
 *
 *     node scripts/build.mjs     writes dist/css and dist/modules, and makes target/
 */

import { build as esbuild } from 'esbuild';
import { execFileSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { LOOK_STYLES, ROOT, serverStyles, SHEETS, styles } from './styles.mjs';

/** Where the build goes. */
export const OUT = join(ROOT, 'dist', 'css');

/** Where the bundled modules go. */
export const MODULES_OUT = join(ROOT, 'dist', 'modules');

/** The modules bundled for servers, each a path in src/ without .ts, and in dist/modules with .js. */
export const MODULES = ['autocomplete', 'button', 'clipboard', 'collapsible', 'data-table', 'date-picker', 'dialog', 'dropdown', 'menu', 'notifications', 'palette', 'popover', 'scrollbar', 'tabs', 'uploader', 'adapters/bails', 'adapters/wicket'];

/** Where npm packs the package. */
const TARGET = join(ROOT, 'target');

/** The first line of every style sheet and module. */
export const BANNER =
	'/* Advanced Widgets (https://github.com/reiern70/advanced-widgets), @antilia/rendered, built by scripts/build.mjs. ' +
	'Apache-2.0. */';

/**
 * @returns {Promise<Map<string, string>>} the built files, by their paths in dist/css
 */
export async function build() {
	const files = new Map([...(await styles(BANNER)), ...(await serverStyles(BANNER))]);
	const manifest = {
		widgets: SHEETS.map(({ name, server }) => ({
			name,
			styles: [`${name}.css`],
			server: server ? [`server/${name}.css`] : []
		})),
		looks: 'look.css',
		themes: 'themes.css',
		lookStyles: Object.fromEntries(Object.entries(LOOK_STYLES).map(([look, { to }]) => [look, to])),
		table: 'looks.json',
		files: Object.fromEntries(
			[...files.keys()].filter((file) => file.endsWith('.css')).sort().map((file) => [file, 'style'])
		)
	};
	files.set('manifest.json', `${JSON.stringify(manifest, null, '\t')}\n`);
	return files;
}

/**
 * Writes the built files into dist/css, which it empties first.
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

/**
 * @returns {Promise<Map<string, string>>} the modules, each with what it imports in it and one export at its end, by
 *          their paths in dist/modules
 */
export async function modules() {
	const files = new Map();
	for (const module of MODULES) {
		const built = await esbuild({
			entryPoints: [join(ROOT, 'src', `${module}.ts`)],
			bundle: true,
			format: 'esm',
			platform: 'browser',
			target: 'es2020',
			charset: 'utf8',
			legalComments: 'none',
			banner: { js: BANNER },
			write: false,
			logLevel: 'silent'
		});
		files.set(`${module}.js`, built.outputFiles[0].text);
	}
	return files;
}

/**
 * Writes the modules into dist/modules, which it empties first.
 *
 * @param {Map<string, string>} files the modules
 */
export async function writeModules(files) {
	await rm(MODULES_OUT, { recursive: true, force: true });
	for (const [file, text] of files) {
		await mkdir(dirname(join(MODULES_OUT, file)), { recursive: true });
		await writeFile(join(MODULES_OUT, file), text);
	}
}

/**
 * @returns {string[]} the paths of the files npm packs, as npm pack --dry-run tells them
 */
export function packed() {
	const npm = process.env.npm_execpath;
	const args = ['pack', '--dry-run', '--json', '--ignore-scripts'];
	const json = npm
		? execFileSync(process.execPath, [npm, ...args], { cwd: ROOT, encoding: 'utf8' })
		: execFileSync('npm', args, { cwd: ROOT, encoding: 'utf8' });
	return JSON.parse(json)[0].files.map(({ path }) => path);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
	const files = await build();
	await write(files);
	const bundled = await modules();
	await writeModules(bundled);
	await mkdir(TARGET, { recursive: true });
	console.log(`Built ${files.size} files into ${OUT} and ${bundled.size} into ${MODULES_OUT}`);
}
