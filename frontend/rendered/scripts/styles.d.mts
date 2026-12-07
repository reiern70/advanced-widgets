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

/** This package's folder. */
export const ROOT: string;

/** The style sheets. */
export const STYLES: string;

/** The themes and the looks' style sheets. */
export const THEME: string;

/** The looks with a style sheet of their own: the file of styles/theme each is built from, and the one it goes to. */
export const LOOK_STYLES: Record<string, { from: string; to: string }>;

/** The widgets: the sheets of styles/ each takes, those of styles/bails/, and whether it has one of styles/server/. */
export const SHEETS: Array<{ name: string; styles: string[]; own?: string[]; server?: boolean }>;

/** A style sheet with what it imports, minified, the banner first. */
export function stylesheet(css: string, banner: string): Promise<string>;

/** The page's colors of styles/bails/look.css, with the browser's dark ones and the canvas's under each theme. */
export function looks(css: string, themes: Array<{ name: string; class: string; dark: boolean }>): string;

/** The themes of antilia-theme.css, in its order: each one's name, class and whether it is dark. */
export function themesOf(css: string): Array<{ name: string; class: string; dark: boolean }>;

/** The table of the looks and the themes, looks.json. */
export function table(themes: Array<{ name: string; class: string; dark: boolean }>): Promise<string>;

/** Each widget's sheet, look.css, themes.css, the looks' sheets and looks.json, by their names. */
export function styles(banner: string): Promise<Map<string, string>>;

/** The sheets of styles/server/, as server/<widget>.css. */
export function serverStyles(banner: string): Promise<Map<string, string>>;
