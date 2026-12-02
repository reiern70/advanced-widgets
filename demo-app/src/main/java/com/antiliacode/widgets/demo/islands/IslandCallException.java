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
package com.antiliacode.widgets.demo.islands;

import java.util.List;
import java.util.Locale;

/**
 * Refuses a call of an {@link Island}: the promise of the call in the browser rejects with an
 * {@code IslandCallError} of the kind, carrying the messages, which the island may show the user.
 */
public class IslandCallException extends RuntimeException
{
	private static final long serialVersionUID = 1L;

	/**
	 * Why the server refused a call. The browser knows two more kinds, {@code expired} and
	 * {@code network}, which it finds out by itself.
	 */
	public enum Kind
	{
		/** What the island sent is wrong: a call it does not have, a payload not as expected. */
		INVALID,
		/** The user may not do that. */
		FORBIDDEN,
		/** The server could not answer. */
		ERROR;

		/**
		 * @return the kind as the browser names it
		 */
		public String id()
		{
			return name().toLowerCase(Locale.ROOT);
		}
	}

	private final Kind kind;

	private final List<String> messages;

	/**
	 * @param kind
	 *            why the call is refused
	 * @param messages
	 *            what to tell the user, in the language of the page; none for the text of the kind
	 *            that the island has
	 */
	public IslandCallException(Kind kind, String... messages)
	{
		super(kind.id() + (messages.length > 0 ? ": " + String.join(" ", messages) : ""));
		this.kind = kind;
		this.messages = List.of(messages);
	}

	/**
	 * @return why the call is refused
	 */
	public Kind getKind()
	{
		return kind;
	}

	/**
	 * @return what to tell the user
	 */
	public List<String> getMessages()
	{
		return messages;
	}
}
