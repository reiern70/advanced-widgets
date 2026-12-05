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
import { BANNER, build, WIDGETS } from '../../scripts/build-bails.mjs';
import client from '../../src/bails/bails-client.d.ts?raw';

/** What manifest.json says. */
interface Manifest {
	widgets: Array<{ name: string; script: string | null; chunks: string[]; styles: string[] }>;
	looks: string;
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

		expect(chunks.length).toBeGreaterThan(0);
		expect(chunks.filter((chunk) => !reached.has(chunk))).toEqual([]);
		for (const script of scripts) {
			expect(files.get(script), script).not.toMatch(/codemirror|tiptap|prosemirror/i);
		}
		// one mounter for all: the module that defines the attribute data-antilia-options is a chunk
		const mounters = scripts.filter((file) => files.get(file)!.includes('data-antilia-options'));
		expect(mounters).toHaveLength(1);
		expect(mounters[0]).toMatch(/^chunk-/);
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

	test('carries the client types, and a fixture of each widget with a module and of the rows of a table', () => {
		const fixtures = [...files.keys()].filter((file) => file.startsWith('fixtures/')).sort();

		expect(manifest.fixtures).toEqual(fixtures);
		expect(fixtures).toEqual(
			[...WIDGETS.filter(({ script }) => script !== false).map(({ name }) => name), 'data-table-rows']
				.map((name) => `fixtures/${name}.json`)
				.sort()
		);
		for (const fixture of fixtures) {
			expect(() => JSON.parse(files.get(fixture)!), fixture).not.toThrow();
		}
		expect(files.get('bails-client.d.ts')).toBe(client);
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
