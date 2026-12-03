<!--
  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
-->
<!--
  @component
  The JSON grid in Svelte, the peer of a Wicket island: its rows come by page-less calls, its
  actions are calls of the page, and it loads its rows again when the server says the users
  changed.
-->
<script lang="ts">
	import { untrack } from 'svelte';

	import { Button, DataTable, FILTER_DELAY, lookOf, setLook } from '@antilia/svelte';
	import { getIsland, islandQuery } from '@apache-wicket/islands-svelte';

	import { loadChoices, type Choice } from '../data.js';
	import { interpolate, type UserFields } from '../json-list.js';
	import { download } from '../json-table.js';
	import Dialog from '../svelte/Dialog.svelte';
	import Feedback from '../svelte/Feedback.svelte';
	import type { Message } from '../svelte/feedback.js';
	import UserForm from '../svelte/UserForm.svelte';
	import { failure, failures, format, lookElement, timeOf } from './chat.js';
	import { IslandUsers, KeptScroll, USERS, type TableProps, type UsersSummary } from './table.js';

	let { texts, columns, choicesUrl, rowsPerPage, pageSizes, bodyHeight }: TableProps = $props();

	const { call, signal } = getIsland();
	setLook(lookOf(lookElement()));
	// the server marks it as stale when the users changed; otherwise it stays
	const summary = islandQuery<UsersSummary>(USERS);

	const mountedAt = Date.now();
	let updates = $state(0);
	let messages = $state<Message[]>([]);
	/** What the dialog shows: the form of a user, new when its key is null, or a deletion. */
	let shown = $state<{ form: string | null } | { deletion: string } | null>(null);
	let rejected = $state<string[]>([]);
	let typed = $state('');
	let filter = $state('');
	let countries = $state<Choice[]>([]);
	let section: HTMLElement | undefined = $state();
	let table = $state<ReturnType<typeof DataTable>>();
	let scroll: KeptScroll | undefined;
	let loaded: UsersSummary | undefined;
	let mounted = false;

	const users = new IslandUsers(call, failed);

	// every render of Wicket brings the props anew: the island moved into its new host, and the
	// rows are where the user scrolled them, as before
	$effect(() => {
		void columns;
		if (mounted) {
			untrack(() => {
				updates++;
				scroll?.restore();
			});
		}
		mounted = true;
	});

	$effect(() => {
		const kept = new KeptScroll(section!);
		scroll = kept;
		return () => kept.destroy();
	});

	// the users changed, in an island or in Wicket
	$effect(() => {
		const { data } = $summary;
		untrack(() => {
			if (loaded && data !== loaded) {
				void table?.reload();
				users.gone(table?.selectedKeys() ?? []).then((gone) => table?.deselect(gone), failed);
			}
			loaded = data;
		});
	});

	$effect(() => {
		loadChoices(choicesUrl).then((choices) => (countries = choices.countries),
			(error) => console.error(error));
	});

	// the rows are asked for once typing pauses
	$effect(() => {
		const next = typed;
		const timer = window.setTimeout(() => (filter = next), FILTER_DELAY);
		return () => window.clearTimeout(timer);
	});

	function failed(error: unknown) {
		if (!signal.aborted) {
			messages = [{ level: 'error', text: failure(error, texts) }];
		}
	}

	function show(dialog: typeof shown) {
		rejected = [];
		shown = dialog;
	}

	function action(name: string, key: string | null) {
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
	}

	async function save(key: string | null, fields: UserFields) {
		try {
			const saved = await users.save(key, fields);
			show(null);
			messages = [{ level: 'info', text: format(key === null ? texts.added : texts.saved,
				saved.firstName, saved.lastName) }];
		} catch (error) {
			if (!signal.aborted) {
				rejected = failures(error, texts);
			}
		}
	}

	async function remove(key: string) {
		try {
			const deleted = await users.delete(key);
			messages = [{ level: 'info', text: format(texts.deleted, deleted.firstName,
				deleted.lastName) }];
		} catch (error) {
			failed(error);
		}
		show(null);
	}

	function editInWicket(key: string) {
		show(null);
		users.edit(key).catch(failed);
	}

	function select(keys: string[]) {
		users.select(keys).catch(failed);
	}
</script>

{#snippet toolbar()}
	<label class="user-filter">
		{texts.filterLabel}
		<input type="search" bind:value={typed} placeholder={texts['filter.placeholder']} />
	</label>
{/snippet}

{#snippet actions()}
	<span>
		<button type="button" onclick={() => show({ form: null })}
			class="ant-data-table-action ant-data-table-icon-action" title={texts.newUser}
			aria-label={texts.newUser}>
			<svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="18" height="18"
				fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
				<path d="M12 5v14 M5 12h14" />
			</svg>
		</button>
	</span>
{/snippet}

<section bind:this={section} class="table-island table-island--svelte"
	aria-label={format(texts.label, 'Svelte')}>
	<header class="table-island__header">
		<span class="table-island__badge">Svelte {__SVELTE_VERSION__}</span>
		{#if $summary.data}
			<span class="table-island__summary">{format(texts.summary, $summary.data.users,
				$summary.data.averageAge ?? '–')}</span>
		{/if}
		<span class="table-island__life">{format(texts.life, timeOf(mountedAt), updates)}</span>
	</header>
	<Feedback {messages} />
	<div class="table-island__table">
		<DataTable bind:this={table} {columns} loadRows={users.loadRows} {rowsPerPage} {pageSizes}
			selection="many" onselectionchange={select} onaction={action} {filter}
			resizableColumns="stretch" {bodyHeight} adjustToParent texts={texts.table} {toolbar}
			{actions} />
	</div>
	{#if shown && 'form' in shown}
		{@const key = shown.form}
		{@const user = users.get(key) ?? null}
		<Dialog title={user ? interpolate(texts.editUser, user) : texts.newUser}
			onclose={() => show(null)}>
			<UserForm {texts} {user} {countries} {rejected} onsave={(fields) => void save(key, fields)}
				oncancel={() => show(null)} />
			{#if key !== null}
				<div class="table-island__edit-in-wicket">
					<Button label={texts.editInWicket} onclick={() => editInWicket(key)} />
				</div>
			{/if}
		</Dialog>
	{:else if shown && 'deletion' in shown}
		{@const key = shown.deletion}
		{@const user = users.get(key)}
		{#if user}
			<Dialog title={texts.delete} onclose={() => show(null)}>
				<p>{interpolate(texts['delete.confirm'], user)}</p>
				<div class="ant-button-bar ant-data-table-overlay-buttons">
					<Button label={texts.cancel} onclick={() => show(null)} />
					<Button label={texts.delete} variant="danger" onclick={() => void remove(key)} />
				</div>
			</Dialog>
		{/if}
	{/if}
</section>
