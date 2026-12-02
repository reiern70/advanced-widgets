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

import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.antiliacode.widgets.demo.islands.Conversation.Link;

/**
 * The props of a chat island, what the browser gets of the page: Wicket Islands writes them as JSON
 * into the markup of the island, where {@code ChatProps} of {@code frontend/demo/src/islands/chat.ts}
 * reads them.
 *
 * @param texts
 *            the texts, in the language of the page
 * @param messages
 *            the conversation, the oldest message first
 * @param suggestions
 *            questions to try
 * @param maxLength
 *            the longest question, in characters
 * @param names
 *            the names of where the user asks, by their ids
 */
public record ChatProps(Texts texts, List<Message> messages, List<String> suggestions, int maxLength,
	Map<String, String> names)
{
	/**
	 * The texts of a chat, by what they are for.
	 */
	public record Texts(String label, String life, String empty, String you, String wicket,
		String thinking, String question, String placeholder, String ask, String suggestions,
		String answered, Map<String, String> errors)
	{
	}

	/**
	 * A message of the conversation, its time written in the language of the page.
	 */
	public record Message(int id, String author, String via, String text, String time, Link link,
		String code, String clientId)
	{
		/**
		 * @return the message as the islands take it
		 */
		static Message of(Conversation.Message message, Locale locale)
		{
			return new Message(message.id(), message.answer() ? "wicket" : "user",
				message.via().id(), message.text(),
				DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT).withLocale(locale)
					.format(message.time()),
				message.link(), message.code(), message.clientId());
		}
	}

	/**
	 * What an island sends to ask, untrusted as anything a browser sends.
	 *
	 * @param question
	 *            the question
	 * @param clientId
	 *            the id the island gave it
	 */
	public record Ask(String question, String clientId)
	{
	}

	/**
	 * What the promise of a question resolves to.
	 *
	 * @param answer
	 *            the id of the answer among the messages
	 * @param updated
	 *            how many components the response replaces
	 */
	public record Answered(int answer, int updated)
	{
	}
}
