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

import { useEffect, useLayoutEffect, useRef, useState, version, type FormEvent,
	type KeyboardEvent } from 'react';

import { Button, LookProvider, lookOf, Scrollable, type ScrollableHandle } from '@antilia/react';
import { useIsland } from '@apache-wicket/islands-react';

import { ask, authorOf, failure, format, keepFocus, lookElement, newClientId, timeOf, waiting,
	type ChatProps, type PendingQuestion } from './chat.js';

/**
 * The chat in React, the peer of a Wicket island: the conversation Wicket keeps, as its props have
 * it, a question asked by a promise, and what the island alone knows: the draft, the questions on
 * their way, the last error and how long the last answer took.
 */
export default function ChatIsland(props: ChatProps) {
	const [look] = useState(() => lookOf(lookElement()));
	return <LookProvider look={look}><Chat {...props} /></LookProvider>;
}

function Chat({ texts, messages, suggestions, maxLength, names }: ChatProps) {
	const { call, signal } = useIsland<ChatProps>();
	const [draft, setDraft] = useState('');
	const [pending, setPending] = useState<PendingQuestion[]>([]);
	const [error, setError] = useState<string | null>(null);
	const [status, setStatus] = useState<string | null>(null);
	const [answer, setAnswer] = useState<number | null>(null);
	const [mountedAt] = useState(() => Date.now());
	const [updates, setUpdates] = useState(0);
	const [shown, setShown] = useState(messages);
	const section = useRef<HTMLElement>(null);
	const scroller = useRef<ScrollableHandle>(null);
	const scrolled = useRef(0);
	const asking = waiting(pending, messages);

	// every update of the server brings the conversation anew
	if (shown !== messages) {
		setShown(messages);
		setUpdates(updates + 1);
	}

	// the island moved into its new host: the list is where the user scrolled it, as before
	useLayoutEffect(() => {
		const list = scroller.current?.element;
		if (list) {
			list.scrollTop = scrolled.current;
		}
	}, [messages]);

	// a new message, or a question on its way, shows at the bottom
	useEffect(() => {
		scroller.current?.scrollToBottom();
	}, [messages.length, asking.length]);

	const send = async (text: string) => {
		const question = { clientId: newClientId('react'), text: text.trim() };
		const focusAgain = keepFocus(section.current);
		setPending((questions) => [...questions, question]);
		setError(null);
		const started = performance.now();
		try {
			const result = await ask(call, question);
			setStatus(format(texts.answered, Math.round(performance.now() - started),
				result.updated));
			setAnswer(result.answer);
		} catch (e) {
			if (!signal.aborted) {
				setError(failure(e, texts));
				setStatus(null);
				setDraft((current) => current || question.text);
			}
		} finally {
			setPending((questions) => questions.filter((q) => q !== question));
			focusAgain();
		}
	};

	const submit = (event: FormEvent) => {
		event.preventDefault();
		if (draft.trim()) {
			void send(draft);
			setDraft('');
		}
	};

	const enter = (event: KeyboardEvent<HTMLTextAreaElement>) => {
		if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
			submit(event);
		}
	};

	return (
		<section ref={section} className="chat chat--react" aria-label={format(texts.label, 'React')}>
			<header className="chat__header">
				<span className="chat__badge">React {version}</span>
				<span className="chat__life">{format(texts.life, timeOf(mountedAt), updates)}</span>
			</header>
			<Scrollable ref={scroller} className="chat__messages" role="log" aria-live="polite"
				onScroll={(event) => {
					scrolled.current = event.currentTarget.scrollTop;
				}}>
				{messages.length === 0 && asking.length === 0
					&& <p className="chat__empty">{texts.empty}</p>}
				{messages.map((message) => (
					<article key={message.id} data-message={message.id}
						className={`chat__message chat__message--${message.author}` +
							(message.id === answer ? ' chat__message--answer' : '')}>
						<span className="chat__author">{authorOf(message, { texts, names })}</span>
						<p className="chat__text">{message.text}</p>
						{message.code && <pre className="chat__code"><code>{message.code}</code></pre>}
						{message.link && (
							<a className="chat__link" href={message.link.href}
								{...(message.link.external
									? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
								{message.link.label}
							</a>)}
						<time className="chat__time">{message.time}</time>
					</article>
				))}
				{asking.map((question) => (
					<article key={question.clientId}
						className="chat__message chat__message--user chat__message--pending">
						<span className="chat__author">{format(texts.you, 'React')}</span>
						<p className="chat__text">{question.text}</p>
					</article>
				))}
				{asking.length > 0 && <p className="chat__thinking">{texts.thinking}</p>}
			</Scrollable>
			{suggestions.length > 0 && (
				<div className="chat__suggestions" role="group" aria-label={texts.suggestions}>
					{suggestions.map((suggestion) => (
						<button key={suggestion} type="button" className="chat__suggestion"
							onClick={() => void send(suggestion)}>{suggestion}</button>
					))}
				</div>
			)}
			<form className="chat__form" onSubmit={submit}>
				<textarea className="chat__input" rows={2} value={draft} maxLength={maxLength}
					aria-label={texts.question} placeholder={texts.placeholder}
					onChange={(event) => setDraft(event.target.value)} onKeyDown={enter} />
				<Button type="submit" variant="primary" label={texts.ask} />
			</form>
			{error && <p className="chat__error" role="alert">{error}</p>}
			{status && !error && <p className="chat__status">{status}</p>}
		</section>
	);
}
