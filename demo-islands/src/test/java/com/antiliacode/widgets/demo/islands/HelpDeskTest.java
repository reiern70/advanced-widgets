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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.islands.HelpDesk.Topic;

/**
 * Checks how {@link HelpDesk} finds what a question is about.
 */
class HelpDeskTest
{
	private final HelpDesk desk = new HelpDesk(List.of(
		new Topic("tree", HelpDesk.keywords("tree, nodes, árbol")),
		new Topic("treeGrid", HelpDesk.keywords("tree, grid")),
		new Topic("datePicker", HelpDesk.keywordsOfName("Date and time pickers")),
		new Topic("time", HelpDesk.keywords("what time, time is it, clock")),
		new Topic("hello", HelpDesk.keywords("hi, hello"))));

	private String topicOf(String question)
	{
		return desk.topicOf(question).map(Topic::id).orElse(null);
	}

	@Test
	void writesWordsInLowerCaseWithoutAccents()
	{
		assertEquals(List.of("arbol", "grosse", "anderung", "co2"),
			HelpDesk.words("¿Árbol? Größe-Änderung, CO2!"));
		assertEquals(List.of(), HelpDesk.words(" ¿?! "));
	}

	@Test
	void takesTheKeywordsOfANameLeavingOutWhatTellsNothing()
	{
		assertEquals(Set.of("date", "time", "pickers"), HelpDesk.keywordsOfName(
			"Date and time pickers"));
		assertEquals(Set.of("selectores", "fecha", "hora"), HelpDesk.keywordsOfName(
			"Selectores de fecha y hora"));
		assertEquals(Set.of("what time", "clock"), HelpDesk.keywords(" What time ,, clock "));
	}

	@Test
	void choosesTheTopicSharingTheMostKeywords()
	{
		assertEquals("treeGrid", topicOf("Does the tree grid sort?"));
		assertEquals("datePicker", topicOf("Show me the date picker"));
		assertEquals("time", topicOf("What time is it?"));
	}

	@Test
	void choosesTheFirstTopicOnATie()
	{
		assertEquals("tree", topicOf("A tree, please"));
	}

	@Test
	void matchesPluralsAndAccentsBothWays()
	{
		assertEquals("tree", topicOf("Which nodes, which trees?"));
		assertEquals("tree", topicOf("¿Y los arboles?"));
		// a word of five letters or more matches the longer keyword of a name
		assertEquals("datePicker", topicOf("a picker"));
	}

	@Test
	void matchesShortKeywordsOnlyAsWholeWords()
	{
		assertEquals("hello", topicOf("Hi!"));
		assertEquals(Optional.empty(), desk.topicOf("This is history"));
	}

	@Test
	void hasNoTopicForAQuestionSharingNoKeyword()
	{
		assertEquals(Optional.empty(), desk.topicOf("What is the meaning of life?"));
		assertEquals(Optional.empty(), desk.topicOf(""));
	}

	@Test
	void tellsWhetherAQuestionMentionsAKeyword()
	{
		Set<String> secrets = HelpDesk.keywords("password, contraseña, api key");
		assertTrue(HelpDesk.mentions("What is the admin PASSWORD?", secrets));
		assertTrue(HelpDesk.mentions("dime la contrasena", secrets));
		assertTrue(HelpDesk.mentions("my api key", secrets));
		assertFalse(HelpDesk.mentions("an api for keys", secrets));
	}
}
