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
 * The Tabs demo: documents in closable tabs after a welcome tab that is not, each telling about
 * itself with an action and marked while it has changes not saved, which Save takes away; a button
 * opening new ones; tabs whose orientation and design a check box and a drop-down switch, whose
 * alerts count the new ones in their title and to which a button adds a section; tabs whose panels
 * are created when first selected, one kept and one created each time; tabs the page closes, or
 * keeps: a letter asking in a dialog of the page's own when it has changes, an export refusing to
 * close while it runs, and notes asking a question of their own; the months, more tabs
 * than fit, with the menu of all tabs; and a
 * gallery of the designs made for tabs along the top and of those made for tabs down the side.
 */

import type { PopoverOptions, TabsDesign, TabsTexts } from '@antilia/core';

import { format, type DropdownTexts } from './data.js';

/** The texts of the demo, by the keys of the page's bundle. */
export interface TabsDemoTexts extends DropdownTexts {
	/** The accessible name of the pills of the cases. */
	cases: string;
	documentsTitle: string;
	documents: string;
	welcome: string;
	welcomeText: string;
	newDocument: string;
	save: string;
	about: string;
	/** What is known of a document: {0} its name, {1} its lines, {2} its characters, {3} saved. */
	info: string;
	unsaved: string;
	allSaved: string;
	/** The name of a new document, {0} its number. */
	untitled: string;
	closed: string;
	saved: string;
	opened: string;
	start: string;
	settingsTitle: string;
	settings: string;
	vertical: string;
	design: string;
	selected: string;
	/** The button counting a new alert in the title of the alerts. */
	newAlert: string;
	/** The title of the alerts while it counts new ones, {0} how many. */
	alertsCount: string;
	/** The button adding a section after the first one. */
	addSection: string;
	lazyTitle: string;
	/** The accessible name of the tabs whose panels are created when first selected. */
	reports: string;
	/** How many panels were created, {0}. */
	created: string;
	summary: string;
	report: string;
	live: string;
	monthsTitle: string;
	/** The accessible name of the tabs of the months. */
	months: string;
	[key: string]: string;
}

/** A document as the page gives it. */
export interface DocumentConfig {
	name: string;
	text: string;
}

/** A part of the gallery: the designs it shows, the tabs it shows them with and the one selected. */
export interface GalleryConfig {
	designs: TabsDesign[];
	/** The tabs: the keys of their titles, their texts under key.text, and their icons' markup. */
	tabs: Array<{ name: string; icon: string }>;
	selected?: string;
}

/** What the page gives the demo. */
export interface TabsConfig {
	texts: TabsDemoTexts;
	/** What the tabs say. */
	tabs: TabsTexts;
	documents: DocumentConfig[];
	/** The sections of the second tabs, the keys of their titles; their texts under key.text. */
	sections: string[];
	/** The section a button adds after the first one, the key of its title. */
	addedSection: string;
	/** The markup of the icons, as Wicket renders them. */
	icons: { welcome: string; document: string; info: string; month: string };
	/** The names of the months, more tabs than fit, in the language of the page. */
	months: string[];
	/** The label of the button opening the menu of all tabs. */
	overflowLabel: string;
	vertical: boolean;
	design: TabsDesign;
	/** Every design, in the order of the drop-down. */
	designs: TabsDesign[];
	/** The designs made for tabs along the top and those made for tabs down the side. */
	gallery: { top: GalleryConfig; side: GalleryConfig };
}

/** A document of the app: its name, its text and the text it was saved with. */
export interface Document {
	/** The name of its tab. */
	id: string;
	name: string;
	text: string;
	saved: string;
}

/**
 * @returns the documents the page gives, as the app keeps them
 */
export function documentsOf(config: TabsConfig): Document[] {
	return config.documents.map((document, index) => ({ id: 'document-' + index,
		name: document.name, text: document.text, saved: document.text }));
}

/**
 * @returns a new document, empty
 */
export function newDocument(config: TabsConfig, number: number): Document {
	return { id: 'untitled-' + number, name: format(config.texts.untitled, number), text: '',
		saved: '' };
}

/** The section whose title counts the new alerts. */
export const ALERTS = 'alerts';

/**
 * @returns the title of a section of the second tabs: that of the alerts counts the new ones
 */
export function sectionTitle(config: TabsConfig, section: string, alerts: number): string {
	return section === ALERTS && alerts > 0 ? format(config.texts.alertsCount, alerts) :
		config.texts[section];
}

/**
 * @returns the sections with the one the button adds after the first one
 */
export function withAddedSection(config: TabsConfig, sections: string[]): string[] {
	return sections.includes(config.addedSection) ? sections :
		[...sections.slice(0, 1), config.addedSection, ...sections.slice(1)];
}

/**
 * The tabs the page closes or keeps: the letter, asking when it has changes, and the export,
 * refusing while it runs; and the notes, asking a question of their own.
 */
export const LETTER = 'letter';
export const EXPORT = 'export';
export const NOTES = 'notes';
export const DRAFTS = [LETTER, EXPORT, NOTES];

/** The tabs whose panels are created when first selected: kept, and created each time. */
export const REPORT = 'report';
export const LIVE = 'live';

/** The numbers of the panels created, as the Wicket page numbers them. */
export interface CreatedPanels {
	/** How many panels were created. */
	panels: number;
	/** The number of the panel of the report, 0 before it is created. */
	report: number;
	/** The number of the panel of the live figures created last. */
	live: number;
}

/**
 * @returns the numbers of the panels after a tab is selected: the report's panel is created the
 *          first time, the live one each time
 */
export function afterSelecting(created: CreatedPanels, tab: string): CreatedPanels {
	if (tab === REPORT && created.report === 0) {
		return { ...created, panels: created.panels + 1, report: created.panels + 1 };
	}
	if (tab === LIVE) {
		return { ...created, panels: created.panels + 1, live: created.panels + 1 };
	}
	return created;
}

/**
 * @returns what is known of a document, in words, as the Wicket page says it
 */
export function describe(config: TabsConfig, document: Document): string {
	const lines = document.text === '' ? 0 : document.text.split('\n').length;
	return format(config.texts.info, document.name, lines, document.text.length,
		document.text !== document.saved ? config.texts.unsaved : config.texts.allSaved);
}

/**
 * @returns what a popover about a document shows, as the Wicket page has it: above its tab, its
 *          name and what is known of it, in amber with changes not saved
 */
export function popoverOf(config: TabsConfig, document: Document): PopoverOptions {
	return { title: document.name, body: describe(config, document), placement: 'top-center',
		variant: document.text !== document.saved ? 'warning' : 'default', closeLabel: config.tabs.close };
}
