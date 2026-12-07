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

/** Where the build goes: dist/css. */
export const OUT: string;

/** The first line of every style sheet and module. */
export const BANNER: string;

/** Where the bundled modules go: dist/modules. */
export const MODULES_OUT: string;

/** The modules bundled for servers, each a path in src/ without .ts. */
export const MODULES: string[];

/** The modules, each with what it imports in it and one export at its end, by their paths in dist/modules. */
export function modules(): Promise<Map<string, string>>;

/** Writes the modules into dist/modules, which it empties first. */
export function writeModules(files: Map<string, string>): Promise<void>;

/** The built files, by their paths in dist/css. */
export function build(): Promise<Map<string, string>>;

/** Writes the built files into dist/css, which it empties first. */
export function write(files: Map<string, string>): Promise<void>;

/** The paths of the files npm packs. */
export function packed(): string[];
