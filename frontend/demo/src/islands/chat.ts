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
 * What the chat islands of the Islands demo share, in React and in Svelte: their props, as
 * IslandsPage.java renders them, the answer to a question, and the texts they show. The table
 * islands take from it what is not of chats.
 */

import { IslandCallError, type IslandCallErrorKind } from '@apache-wicket/islands';

/** A link of an answer, to a demo or to a site. */
export interface ChatLink {
	href: string;
	label: string;
	/** Whether it goes to another site, opened in a new tab. */
	external: boolean;
}

/** A message of the conversation, which the server keeps. */
export interface ChatMessage {
	id: number;
	/** Who wrote it: the user, or Wicket answering. */
	author: 'user' | 'wicket';
	/** Where the user asked: in an island or in Wicket's own form. */
	via: 'react' | 'svelte' | 'wicket';
	text: string;
	/** When, as the server says it in the language of the page. */
	time: string;
	link: ChatLink | null;
	/** A piece of code going with an answer. */
	code: string | null;
	/** The id the island that asked gave its question, to tell it was answered. */
	clientId: string | null;
}

/** The texts of a chat island, in the language of the page. */
export interface ChatTexts {
	label: string;
	life: string;
	empty: string;
	you: string;
	wicket: string;
	thinking: string;
	question: string;
	placeholder: string;
	ask: string;
	suggestions: string;
	answered: string;
	errors: Record<IslandCallErrorKind, string>;
}

/** The props of a chat island. */
export interface ChatProps {
	texts: ChatTexts;
	messages: ChatMessage[];
	suggestions: string[];
	maxLength: number;
	/** The names of the frameworks, by where the user asked. */
	names: Record<ChatMessage['via'], string>;
}

/** The value of the promise of a question: the answer, and what Wicket updated with it. */
export interface AskResult {
	/** The id of the answer among the messages. */
	answer: number;
	/** How many components Wicket replaced in the same response, the islands among them. */
	updated: number;
}

/** A question asked whose answer has not come yet. */
export interface PendingQuestion {
	clientId: string;
	text: string;
}

let questions = 0;

/**
 * @returns an id for a question, unique in the page
 */
export function newClientId(framework: string): string {
	return `${framework}-${Date.now().toString(36)}-${++questions}`;
}

/** The call of an island, which the adapters of React and Svelte hand out alike. */
export type Call = <R>(name: string, payload?: unknown) => Promise<R>;

/**
 * Asks Wicket a question: the server knows which island asks.
 */
export function ask(call: Call, question: PendingQuestion): Promise<AskResult> {
	return call<AskResult>('ask', { question: question.text, clientId: question.clientId });
}

/**
 * @returns the questions still waiting for their answer: those not among the messages yet
 */
export function waiting(pending: PendingQuestion[], messages: ChatMessage[]): PendingQuestion[] {
	return pending.filter((question) =>
		!messages.some((message) => message.clientId === question.clientId));
}

/**
 * @returns what to tell the user of a call that failed: what the server said of what it rejected,
 *          or the text of the kind, as what Wicket says of the others is for developers
 */
export function failures(error: unknown, texts: Pick<ChatTexts, 'errors'>): string[] {
	if (!(error instanceof IslandCallError)) {
		return [texts.errors.error];
	}
	return error.kind === 'invalid' && error.messages.length > 0 ? [...error.messages]
		: [texts.errors[error.kind]];
}

/**
 * @returns the failures of a call as one text
 */
export function failure(error: unknown, texts: Pick<ChatTexts, 'errors'>): string {
	return failures(error, texts).join(' ');
}

/**
 * @returns the element of the page that says the look the islands are in
 */
export function lookElement(): Element | null {
	return document.querySelector('.islands__container');
}

/**
 * Remembers what has the focus in an element: an island Wicket replaces the host of is moved into
 * the new one, which takes the focus from it.
 *
 * @returns the function giving the focus back, unless something else has it by then
 */
export function keepFocus(element: Element | null | undefined): () => void {
	const focused = document.activeElement;
	if (!(focused instanceof HTMLElement) || !element?.contains(focused)) {
		return () => undefined;
	}
	return () => {
		if (focused.isConnected && (document.activeElement === document.body
			|| document.activeElement === null)) {
			focused.focus({ preventScroll: true });
		}
	};
}

/**
 * @returns the text with {0}, {1}... replaced by the values
 */
export function format(text: string, ...values: (string | number)[]): string {
	return text.replace(/\{(\d+)\}/g, (match, index: string) =>
		String(values[Number(index)] ?? match));
}

/**
 * @returns the time as hours, minutes and seconds in the language of the page
 */
export function timeOf(millis: number): string {
	return new Date(millis).toLocaleTimeString(document.documentElement.lang || undefined,
		{ hour: 'numeric', minute: '2-digit', second: '2-digit' });
}

/**
 * @returns who wrote a message, as the island says it
 */
export function authorOf(message: ChatMessage, { texts, names }: Pick<ChatProps,
	'texts' | 'names'>): string {
	return message.author === 'wicket' ? texts.wicket : format(texts.you, names[message.via]);
}
