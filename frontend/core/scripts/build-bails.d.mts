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

/** The widgets: each its name, the core's style sheets it takes and the glue's own; script: false for none. */
export const WIDGETS: Array<{ name: string; styles: string[]; own?: string[]; script?: false }>;

/** Where the build goes: dist/bails. */
export const OUT: string;

/** The first line of every script and style sheet. */
export const BANNER: string;

/** The looks with a style sheet of their own: the file of ui-components each is copied from, and the one it goes to. */
export const LOOK_STYLES: Record<string, { from: string; to: string }>;

/** The themes of antilia-theme.css, in its order: each one's name, class and whether it is dark. */
export function themesOf(css: string): Array<{ name: string; class: string; dark: boolean }>;

/** The built files, by their paths in dist/bails. */
export function build(): Promise<Map<string, string>>;

/** Writes the built files into dist/bails, which it empties first. */
export function write(files: Map<string, string>): Promise<void>;
