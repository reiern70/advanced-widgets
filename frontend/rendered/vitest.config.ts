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

import { defineConfig } from 'vitest/config';

export default defineConfig({
	// the table of the looks, in @antilia/core, which a test checks the contracts' classes against
	server: {
		fs: { allow: ['..'] }
	},
	test: {
		environment: 'jsdom',
		globals: true,
		include: ['test/**/*.test.ts'],
		// the style sheets a test reads as text (?raw), which Vitest gives as empty otherwise
		css: { include: [/rendered\/styles\/.+\.css/] },
		coverage: {
			enabled: true,
			provider: 'v8',
			include: ['src/**/*.ts'],
			reporter: ['text-summary', 'html', 'lcov'],
			reportsDirectory: 'coverage',
			thresholds: { statements: 90, branches: 85, functions: 90, lines: 90 }
		}
	}
});
