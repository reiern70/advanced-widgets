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

import java.io.Serializable;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * The conversation of the Islands demo, which the page keeps: the chats in React and Svelte show it
 * from their props, so it outlives them.
 */
public class Conversation implements Serializable
{
	private static final long serialVersionUID = 1L;

	/** The most messages kept, the oldest going first. */
	public static final int MAXIMUM = 60;

	/** Where a question was asked. */
	public enum Via
	{
		/** In the React island. */
		REACT,
		/** In the Svelte island. */
		SVELTE,
		/** In the form Wicket renders. */
		WICKET;

		/**
		 * @return the name the islands know it by
		 */
		public String id()
		{
			return name().toLowerCase(Locale.ROOT);
		}

		/**
		 * @param id
		 *            the name an island gives
		 * @return the island, {@code null} for none of them
		 */
		public static Via ofIsland(String id)
		{
			return REACT.id().equals(id) ? REACT : SVELTE.id().equals(id) ? SVELTE : null;
		}
	}

	/**
	 * A link of an answer.
	 *
	 * @param href
	 *            where it goes
	 * @param label
	 *            its text
	 * @param external
	 *            whether it goes to another site
	 */
	public record Link(String href, String label, boolean external) implements Serializable
	{
	}

	/**
	 * A message.
	 *
	 * @param id
	 *            its id, growing
	 * @param answer
	 *            whether Wicket wrote it, answering; otherwise the user did
	 * @param via
	 *            where the user asked
	 * @param text
	 *            its text
	 * @param time
	 *            when it was written
	 * @param link
	 *            a link, {@code null} for none
	 * @param code
	 *            a piece of code, {@code null} for none
	 * @param clientId
	 *            the id the island gave the question, {@code null} for none
	 */
	public record Message(int id, boolean answer, Via via, String text, LocalTime time, Link link,
		String code, String clientId) implements Serializable
	{
		/**
		 * @return the message as the islands take it, the time in the language given
		 */
		public JSONObject toJson(Locale locale)
		{
			JSONObject json = new JSONObject()
				.put("id", id)
				.put("author", answer ? "wicket" : "user")
				.put("via", via.id())
				.put("text", text)
				.put("time", DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
					.withLocale(locale).format(time));
			if (link != null)
			{
				json.put("link", new JSONObject()
					.put("href", link.href())
					.put("label", link.label())
					.put("external", link.external()));
			}
			if (code != null)
			{
				json.put("code", code);
			}
			if (clientId != null)
			{
				json.put("clientId", clientId);
			}
			return json;
		}
	}

	private final List<Message> messages = new ArrayList<>();

	private final Map<Via, Integer> questions = new EnumMap<>(Via.class);

	private int lastId;

	/**
	 * Adds a question of the user.
	 *
	 * @return the question
	 */
	public Message ask(Via via, String text, String clientId, LocalTime time)
	{
		questions.merge(via, 1, Integer::sum);
		return add(new Message(++lastId, false, via, text, time, null, null, clientId));
	}

	/**
	 * Adds Wicket's answer to a question.
	 *
	 * @return the answer
	 */
	public Message answer(Message question, String text, Link link, String code, LocalTime time)
	{
		return add(new Message(++lastId, true, question.via(), text, time, link, code, null));
	}

	private Message add(Message message)
	{
		messages.add(message);
		while (messages.size() > MAXIMUM)
		{
			messages.remove(0);
		}
		return message;
	}

	/**
	 * @return the messages, the oldest first
	 */
	public List<Message> getMessages()
	{
		return List.copyOf(messages);
	}

	/**
	 * @return how many questions were asked there
	 */
	public int questions(Via via)
	{
		return questions.getOrDefault(via, 0);
	}

	/**
	 * @return how many questions were asked
	 */
	public int questions()
	{
		return questions.values().stream().mapToInt(Integer::intValue).sum();
	}

	/**
	 * Forgets every message and question.
	 */
	public void clear()
	{
		messages.clear();
		questions.clear();
	}

	/**
	 * @return the messages as the islands take them
	 */
	public JSONArray toJson(Locale locale)
	{
		JSONArray json = new JSONArray();
		messages.forEach(message -> json.put(message.toJson(locale)));
		return json;
	}
}
