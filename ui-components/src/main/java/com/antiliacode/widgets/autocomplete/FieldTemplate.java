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
package com.antiliacode.widgets.autocomplete;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.util.string.Strings;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;
import com.github.openjson.JSONTokener;

/** A row or action template whose {@code {{path}}} become {@code data-antilia-field} elements. */
final class FieldTemplate
{
	static final String ATTRIBUTE = "data-antilia-field";

	static final String LABEL = "@label";

	static final String LABEL_MATCH = "@labelMatch";

	static final String ID = "@id";

	static final String INDEX = "@index";

	static final int MAX_FIELDS = 32;

	static final int MAX_FIELD_LENGTH = 1000;

	private static final Pattern PLACEHOLDER = Pattern.compile(
		"\\{\\{\\{\\s*(@?[\\w$.]+)\\s*\\}\\}\\}|\\{\\{\\s*(@?[\\w$.]+)\\s*\\}\\}");

	private final String markup;

	private final List<String> fields;

	private FieldTemplate(String markup, List<String> fields)
	{
		this.markup = markup;
		this.fields = fields;
	}

	/** Throws IllegalArgumentException for a value in a tag or another engine's braces. */
	static FieldTemplate of(String template)
	{
		StringBuilder markup = new StringBuilder(template.length() + 64);
		List<String> fields = new ArrayList<>();
		Matcher matcher = PLACEHOLDER.matcher(template);
		int from = 0;
		boolean inTag = false;
		while (matcher.find())
		{
			String before = template.substring(from, matcher.start());
			unread(before, template);
			inTag = inTag(before, inTag);
			if (inTag)
			{
				throw new IllegalArgumentException("The value " + matcher.group() +
					" of an autocomplete's template is in a tag: values go in the text of an " +
					"element, never in an attribute: " + template);
			}
			String name = matcher.group(1) != null ? matcher.group(1) : matcher.group(2);
			markup.append(before).append("<span ").append(ATTRIBUTE).append("=\"")
				.append(Strings.escapeMarkup(name)).append("\"></span>");
			if (!fields.contains(name))
			{
				fields.add(name);
			}
			from = matcher.end();
		}
		unread(template.substring(from), template);
		markup.append(template, from, template.length());
		return new FieldTemplate(markup.toString(), fields);
	}

	private static void unread(String markup, String template)
	{
		if (markup.contains("{{"))
		{
			throw new IllegalArgumentException("An autocomplete's template has braces it does not " +
				"read, as a block of another engine: only {{path}} and {{{path}}} are values: " +
				template);
		}
	}

	private static boolean inTag(String markup, boolean began)
	{
		boolean in = began;
		for (int i = 0; i < markup.length(); i++)
		{
			char c = markup.charAt(i);
			if (c == '<')
			{
				in = true;
			}
			else if (c == '>')
			{
				in = false;
			}
		}
		return in;
	}

	String markup()
	{
		return markup;
	}

	List<String> fields()
	{
		return fields;
	}

	/** The fields to send, at most {@link #MAX_FIELDS}, without the label. */
	static List<String> sent(Collection<FieldTemplate> templates)
	{
		Set<String> names = new LinkedHashSet<>();
		for (FieldTemplate template : templates)
		{
			for (String name : template.fields)
			{
				if (!LABEL.equals(name) && !LABEL_MATCH.equals(name) && names.size() < MAX_FIELDS)
				{
					names.add(name);
				}
			}
		}
		return new ArrayList<>(names);
	}

	/** The fields' texts, each cut to {@link #MAX_FIELD_LENGTH}. */
	static Map<String, String> texts(List<String> names, String json, String id, int index)
	{
		Map<String, String> texts = new LinkedHashMap<>();
		Object data = parse(json);
		for (String name : names)
		{
			String text;
			if (ID.equals(name))
			{
				text = id;
			}
			else if (INDEX.equals(name))
			{
				text = String.valueOf(index);
			}
			else
			{
				text = textOf(at(data, name));
			}
			if (text != null)
			{
				texts.put(name, text.length() > MAX_FIELD_LENGTH ? text.substring(0,
					MAX_FIELD_LENGTH) : text);
			}
		}
		return texts;
	}

	private static Object parse(String json)
	{
		try
		{
			return json == null ? null : new JSONTokener(json).nextValue();
		}
		catch (RuntimeException e)
		{
			return null;
		}
	}

	private static Object at(Object data, String path)
	{
		Object value = data;
		for (String key : path.split("\\.", -1))
		{
			if (value instanceof JSONObject object)
			{
				value = object.opt(key);
			}
			else if (value instanceof JSONArray array && key.matches("\\d+"))
			{
				value = array.opt(Integer.parseInt(key));
			}
			else
			{
				return null;
			}
		}
		return value;
	}

	private static String textOf(Object value)
	{
		if (value instanceof String text)
		{
			return text;
		}
		if (value instanceof Number || value instanceof Boolean)
		{
			return String.valueOf(value);
		}
		return null;
	}
}
