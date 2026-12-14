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
// @vitest-environment node

/*
 * The build of the widgets for Bails, scripts/build-bails.mjs: what dist/bails holds, which Bails copies as it is.
 */

import { beforeAll, describe, expect, test } from 'vitest';

import pkg from '../../package.json';
import { BANNER, build, LOOK_STYLES, WIDGETS } from '../../scripts/build-bails.mjs';
import client from '../../src/bails/bails-client.d.ts?raw';
import { ANTILIA_LOOK, BOOTSTRAP_LOOK, DAISYUI_LOOK, LOOK_ASPECTS, LOOK_ATTRIBUTE, LOOK_PARTS } from '../../src/look';
import themeEnum from '../../../../ui-components/src/main/java/com/antiliacode/widgets/theme/Theme.java?raw';

/** What manifest.json says. */
interface Manifest {
	widgets: Array<{ name: string; script: string | null; chunks: string[]; styles: string[] }>;
	looks: string;
	themes: string;
	lookStyles: Record<string, string>;
	table: string;
	client: string;
	fixtures: string[];
	files: Record<string, 'script' | 'chunk' | 'style'>;
}

let files: Map<string, string>;
let manifest: Manifest;

beforeAll(async () => {
	files = await build();
	manifest = JSON.parse(files.get('manifest.json')!) as Manifest;
}, 30_000);

/** The chunks a script imports itself. */
function imported(script: string): string[] {
	return [...files.get(script)!.matchAll(/from"\.\/(chunk-[\w-]+\.js)"/g)].map((match) => match[1]);
}

describe('the build for Bails', () => {
	test('makes a module and a style sheet of each widget, and the looks, each with the banner first', () => {
		for (const { name, script } of WIDGETS) {
			if (script === false) {
				expect(files.has(`${name}.js`), name).toBe(false);
			} else {
				expect(files.get(`${name}.js`)!.startsWith(BANNER), name).toBe(true);
			}
			expect(files.get(`${name}.css`)!.startsWith(BANNER), name).toBe(true);
		}
		expect(files.get('look.css')).toContain('.antilia-theme-browser');
		expect(files.get('look.css')).toContain('prefers-color-scheme:dark');
	});

	test('takes of the core only what the widgets import, in chunks they all import', () => {
		const scripts = [...files.keys()].filter((file) => file.endsWith('.js'));
		const chunks = scripts.filter((file) => file.startsWith('chunk-'));
		const reached = new Set(scripts.flatMap(imported));
		// a single module shares nothing: the data table's, since the dialog's is @antilia/rendered's (#243)
		const shared = WIDGETS.filter(({ script }) => script !== false).length > 1;

		expect(chunks.length > 0).toBe(shared);
		expect(chunks.filter((chunk) => !reached.has(chunk))).toEqual([]);
		for (const script of scripts) {
			expect(files.get(script), script).not.toMatch(/codemirror|tiptap|prosemirror/i);
		}
		// one mounter for all: the module that defines the attribute data-antilia-options is a chunk
		const mounters = scripts.filter((file) => files.get(file)!.includes('data-antilia-options'));
		expect(mounters).toHaveLength(1);
		expect(mounters[0]).toMatch(shared ? /^chunk-/ : /^data-table\.js$/);
	});

	test('lists in the manifest each widget with its module, the chunks it needs and its style sheet', () => {
		expect(manifest.widgets.map(({ name }) => name)).toEqual(WIDGETS.map(({ name }) => name));
		for (const widget of manifest.widgets) {
			if (widget.script === null) {
				expect(widget.chunks).toEqual([]);
			} else {
				expect(files.has(widget.script)).toBe(true);
				const needed = new Set<string>();
				const visit = (file: string) =>
					imported(file).forEach((chunk) => needed.has(chunk) || (needed.add(chunk), visit(chunk)));
				visit(widget.script);
				expect(widget.chunks).toEqual([...needed].sort());
			}
			expect(widget.styles.every((style) => files.has(style))).toBe(true);
		}
		expect(files.has(manifest.looks)).toBe(true);
		expect(files.has(manifest.themes)).toBe(true);
		expect(files.has(manifest.table)).toBe(true);
		expect(manifest.lookStyles).toEqual({ bootstrap: 'look-bootstrap.css', daisyui: 'look-daisyui.css' });
		expect(Object.values(manifest.lookStyles).every((style) => files.has(style))).toBe(true);
		expect(files.has(manifest.client)).toBe(true);
	});

	test('lists in the manifest every file Bails serves, with its kind', () => {
		const served = [...files.keys()].filter((file) => /\.(js|css)$/.test(file)).sort();

		expect(Object.keys(manifest.files)).toEqual(served);
		for (const [file, kind] of Object.entries(manifest.files)) {
			const expected = file.startsWith('chunk-') ? 'chunk' : file.endsWith('.css') ? 'style' : 'script';
			expect(kind, file).toBe(expected);
		}
	});

	test('carries the client types, and a fixture of each widget with a module, of the rows of a table and of the session guard', () => {
		const fixtures = [...files.keys()].filter((file) => file.startsWith('fixtures/')).sort();

		expect(manifest.fixtures).toEqual(fixtures);
		expect(fixtures).toEqual(
			[...WIDGETS.filter(({ script }) => script !== false).map(({ name }) => name), 'data-table-rows',
				'session-guard']
				.map((name) => `fixtures/${name}.json`)
				.sort()
		);
		for (const fixture of fixtures) {
			expect(() => JSON.parse(files.get(fixture)!), fixture).not.toThrow();
		}
		expect(files.get('bails-client.d.ts')).toBe(client);
	});

	test('copies the themes and the looks\' style sheets of ui-components, with no URL to a file of their own', () => {
		const themes = files.get('themes.css')!;

		expect(themes.startsWith(BANNER)).toBe(true);
		for (const [, name] of themeEnum.matchAll(/"antilia-theme-([a-z0-9-]+)"/g)) {
			expect(themes, name).toContain(`.antilia-theme-${name}`);
		}
		for (const { to } of Object.values(LOOK_STYLES)) {
			const css = files.get(to)!;
			expect(css.startsWith(BANNER), to).toBe(true);
			expect(css, to).toContain(`.antilia-look-${to.replace(/^look-|\.css$/g, '')}`);
			for (const [, url] of css.matchAll(/url\(\s*['"]?([^'")]*)/g)) {
				expect(url.startsWith('data:'), `${to}: ${url}`).toBe(true);
			}
		}
	});

	test('writes the table of the looks and the themes, as src/look.ts and ui-components have them', () => {
		const table = JSON.parse(files.get('looks.json')!);

		expect(table.attribute).toBe(LOOK_ATTRIBUTE);
		expect(table.aspects).toEqual(LOOK_ASPECTS);
		expect(table.parts).toEqual(LOOK_PARTS);
		expect(table.looks).toEqual([
			{ name: 'antilia', style: null, classes: ANTILIA_LOOK.classes },
			{ name: 'bootstrap', style: 'look-bootstrap.css', classes: BOOTSTRAP_LOOK.classes },
			{ name: 'daisyui', style: 'look-daisyui.css', classes: DAISYUI_LOOK.classes }
		]);
		// the themes of Java's Theme, in its order, dark where it says so
		const themes = [...themeEnum.matchAll(/\("antilia-theme-([a-z0-9-]+)"(, true)?\)/g)].map(([, name, dark]) => ({
			name,
			class: `antilia-theme-${name}`,
			dark: dark !== undefined
		}));
		expect(themes).toHaveLength(12);
		expect(table.themes).toEqual(themes);
	});

	test('gives the canvas the color scheme of the theme of the body, for every theme', () => {
		const table = JSON.parse(files.get('looks.json')!);
		const look = files.get('look.css')!;

		for (const theme of table.themes as Array<{ class: string; dark: boolean }>) {
			const scheme = new RegExp(`:root:has\\(>body\\.${theme.class}\\)\\{color-scheme:(\\w+)\\}`).exec(look);
			expect(scheme?.[1], theme.class).toBe(theme.dark ? 'dark' : 'light');
		}
		expect(look).toContain(':root:has(>body.antilia-theme-browser){color-scheme:light dark}');
	});

	test('makes the same files every time', async () => {
		const again = await build();

		expect([...again.keys()].sort()).toEqual([...files.keys()].sort());
		for (const [file, text] of again) {
			expect(text, file).toBe(files.get(file));
		}
	}, 30_000);

	test('goes into the packed @antilia/core', () => {
		expect(pkg.files).toContain('dist');
		expect(pkg.files.filter((entry) => entry.startsWith('!dist/bails'))).toEqual([]);
		expect(pkg.scripts.build).toContain('node scripts/build-bails.mjs');
	});
});
