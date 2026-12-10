// @vitest-environment node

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

import { beforeAll, describe, expect, test } from 'vitest';

import core from '../../core/package.json';
import { BANNER as CORE_BANNER, build as buildForBails } from '../../core/scripts/build-bails.mjs';
import pkg from '../package.json';
import { BANNER, build, MODULES, modules, packed } from '../scripts/build.mjs';
import { SHEETS } from '../scripts/styles.mjs';

/** What manifest.json says. */
interface Manifest {
	widgets: Array<{ name: string; styles: string[]; server: string[] }>;
	looks: string;
	themes: string;
	lookStyles: Record<string, string>;
	table: string;
	files: Record<string, 'style'>;
}

let files: Map<string, string>;
let manifest: Manifest;

beforeAll(async () => {
	files = await build();
	manifest = JSON.parse(files.get('manifest.json')!) as Manifest;
}, 30_000);

describe('the build of the style sheets', () => {
	test('makes a sheet of each widget, and of the server for those with one, the banner first', () => {
		for (const { name, server } of SHEETS) {
			expect(files.get(`${name}.css`)!.startsWith(BANNER), name).toBe(true);
			expect(files.has(`server/${name}.css`), name).toBe(!!server);
		}
		for (const name of ['autocomplete', 'clipboard', 'data-table', 'date-picker', 'dropdown', 'uploader']) {
			expect(files.get(`server/${name}.css`)!.startsWith(BANNER), name).toBe(true);
			expect(files.get(`server/${name}.css`), name).toContain('@media(scripting:none)');
		}
	});

	test('makes the same style sheets, the looks and their table as the build for Bails of @antilia/core', async () => {
		const forBails = await buildForBails();
		const same = (text: string) => text.replace(BANNER, '').replace(CORE_BANNER, '');

		for (const file of [...SHEETS.map(({ name }) => `${name}.css`), 'look.css', 'themes.css', 'look-bootstrap.css',
			'look-daisyui.css']) {
			expect(same(files.get(file)!), file).toBe(same(forBails.get(file)!));
		}
		expect(files.get('looks.json')).toBe(forBails.get('looks.json'));
	}, 30_000);

	test('inlines what the sheets use, so a server serves each alone', () => {
		for (const [file, text] of files) {
			if (file.endsWith('.css')) {
				expect(text, file).not.toMatch(/@import|url\((?!["']?data:)/);
			}
		}
	});

	test('lists every file in the manifest', () => {
		expect(manifest.widgets.map(({ name }) => name)).toEqual(SHEETS.map(({ name }) => name));
		expect(manifest.widgets.find(({ name }) => name === 'clipboard'))
			.toEqual({ name: 'clipboard', styles: ['clipboard.css'], server: ['server/clipboard.css'] });
		expect(manifest).toMatchObject({ looks: 'look.css', themes: 'themes.css', table: 'looks.json',
			lookStyles: { bootstrap: 'look-bootstrap.css', daisyui: 'look-daisyui.css' } });
		expect(Object.keys(manifest.files)).toEqual([...files.keys()].filter((file) => file.endsWith('.css')).sort());
	});
});

describe('the build of the modules', () => {
	let bundled: Map<string, string>;

	beforeAll(async () => {
		bundled = await modules();
	}, 30_000);

	test('bundles the widgets\' modules and the adapters, the banner first', () => {
		expect(MODULES).toEqual(['autocomplete', 'button', 'clipboard', 'collapsible', 'data-table', 'date-picker', 'dialog', 'dropdown', 'menu', 'notifications', 'palette', 'popover', 'scrollbar', 'tabs', 'uploader', 'adapters/bails', 'adapters/wicket']);
		expect([...bundled.keys()]).toEqual(MODULES.map((module) => `${module}.js`));
		for (const [file, text] of bundled) {
			expect(text.startsWith(`${BANNER}\n`), file).toBe(true);
		}
	});

	test('makes each a file that imports nothing and exports once, at its end, which a server can put into its own', () => {
		for (const [file, text] of bundled) {
			expect(text, file).not.toMatch(/^\s*import\b|\bimport\s*\(/m);
			expect(text.match(/^export\b/gm), file).toHaveLength(1);
			expect(text, file).toMatch(/\nexport \{\n(?: {2}[\w$]+(?: as [\w$]+)?,\n)* {2}[\w$]+(?: as [\w$]+)?\n\};\n$/);
		}
		expect(bundled.get('autocomplete.js')).toMatch(/\n {2}startAutocompletes\n\};\n$/);
		expect(bundled.get('clipboard.js')).toMatch(/\n {2}startClipboard\n\};\n$/);
		expect(bundled.get('collapsible.js')).toMatch(/\n {2}startCollapsibles\n\};\n$/);
		expect(bundled.get('data-table.js')).toMatch(/\n {2}startDataTable\n\};\n$/);
		expect(bundled.get('date-picker.js')).toMatch(/\n {2}startDatePickers\n\};\n$/);
		expect(bundled.get('dialog.js')).toMatch(/\n {2}startDialogs\n\};\n$/);
		expect(bundled.get('dropdown.js')).toMatch(/\n {2}startDropdowns\n\};\n$/);
		expect(bundled.get('menu.js')).toMatch(/\n {2}startMenu\n\};\n$/);
		expect(bundled.get('notifications.js')).toMatch(/\n {2}startNotifications\n\};\n$/);
		expect(bundled.get('palette.js')).toMatch(/\n {2}startPalettes\n\};\n$/);
		expect(bundled.get('popover.js')).toMatch(/\n {2}startPopovers\n\};\n$/);
		expect(bundled.get('tabs.js')).toMatch(/\n {2}startTabs\n\};\n$/);
		expect(bundled.get('uploader.js')).toMatch(/\n {2}startUploader\n\};\n$/);
		expect(bundled.get('adapters/bails.js')).toMatch(/\n {2}bailsAdapter\n\};\n$/);
		expect(bundled.get('adapters/wicket.js')).toMatch(/\n {2}wicketAdapter\n\};\n$/);
	});

	test('puts what the adapters and the lists share into each', () => {
		expect(bundled.get('adapters/bails.js')).toContain('function routeOf(');
		expect(bundled.get('adapters/wicket.js')).toContain('function fieldsOf(');
		expect(bundled.get('clipboard.js')).not.toContain('function routeOf(');
		expect(bundled.get('autocomplete.js')).toContain('function follow(');
		expect(bundled.get('dropdown.js')).toContain('function follow(');
		expect(bundled.get('date-picker.js')).toContain('function follow(');
	});
});

describe('the package', () => {
	test('has the version of @antilia/core, which builds with it', () => {
		expect(pkg.version).toBe(core.version);
		expect(core.dependencies['@antilia/rendered']).toBe(pkg.version);
	});

	test('packs its style sheets, its contracts, and its scripts and their types, nothing else', () => {
		const paths = packed();

		expect(paths).toContain('package.json');
		expect(paths).toContain('styles/clipboard.css');
		expect(paths).toContain('styles/server/clipboard.css');
		expect(paths).toContain('styles/theme/antilia-theme.css');
		expect(paths).toContain('contract/clipboard.json');
		expect(paths).toContain('contract/clipboard/idle.html');
		for (const path of paths.filter((each) => each !== 'package.json')) {
			expect(path).toMatch(/^(styles\/.+\.(css|svg)|contract\/.+\.(json|html)|dist\/.+\.(js|d\.ts|js\.map|css|json))$/);
		}
		expect(Object.keys(pkg.exports)).toEqual(['.', './adapters/bails', './adapters/wicket', './autocomplete', './button', './clipboard', './collapsible', './contract',
			'./contract/*', './css/*', './data-table', './date-picker', './dialog', './dropdown', './menu', './modules/*', './notifications', './palette', './placement', './popover', './scrollbar', './styles/*', './tabs', './uploader']);
	}, 30_000);
});
