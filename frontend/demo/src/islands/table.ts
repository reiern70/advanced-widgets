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
 * What the table islands of the JSON Grid Islands demo share, in React and in Svelte: their props,
 * as JsonTableIslandPage.java renders them, the calls they make, and what they remember.
 */

import type { DataTableColumnDef, DataTableQuery, DataTableRow } from '@antilia/core';
import type { IslandCallErrorKind } from '@apache-wicket/islands';

import type { User, UserRows } from '../data.js';
import type { UserFields } from '../json-list.js';
import type { JsonTableTexts } from '../json-table.js';
import type { Call } from './chat.js';

/** The texts of a table island, in the language of the page. */
export interface TableTexts extends JsonTableTexts {
	label: string;
	life: string;
	summary: string;
	editInWicket: string;
	errors: Record<IslandCallErrorKind, string>;
}

/** The props of a table island. */
export interface TableProps {
	texts: TableTexts;
	columns: DataTableColumnDef[];
	/** The choices, whose countries the form of a user offers. */
	choicesUrl: string;
	rowsPerPage: number;
	pageSizes: number[];
	bodyHeight: { value: number; unit: string };
}

/** What there is to tell of all users, as the call of this name answers. */
export interface UsersSummary {
	users: number;
	averageAge: number | null;
}

/** The value of the promise of an action on a user. */
export interface Done {
	key: string;
	firstName: string;
	lastName: string;
}

/**
 * The call whose answer the server marks as stale when the users changed, from an island or from
 * Wicket: an island asking for it again loads the rows it shows again too.
 */
export const USERS = 'users';

/** The users as an island knows them: those it shows, and the calls that load and change them. */
export class IslandUsers {
	private readonly shown = new Map<string, User>();

	/**
	 * @param call calls the island on the server
	 * @param failed told why the rows could not be loaded
	 */
	constructor(private readonly call: Call, private readonly failed: (error: unknown) => void) {
	}

	/** A user the table shows, or showed on another page. */
	get(key: string | null): User | undefined {
		return key === null ? undefined : this.shown.get(key);
	}

	/**
	 * Loads the rows the table asks for, by a page-less call, outside the lock of the page.
	 */
	readonly loadRows = async ({ first, count, sort, filter }: DataTableQuery):
		Promise<{ rows: DataTableRow[]; itemCount: number }> => {
		try {
			const loaded = await this.call<UserRows>('rows', { first, count, sort,
				filter: filter ?? null });
			loaded.rows.forEach((row) => this.shown.set(row.key, row.data));
			return loaded as { rows: DataTableRow[]; itemCount: number };
		} catch (error) {
			this.failed(error);
			throw error;
		}
	};

	/** Saves a user, a new one without a key; what is wrong with its fields rejects the promise. */
	save(key: string | null, user: UserFields): Promise<Done> {
		return this.call<Done>('save', { key, user });
	}

	/** Deletes a user. */
	delete(key: string): Promise<Done> {
		return this.call<Done>('delete', { key });
	}

	/** Opens the form of Wicket, in a dialog of the page. */
	edit(key: string): Promise<Done> {
		return this.call<Done>('edit', { key });
	}

	/** Tells which of some users are gone. */
	async gone(keys: string[]): Promise<string[]> {
		if (keys.length === 0) {
			return [];
		}
		const existing = new Set((await this.call<{ keys: string[] }>('existing', { keys })).keys);
		return keys.filter((key) => !existing.has(key));
	}

	/** Tells Wicket which users are selected. */
	select(keys: string[]): Promise<void> {
		return this.call<void>('select', { keys });
	}
}

/**
 * Remembers where the elements in an element are scrolled: an island whose host Wicket replaces is
 * moved into the new one, which scrolls them back to their start.
 */
export class KeptScroll {
	private readonly positions = new Map<Element, { top: number; left: number }>();

	private readonly listener = (event: Event): void => {
		const { target } = event;
		if (target instanceof Element && target.isConnected) {
			this.positions.set(target, { top: target.scrollTop, left: target.scrollLeft });
		}
	};

	constructor(private readonly element: Element) {
		// scrolling does not bubble
		element.addEventListener('scroll', this.listener, true);
	}

	/** Scrolls the elements back to where they were. */
	restore(): void {
		this.positions.forEach(({ top, left }, element) => {
			if (this.element.contains(element)) {
				element.scrollTop = top;
				element.scrollLeft = left;
			} else {
				this.positions.delete(element);
			}
		});
	}

	/** Stops remembering. */
	destroy(): void {
		this.element.removeEventListener('scroll', this.listener, true);
	}
}
