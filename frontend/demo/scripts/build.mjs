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
 * Builds react-demo.js and svelte-demo.js, each a script with its framework inside, into the
 * package of the demo application's FrameworkTabs: dist is a resource directory of demo-app.
 *
 * It builds islands-react.js and islands-svelte.js too, into the package of the Islands demo: the
 * chat islands only, each with its framework and the islands runtime, which the first one to run
 * on a page lends the other.
 *
 * It copies CKEditor 5's browser build there too, with its style sheets, its German and Spanish
 * translations and its license, for the demo of the CKEditor component: the library holds no code
 * of CKEditor, licensed under the GPL or CKSource's commercial terms, and the demo brings it, as
 * any application does. Its version goes beside it, for the demo to tell.
 */

import react from '@vitejs/plugin-react';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'com', 'antiliacode', 'widgets', 'demo', 'frameworks');
const islandsOut = join(root, 'dist', 'com', 'antiliacode', 'widgets', 'demo', 'islands');
const require = createRequire(import.meta.url);
const svelteVersion = JSON.parse(await readFile(require.resolve('svelte/package.json'), 'utf8'))
	.version;

const BANNER = [
	'/*',
	' * Licensed under the Apache License, Version 2.0 (the "License");',
	' * you may not use this file except in compliance with the License.',
	' * You may obtain a copy of the License at',
	' *',
	' *     http://www.apache.org/licenses/LICENSE-2.0',
	' *',
	' * Unless required by applicable law or agreed to in writing, software',
	' * distributed under the License is distributed on an "AS IS" BASIS,',
	' * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.',
	' * See the License for the specific language governing permissions and',
	' * limitations under the License.',
	' *',
	' * Built from frontend/demo, do not edit.',
	' */'
].join('\n');

/**
 * The islands take only the components they use: the modules of @antilia/react, compiled by tsc,
 * call forwardRef as they load, which Rollup cannot tell free of side effects, so it would keep
 * every component of the package, CodeMirror and Tiptap among them.
 */
const ISLANDS_TREESHAKE = {
	moduleSideEffects: (id) => !/[\\/]react[\\/]dist[\\/]/.test(id)
};

const DEMOS = [
	{ entry: 'src/react.tsx', name: 'react-demo', plugins: [react()], out },
	{ entry: 'src/svelte.ts', name: 'svelte-demo', plugins: [svelte()], out },
	{ entry: 'src/islands-react.tsx', name: 'islands-react', plugins: [react()], out: islandsOut,
		treeshake: ISLANDS_TREESHAKE },
	{ entry: 'src/islands-svelte.ts', name: 'islands-svelte', plugins: [svelte()], out: islandsOut,
		treeshake: ISLANDS_TREESHAKE }
];

await rm(join(root, 'dist'), { recursive: true, force: true });

for (const demo of DEMOS) {
	await build({
		root,
		configFile: false,
		logLevel: 'warn',
		plugins: demo.plugins,
		define: {
			'process.env.NODE_ENV': '"production"',
			__SVELTE_VERSION__: JSON.stringify(svelteVersion)
		},
		build: {
			outDir: demo.out,
			emptyOutDir: false,
			target: 'es2020',
			sourcemap: false,
			lib: {
				entry: join(root, demo.entry),
				formats: ['iife'],
				name: demo.name.replace('-', '_'),
				fileName: () => `${demo.name}.js`
			},
			rollupOptions: {
				output: { banner: BANNER },
				...(demo.treeshake ? { treeshake: demo.treeshake } : {})
			}
		}
	});
}

/** CKEditor's files the demo serves: their path in the package and in the demo's. */
const CKEDITOR_FILES = [
	['dist/browser/ckeditor5.umd.js', 'ckeditor5.umd.js'],
	['dist/browser/ckeditor5.css', 'ckeditor5.css'],
	['dist/browser/ckeditor5-content.css', 'ckeditor5-content.css'],
	['dist/translations/de.umd.js', 'translations/de.umd.js'],
	['dist/translations/es.umd.js', 'translations/es.umd.js'],
	['LICENSE.md', 'LICENSE.md'],
	['COPYING.GPL', 'COPYING.GPL']
];

const ckeditor = dirname(require.resolve('ckeditor5/package.json'));
const ckeditorOut = join(root, 'dist', 'com', 'antiliacode', 'widgets', 'demo', 'ckeditor',
	'ckeditor5');
for (const [from, to] of CKEDITOR_FILES) {
	await mkdir(dirname(join(ckeditorOut, to)), { recursive: true });
	await copyFile(join(ckeditor, from), join(ckeditorOut, to));
}
const { version } = JSON.parse(await readFile(join(ckeditor, 'package.json'), 'utf8'));
await writeFile(join(ckeditorOut, 'ckeditor5.properties'),
	'# Built from frontend/demo, do not edit.\nname=CKEditor 5\nversion=' + version +
	'\nurl=https://ckeditor.com/ckeditor-5/\n');

console.log(`Built ${DEMOS.map((demo) => demo.name + '.js').join(', ')} into ${out} and ` +
	`${islandsOut}, and ` +
	`copied CKEditor ${version} into ${ckeditorOut}`);
