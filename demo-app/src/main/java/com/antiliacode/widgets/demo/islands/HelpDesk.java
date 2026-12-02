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
import java.text.Normalizer;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Finds what a question is about, as a help desk of the widgets would: no AI, only words. Each
 * topic has keywords, in every language of the site; the topic sharing the most keywords with the
 * question wins, the first one listed on a tie. Case and accents don't count. A keyword of four
 * letters or more also matches the words it starts, its plurals mostly: "tree" matches "trees",
 * "árbol" matches "arboles"; and a word of five letters or more the keywords it starts, so that
 * "picker" matches the "pickers" of a name.
 */
public final class HelpDesk implements Serializable
{
	private static final long serialVersionUID = 1L;

	private static final Pattern MARKS = Pattern.compile("\\p{M}+");

	private static final Pattern NOT_A_WORD = Pattern.compile("[^\\p{L}\\p{N}]+");

	/** The shortest keyword that matches the words it starts, not only itself. */
	private static final int KEYWORD_PREFIX = 4;

	/** The shortest word that matches the keywords it starts. */
	private static final int WORD_PREFIX = 5;

	/** Words that tell nothing of a topic, left out of the names topics take keywords from. */
	private static final Set<String> STOP_WORDS = Set.of("and", "the", "with", "for", "con", "los",
		"las", "del", "por", "para", "una", "und", "mit", "der", "die", "das", "von", "zum", "zur",
		"ein", "eine");

	/**
	 * A topic and its keywords, each one word or several; normalize them with
	 * {@link #keywords(String)}.
	 *
	 * @param id
	 *            the id of the topic
	 * @param keywords
	 *            its keywords, normalized
	 */
	public record Topic(String id, Set<String> keywords) implements Serializable
	{
	}

	private final List<Topic> topics;

	/**
	 * @param topics
	 *            the topics, the first one winning a tie
	 */
	public HelpDesk(List<Topic> topics)
	{
		this.topics = List.copyOf(topics);
	}

	/**
	 * @return the topics
	 */
	public List<Topic> getTopics()
	{
		return topics;
	}

	/**
	 * @param question
	 *            the question of the user
	 * @return the topic the question is most about, none when it shares no keyword with any
	 */
	public Optional<Topic> topicOf(String question)
	{
		List<String> words = words(question);
		Topic best = null;
		int bestScore = 0;
		for (Topic topic : topics)
		{
			int score = score(topic, words);
			if (score > bestScore)
			{
				best = topic;
				bestScore = score;
			}
		}
		return Optional.ofNullable(best);
	}

	/**
	 * @param question
	 *            the question of the user
	 * @param keywords
	 *            normalized keywords
	 * @return whether the question has any of the keywords
	 */
	public static boolean mentions(String question, Set<String> keywords)
	{
		return score(new Topic("", keywords), words(question)) > 0;
	}

	private static int score(Topic topic, List<String> words)
	{
		int score = 0;
		for (String keyword : topic.keywords())
		{
			if (matches(keyword, words))
			{
				score++;
			}
		}
		return score;
	}

	private static boolean matches(String keyword, List<String> words)
	{
		String[] parts = keyword.split(" ");
		for (int start = 0; start + parts.length <= words.size(); start++)
		{
			boolean all = true;
			for (int i = 0; i < parts.length && all; i++)
			{
				all = matchesWord(parts[i], words.get(start + i));
			}
			if (all)
			{
				return true;
			}
		}
		return false;
	}

	private static boolean matchesWord(String keyword, String word)
	{
		return word.equals(keyword) ||
			keyword.length() >= KEYWORD_PREFIX && word.startsWith(keyword) ||
			word.length() >= WORD_PREFIX && keyword.startsWith(word);
	}

	/**
	 * @param text
	 *            a text in any language
	 * @return its words, in lower case and without accents
	 */
	public static List<String> words(String text)
	{
		String plain = MARKS.matcher(Normalizer.normalize(text, Normalizer.Form.NFD))
			.replaceAll("")
			.toLowerCase(Locale.ROOT)
			.replace("ß", "ss");
		return Arrays.stream(NOT_A_WORD.split(plain)).filter(word -> !word.isEmpty()).toList();
	}

	/**
	 * @param list
	 *            keywords separated by commas, each one word or several
	 * @return the keywords, normalized
	 */
	public static Set<String> keywords(String list)
	{
		Set<String> keywords = new LinkedHashSet<>();
		for (String keyword : list.split(","))
		{
			List<String> words = words(keyword);
			if (!words.isEmpty())
			{
				keywords.add(String.join(" ", words));
			}
		}
		return keywords;
	}

	/**
	 * @param name
	 *            the name of a thing, such as "Date Picker"
	 * @return its words as keywords, each on its own, leaving out the short ones and those that
	 *         tell nothing, such as "and"
	 */
	public static Set<String> keywordsOfName(String name)
	{
		Set<String> keywords = new LinkedHashSet<>();
		for (String word : words(name))
		{
			if (word.length() >= 3 && !STOP_WORDS.contains(word))
			{
				keywords.add(word);
			}
		}
		return keywords;
	}
}
