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

import { useEffect, useLayoutEffect, useMemo, useRef, useState, version } from 'react';

import { Button, DataTable, FILTER_DELAY, LookProvider, lookOf,
	type DataTableHandle } from '@antilia/react';
import { useIsland, useIslandQuery } from '@apache-wicket/islands-react';

import { loadChoices, type Choice } from '../data.js';
import { interpolate, type UserFields } from '../json-list.js';
import { download } from '../json-table.js';
import { Dialog } from '../react/Dialog.js';
import { Feedback, type Message } from '../react/Feedback.js';
import { UserForm } from '../react/UserForm.js';
import { failure, failures, format, lookElement, timeOf } from './chat.js';
import { IslandUsers, KeptScroll, USERS, type TableProps, type UsersSummary } from './table.js';

/** What the dialog shows: the form of a user, new when its key is null, or a deletion. */
type Shown = { form: string | null } | { deletion: string } | null;

function AddIcon() {
	return (
		<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18"
			fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
			<path d="M12 5v14 M5 12h14" />
		</svg>
	);
}

/**
 * The JSON grid in React, the peer of a Wicket island: its rows come by page-less calls, its
 * actions are calls of the page, and it loads its rows again when the server says the users
 * changed.
 */
export default function TableIsland(props: TableProps) {
	const [look] = useState(() => lookOf(lookElement()));
	return <LookProvider look={look}><Table {...props} /></LookProvider>;
}

function Table({ texts, columns, choicesUrl, rowsPerPage, pageSizes, bodyHeight }: TableProps) {
	const { props, call, signal } = useIsland<TableProps>();
	// the server marks it as stale when the users changed; otherwise it stays
	const summary = useIslandQuery<UsersSummary>(USERS, undefined, { staleTime: Infinity });
	const [messages, setMessages] = useState<Message[]>([]);
	const [shown, setShown] = useState<Shown>(null);
	const [rejected, setRejected] = useState<string[]>([]);
	const [typed, setTyped] = useState('');
	const [filter, setFilter] = useState('');
	const [countries, setCountries] = useState<Choice[]>([]);
	const [mountedAt] = useState(() => Date.now());
	const [updates, setUpdates] = useState(0);
	const [latest, setLatest] = useState(props);
	const section = useRef<HTMLElement>(null);
	const table = useRef<DataTableHandle>(null);
	const scroll = useRef<KeptScroll | null>(null);
	const loadedAt = useRef(0);

	// every render of Wicket brings the props anew
	if (latest !== props) {
		setLatest(props);
		setUpdates(updates + 1);
	}

	const failed = useRef<(error: unknown) => void>(() => undefined);
	failed.current = (error) => {
		if (!signal.aborted) {
			setMessages([{ level: 'error', text: failure(error, texts) }]);
		}
	};
	const users = useMemo(() => new IslandUsers(call, (error) => failed.current(error)), [call]);

	// the users changed, in an island or in Wicket
	useEffect(() => {
		if (loadedAt.current !== 0 && loadedAt.current !== summary.dataUpdatedAt) {
			const shownTable = table.current;
			void shownTable?.reload();
			users.gone(shownTable?.selectedKeys() ?? []).then((gone) =>
				table.current?.deselect(gone), failed.current);
		}
		loadedAt.current = summary.dataUpdatedAt;
	}, [summary.dataUpdatedAt, users]);

	useEffect(() => {
		const kept = new KeptScroll(section.current!);
		scroll.current = kept;
		return () => kept.destroy();
	}, []);

	// the island moved into its new host: the rows are where the user scrolled them, as before
	useLayoutEffect(() => scroll.current?.restore(), [props]);

	useEffect(() => {
		loadChoices(choicesUrl).then((choices) => setCountries(choices.countries),
			(error) => console.error(error));
	}, [choicesUrl]);

	// the rows are asked for once typing pauses
	useEffect(() => {
		const timer = window.setTimeout(() => setFilter(typed), FILTER_DELAY);
		return () => window.clearTimeout(timer);
	}, [typed]);

	const show = (dialog: Shown) => {
		setRejected([]);
		setShown(dialog);
	};

	const action = (name: string, key: string | null) => {
		const user = users.get(key);
		if (!user || key === null) {
			return;
		}
		if (name === 'edit') {
			show({ form: key });
		} else if (name === 'delete') {
			show({ deletion: key });
		} else if (name === 'download') {
			download(user);
		}
	};

	const save = async (key: string | null, fields: UserFields) => {
		try {
			const saved = await users.save(key, fields);
			show(null);
			setMessages([{ level: 'info', text: format(key === null ? texts.added : texts.saved,
				saved.firstName, saved.lastName) }]);
		} catch (error) {
			if (!signal.aborted) {
				setRejected(failures(error, texts));
			}
		}
	};

	const remove = async (key: string) => {
		try {
			const deleted = await users.delete(key);
			setMessages([{ level: 'info', text: format(texts.deleted, deleted.firstName,
				deleted.lastName) }]);
		} catch (error) {
			failed.current(error);
		}
		show(null);
	};

	const editInWicket = (key: string) => {
		show(null);
		users.edit(key).catch(failed.current);
	};

	const select = (keys: string[]) => {
		users.select(keys).catch(failed.current);
	};

	const formKey = shown && 'form' in shown ? shown.form : null;
	const formUser = users.get(formKey) ?? null;
	const deletion = shown && 'deletion' in shown ? users.get(shown.deletion) : undefined;

	return (
		<section ref={section} className="table-island table-island--react"
			aria-label={format(texts.label, 'React')}>
			<header className="table-island__header">
				<span className="table-island__badge">React {version}</span>
				{summary.data && <span className="table-island__summary">{format(texts.summary,
					summary.data.users, summary.data.averageAge ?? '–')}</span>}
				<span className="table-island__life">{format(texts.life, timeOf(mountedAt),
					updates)}</span>
			</header>
			<Feedback messages={messages} />
			<div className="table-island__table">
				<DataTable ref={table} columns={columns} loadRows={users.loadRows}
					rowsPerPage={rowsPerPage} pageSizes={pageSizes} selection="many"
					onSelectionChange={select} onAction={action} filter={filter}
					resizableColumns="stretch" bodyHeight={bodyHeight} adjustToParent texts={texts.table}
					toolbar={
						<label className="user-filter">
							{texts.filterLabel}{' '}
							<input type="search" value={typed} placeholder={texts['filter.placeholder']}
								onChange={(event) => setTyped(event.target.value)} />
						</label>
					}
					actions={
						<span>
							<button type="button" onClick={() => show({ form: null })}
								className="ant-data-table-action ant-data-table-icon-action"
								title={texts.newUser} aria-label={texts.newUser}><AddIcon /></button>
						</span>
					} />
			</div>
			{shown && 'form' in shown && (
				<Dialog title={formUser ? interpolate(texts.editUser, formUser) : texts.newUser}
					onClose={() => show(null)}>
					<UserForm texts={texts} user={formUser} countries={countries} rejected={rejected}
						onSave={(fields) => void save(formKey, fields)} onCancel={() => show(null)} />
					{formKey !== null && (
						<div className="table-island__edit-in-wicket">
							<Button label={texts.editInWicket} onClick={() => editInWicket(formKey)} />
						</div>
					)}
				</Dialog>
			)}
			{deletion && shown && 'deletion' in shown && (
				<Dialog title={texts.delete} onClose={() => show(null)}>
					<p>{interpolate(texts['delete.confirm'], deletion)}</p>
					<div className="ant-button-bar ant-data-table-overlay-buttons">
						<Button label={texts.cancel} onClick={() => show(null)} />
						<Button label={texts.delete} variant="danger"
							onClick={() => void remove(shown.deletion)} />
					</div>
				</Dialog>
			)}
		</section>
	);
}
