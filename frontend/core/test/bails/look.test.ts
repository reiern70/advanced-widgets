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
 * The looks of the widgets for Bails, styles/bails/look.css, have the colors of ui-components' themes default (light,
 * and the browser's) and dark, antilia-theme.css, which name the properties: a change to those themes changes them.
 */

import { describe, expect, test } from 'vitest';

import looks from '../../styles/bails/look.css?raw';
import themes from '../../../../ui-components/src/main/java/com/antiliacode/widgets/theme/antilia-theme.css?raw';

/** The custom properties a rule of a style sheet sets, by their names. */
function properties(css: string, selector: string): Record<string, string> {
	const rule = new RegExp(`(?:^|[},])\\s*${selector.replace(/[.-]/g, '\\$&')}\\s*\\{([^}]*)\\}`, 'm').exec(css);
	expect(rule, selector).not.toBeNull();
	return Object.fromEntries(
		[...rule![1].matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map(([, name, value]) => [name, value.trim()])
	);
}

describe('the looks for Bails', () => {
	test('are light with the colors of the theme default, the browser light by default too', () => {
		const light = properties(looks, '.antilia-theme-light,\n.antilia-theme-browser');

		expect(light).toEqual(properties(themes, '.antilia-theme-default'));
	});

	test('are dark with the colors of the theme dark', () => {
		expect(properties(looks, '.antilia-theme-dark')).toEqual(properties(themes, '.antilia-theme-dark'));
	});
});
