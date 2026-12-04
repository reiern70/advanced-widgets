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
 * Builds the chats of the Islands demo and the tables of the JSON Grid Islands demo with the Vite
 * plugin of Wicket Islands, as modules with a manifest, into dist/META-INF/wicket-islands, where
 * Wicket looks for them: a module for each type of island, sharing the islands runtime. dist is a
 * resource directory of demo-islands, which only the profile islands builds.
 *
 * The islands use the forms, dialogs and texts of the React and Svelte demos of demo-app, from
 * frontend/demo.
 */

import { reactIslands } from '@apache-wicket/islands-react/vite';
import { svelteIslands } from '@apache-wicket/islands-svelte/vite';
import wicketIslands from '@apache-wicket/vite-plugin-islands';
import react from '@vitejs/plugin-react';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { readFile, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'dist', 'META-INF', 'wicket-islands');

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
	' * Built from frontend/islands, do not edit.',
	' */'
].join('\n');

const { version: svelteVersion } = JSON.parse(await readFile(createRequire(import.meta.url)
	.resolve('svelte/package.json'), 'utf8'));

await rm(join(root, 'dist'), { recursive: true, force: true });

await build({
	root,
	configFile: false,
	logLevel: 'warn',
	plugins: [
		react(),
		svelte(),
		wicketIslands({
			islands: {
				'chat-react': 'src/ChatIsland.tsx',
				'chat-svelte': { module: 'src/ChatIsland.svelte', ...svelteIslands },
				'table-react': 'src/TableIsland.tsx',
				'table-svelte': { module: 'src/TableIsland.svelte', ...svelteIslands }
			},
			...reactIslands
		})
	],
	define: {
		'process.env.NODE_ENV': '"production"',
		__SVELTE_VERSION__: JSON.stringify(svelteVersion)
	},
	// the packages of the islands are linked from vendor, and the components of frontend/demo
	// imported from there: their imports resolve here
	resolve: {
		dedupe: ['react', 'react-dom', 'svelte', '@apache-wicket/islands', '@tanstack/react-query']
	},
	build: {
		outDir: out,
		emptyOutDir: false,
		target: 'es2022',
		sourcemap: false,
		// the npm packages bundled, with their licenses
		license: { fileName: 'THIRD-PARTY-LICENSES.md' },
		rollupOptions: {
			output: { banner: BANNER },
			// The islands take only the components they use: the modules of @antilia/react, compiled
			// by tsc, call forwardRef as they load, which Rollup cannot tell free of side effects, so
			// it would keep every component of the package, CodeMirror and Tiptap among them.
			treeshake: { moduleSideEffects: (id) => !/[\\/]react[\\/]dist[\\/]/.test(id) }
		}
	}
});

console.log(`Built the islands into ${out}`);
