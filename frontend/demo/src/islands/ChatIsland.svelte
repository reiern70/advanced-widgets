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
  The chat island in Svelte: the conversation Wicket keeps, as its props have it, a question asked
  by a promise, and what the island alone knows: the draft, the questions on their way, the last
  error and how long the last answer took.
-->
<script lang="ts">
	import { Button, Scrollable } from '@antilia/svelte';

	import { ask, authorOf, failure, format, newClientId, timeOf, waiting, type ChatProps,
		type PendingQuestion } from './chat.js';
	import type { IslandProps } from './runtime.js';

	let { props, context, life }: IslandProps<ChatProps> = $props();

	let draft = $state('');
	let pending: PendingQuestion[] = $state([]);
	let error: string | null = $state(null);
	let status: string | null = $state(null);
	let answer: number | null = $state(null);
	let scroller: Scrollable | undefined = $state();

	const texts = $derived(props.texts);
	const asking = $derived(waiting(pending, props.messages));

	// a new message, or a question on its way, shows at the bottom; a render that brings none
	// leaves the list where the user scrolled it
	$effect(() => {
		void props.messages.length;
		void asking.length;
		scroller?.scrollToBottom();
	});

	async function send(text: string): Promise<void> {
		const question = { clientId: newClientId('svelte'), text: text.trim() };
		pending = [...pending, question];
		error = null;
		const started = performance.now();
		try {
			const result = await ask(context, question);
			status = format(texts.answered, Math.round(performance.now() - started), result.updated);
			answer = result.answer;
		} catch (e) {
			if (!context.signal.aborted) {
				error = failure(e, texts);
				status = null;
				draft = draft || question.text;
			}
		} finally {
			pending = pending.filter((q) => q.clientId !== question.clientId);
		}
	}

	function submit(event: Event): void {
		event.preventDefault();
		if (draft.trim()) {
			void send(draft);
			draft = '';
		}
	}

	function enter(event: KeyboardEvent): void {
		if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
			submit(event);
		}
	}
</script>

<section class="chat chat--svelte" aria-label={format(texts.label, 'Svelte')}>
	<header class="chat__header">
		<span class="chat__badge">Svelte {__SVELTE_VERSION__}</span>
		<span class="chat__life">{format(texts.life, timeOf(life.mountedAt), life.updates)}</span>
	</header>
	<Scrollable bind:this={scroller} class="chat__messages" role="log" aria-live="polite">
		{#if props.messages.length === 0 && asking.length === 0}
			<p class="chat__empty">{texts.empty}</p>
		{/if}
		{#each props.messages as message (message.id)}
			<article data-message={message.id}
				class={['chat__message', `chat__message--${message.author}`,
					message.id === answer && 'chat__message--answer']}>
				<span class="chat__author">{authorOf(message, props)}</span>
				<p class="chat__text">{message.text}</p>
				{#if message.code}
					<pre class="chat__code"><code>{message.code}</code></pre>
				{/if}
				{#if message.link}
					{#if message.link.external}
						<a class="chat__link" href={message.link.href} target="_blank"
							rel="noopener noreferrer">{message.link.label}</a>
					{:else}
						<a class="chat__link" href={message.link.href}>{message.link.label}</a>
					{/if}
				{/if}
				<time class="chat__time">{message.time}</time>
			</article>
		{/each}
		{#each asking as question (question.clientId)}
			<article class="chat__message chat__message--user chat__message--pending">
				<span class="chat__author">{format(texts.you, 'Svelte')}</span>
				<p class="chat__text">{question.text}</p>
			</article>
		{/each}
		{#if asking.length > 0}
			<p class="chat__thinking">{texts.thinking}</p>
		{/if}
	</Scrollable>
	{#if props.suggestions.length > 0}
		<div class="chat__suggestions" role="group" aria-label={texts.suggestions}>
			{#each props.suggestions as suggestion (suggestion)}
				<button type="button" class="chat__suggestion"
					onclick={() => void send(suggestion)}>{suggestion}</button>
			{/each}
		</div>
	{/if}
	<form class="chat__form" onsubmit={submit}>
		<textarea class="chat__input" rows="2" bind:value={draft} maxlength={props.maxLength}
			aria-label={texts.question} placeholder={texts.placeholder} onkeydown={enter}></textarea>
		<Button type="submit" variant="primary" label={texts.ask} />
	</form>
	{#if error}
		<p class="chat__error" role="alert">{error}</p>
	{:else if status}
		<p class="chat__status">{status}</p>
	{/if}
</section>
