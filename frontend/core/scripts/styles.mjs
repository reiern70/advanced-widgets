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
 * The style sheets of @antilia/rendered in styles/ while npm packs this package, which takes no file from outside it:
 * the packed @antilia/core has them where it always had, as ./styles/*.
 *
 *     node scripts/styles.mjs copy      before npm pack
 *     node scripts/styles.mjs remove    after it
 */

import { cp, rm } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const styles = join(root, 'styles');
const rendered = join(root, '..', 'rendered', 'styles');

/** The folders of @antilia/rendered's styles/ that @antilia/core does not carry. */
const LEFT_OUT = new Set(['server', 'theme']);

const command = process.argv[2];
if (command !== 'copy' && command !== 'remove') {
	console.error('Usage: node scripts/styles.mjs copy|remove');
	process.exit(2);
}
await rm(styles, { recursive: true, force: true });
if (command === 'copy') {
	await cp(rendered, styles, {
		recursive: true,
		filter: (source) => source === rendered || !(dirname(source) === rendered && LEFT_OUT.has(basename(source)))
	});
}
