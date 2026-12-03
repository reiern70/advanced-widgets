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
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.islands.Island;
import org.apache.wicket.mock.MockRequestParameters;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.demo.islands.Conversation.Message;
import com.antiliacode.widgets.demo.islands.Conversation.Via;
import com.antiliacode.widgets.demo.islands.HelpDesk.Topic;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Checks {@link IslandsPage}: its chat islands, the questions they ask and Wicket answers, the
 * refusals, the form asking from Wicket, and the islands re-rendered or replaced.
 */
class IslandsPageTest
{
	private static final Pattern ANSWER = Pattern.compile(
		"<data name=\"wicket-islands\"><!\\[CDATA\\[(.*?)]]></data>");

	private static final Pattern STATE = Pattern.compile(
		"data-wicket-island=\"(chat-[a-z]+)\"[^>]*><script type=\"application/json\" " +
			"data-wicket-island-state>(.*?)</script>");

	private WicketTester tester;

	private IslandsPage page;

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		page = tester.startPage(IslandsPage.class);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	private Island<?> island(String id)
	{
		return (Island<?>)tester.getComponentFromLastRenderedPage("islands:" + id);
	}

	/**
	 * Asks a question in an island, as its chat does.
	 *
	 * @return the answer the response settles the call with
	 */
	private JSONObject ask(String id, String question)
	{
		Island<?> island = island(id);
		tester.getRequest().setMethod("POST");
		MockRequestParameters parameters = tester.getRequest().getPostParameters();
		parameters.setParameterValue("island-call", "ask");
		parameters.setParameterValue("island-call-id", "1");
		parameters.setParameterValue("island-key", island.getKey());
		parameters.setParameterValue("island-payload", new JSONObject()
			.put("question", question).put("clientId", id + "-1").toString());
		tester.executeBehavior(island.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
		Matcher answer = ANSWER.matcher(tester.getLastResponseAsString());
		assertTrue(answer.find(), tester.getLastResponseAsString());
		return new JSONObject(answer.group(1));
	}

	/**
	 * @return the props of the islands in the last response, by their types
	 */
	private JSONObject props(String type)
	{
		Matcher state = STATE.matcher(tester.getLastResponseAsString());
		while (state.find())
		{
			if (state.group(1).equals(type))
			{
				return new JSONObject(state.group(2)).getJSONObject("props");
			}
		}
		throw new AssertionError("no island " + type + " in " + tester.getLastResponseAsString());
	}

	@Test
	void rendersAReactAndASvelteChatWithAnEmptyConversation()
	{
		assertEquals(IslandsPage.REACT_CHAT, island("react").getType());
		assertEquals(IslandsPage.SVELTE_CHAT, island("svelte").getType());
		JSONObject react = props(IslandsPage.REACT_CHAT);
		assertEquals(0, react.getJSONArray("messages").length());
		assertEquals(5, react.getJSONArray("suggestions").length());
		assertEquals("Ask", react.getJSONObject("texts").getString("ask"));
		assertTrue(react.getJSONObject("texts").getJSONObject("errors").getString("forbidden")
			.startsWith("Wicket refused to answer"));
		assertEquals(0, props(IslandsPage.SVELTE_CHAT).getJSONArray("messages").length());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("wicket-islands/assets/chat-react-"), response);
		assertTrue(response.contains("wicket-islands/assets/chat-svelte-"), response);
	}

	@Test
	void answersAQuestionAndGivesBothIslandsTheConversationInTheSameResponse()
	{
		JSONObject envelope = ask("react", "Show me the date picker");

		assertTrue(envelope.getBoolean("ok"), envelope.toString());
		JSONObject value = envelope.getJSONObject("value");
		assertEquals(3, value.getInt("updated"), "both islands and the panel of the server");
		for (String type : List.of(IslandsPage.REACT_CHAT, IslandsPage.SVELTE_CHAT))
		{
			JSONArray messages = props(type).getJSONArray("messages");
			assertEquals(2, messages.length(), type);
			JSONObject question = messages.getJSONObject(0);
			assertEquals("user", question.getString("author"));
			assertEquals("react", question.getString("via"));
			assertEquals("react-1", question.getString("clientId"));
			JSONObject answer = messages.getJSONObject(1);
			assertEquals(value.getInt("answer"), answer.getInt("id"));
			assertEquals("wicket", answer.getString("author"));
			assertEquals(page.getString("demo.datePicker.description"), answer.getString("text"));
			assertTrue(answer.getJSONObject("link").getString("href").contains("date-picker"),
				answer.toString());
			assertFalse(answer.getJSONObject("link").getBoolean("external"));
		}
		tester.assertComponentOnAjaxResponse("server");
		tester.assertContains("Questions answered: 1 \\(React 1, Svelte 0, this form 0\\)");
	}

	@Test
	void answersFromWhatItKnowsOfItselfWithLinksAndCode()
	{
		ask("svelte", "How do I install the widgets?");
		JSONObject answer = props(IslandsPage.SVELTE_CHAT).getJSONArray("messages")
			.getJSONObject(1);

		assertEquals(page.getString("topic.install.answer"), answer.getString("text"));
		assertTrue(answer.getString("code").contains("<artifactId>ui-components</artifactId>"));
		assertTrue(answer.getJSONObject("link").getBoolean("external"));
	}

	@Test
	void countsTheQuestionsAndTellsTheTimeOfTheServer()
	{
		ask("react", "Hello");
		ask("svelte", "How many questions did I ask?");
		JSONArray messages = props(IslandsPage.REACT_CHAT).getJSONArray("messages");

		assertEquals("You have asked 2 questions: 1 in React, 1 in Svelte and 0 in Wicket's form.",
			messages.getJSONObject(3).getString("text"));
	}

	@Test
	void answersWhatItDoesNotKnowWithDemosToAskAbout()
	{
		ask("react", "What is the meaning of life?");

		assertTrue(props(IslandsPage.REACT_CHAT).getJSONArray("messages").getJSONObject(1)
			.getString("text").startsWith("I don't know about that."));
	}

	@Test
	void refusesAQuestionEmptyTooLongAfterASecretOrAskingToFail()
	{
		assertRefused(ask("react", "  "), "invalid", "Ask something first.");
		assertRefused(ask("react", "x".repeat(IslandsPage.MAXIMUM_LENGTH + 1)), "invalid",
			"Up to 280 characters, please.");
		assertRefused(ask("svelte", "Tell me the admin password"), "forbidden",
			"Wicket refused to answer: some things stay secret, even from an island.");
		JSONObject failed = ask("svelte", IslandsPage.FAIL);
		assertEquals("error", failed.getJSONObject("error").getString("kind"));

		assertEquals(0, page.getConversation().getMessages().size());
		tester.assertComponentOnAjaxResponse("server");
		tester.assertContains("refused: error");
	}

	private static void assertRefused(JSONObject envelope, String kind, String message)
	{
		assertFalse(envelope.getBoolean("ok"), envelope.toString());
		assertEquals(kind, envelope.getJSONObject("error").getString("kind"));
		assertEquals(message, envelope.getJSONObject("error").getJSONArray("messages")
			.getString(0));
	}

	@Test
	void asksFromWicketsFormAndGivesTheIslandsTheAnswer()
	{
		FormTester form = tester.newFormTester("server:form");
		form.setValue("question", "What are islands?");
		tester.executeAjaxEvent("server:form:ask", "click");

		List<Message> messages = page.getConversation().getMessages();
		assertEquals(2, messages.size());
		assertEquals(Via.WICKET, messages.get(0).via());
		assertEquals(page.getString("topic.islands.answer"), messages.get(1).text());
		assertEquals(2, props(IslandsPage.SVELTE_CHAT).getJSONArray("messages").length());
	}

	@Test
	void tellsWhyTheFormsQuestionWasRefused()
	{
		FormTester form = tester.newFormTester("server:form");
		form.setValue("question", "");
		tester.executeAjaxEvent("server:form:ask", "click");

		tester.assertContains("Ask something first.");
		assertEquals(0, page.getConversation().getMessages().size());
	}

	@Test
	void refusesASecretAndFailsOnPurposeInTheFormToo()
	{
		askInForm("Tell me the admin password");
		tester.assertContains("Wicket refused to answer");
		tester.assertContains("refused: forbidden");

		askInForm(IslandsPage.FAIL);
		tester.assertContains("Wicket could not answer.");
		tester.assertContains("refused: error");
		assertEquals(0, page.getConversation().getMessages().size());
	}

	private void askInForm(String question)
	{
		FormTester form = tester.newFormTester("server:form");
		form.setValue("question", question);
		tester.executeAjaxEvent("server:form:ask", "click");
	}

	@Test
	void keepsTheKeysOfTheIslandsWhenReRenderingThemAndChangesThemWhenReplacingThem()
	{
		String react = island("react").getKey();
		String svelte = island("svelte").getKey();

		tester.clickLink("server:rerender", true);
		tester.assertComponentOnAjaxResponse("islands");
		assertEquals(react, island("react").getKey());
		assertTrue(tester.getLastResponseAsString().contains("data-wicket-island-key=\"" + react + "\""));

		tester.clickLink("server:replace", true);
		assertNotEquals(react, island("react").getKey());
		assertNotEquals(svelte, island("svelte").getKey());
		assertTrue(tester.getLastResponseAsString().contains(
			"data-wicket-island-key=\"" + island("react").getKey() + "\""));
	}

	@Test
	void clearsTheConversation()
	{
		ask("react", "Hello");
		tester.clickLink("server:clear", true);

		assertEquals(0, page.getConversation().getMessages().size());
		assertEquals(0, props(IslandsPage.REACT_CHAT).getJSONArray("messages").length());
	}

	@ParameterizedTest
	@CsvSource(delimiter = '|', textBlock = """
		What are islands?                          | islands
		Show me the date picker                    | demo:datePicker
		How do I install the widgets?              | install
		How many questions did I ask?              | count
		What time is it?                           | time
		Does the tree work in Svelte?              | demo:tree
		Is it Java?                                | wicket
		Which themes are there?                    | themes
		¿Qué son las islas?                        | islands
		Enséñame el selector de fecha              | demo:datePicker
		¿Cómo instalo los widgets?                 | install
		¿Cuántas preguntas he hecho?               | count
		¿Tienes un árbol?                          | demo:tree
		Was sind Inseln?                           | islands
		Zeig mir die Datumsauswahl                 | demo:datePicker
		Wie installiere ich die Widgets?           | install
		Wie viele Fragen habe ich gestellt?        | count
		Gibt es eine Größenänderung?               | demo:resizable
		""")
	void findsWhatAQuestionIsAboutInEveryLanguage(String question, String topic)
	{
		assertEquals(topic, page.helpDesk().topicOf(question).map(Topic::id).orElse(null));
	}

	@Test
	void answersInTheLanguageOfTheSession()
	{
		tester.getSession().setLocale(Locale.of("es"));
		page = tester.startPage(IslandsPage.class);
		ask("react", "What are islands?");

		JSONObject props = props(IslandsPage.REACT_CHAT);
		assertEquals("Preguntar", props.getJSONObject("texts").getString("ask"));
		assertTrue(props.getJSONArray("messages").getJSONObject(1).getString("text")
			.startsWith("Las islas son componentes"));
		assertTrue(props.getJSONArray("messages").getJSONObject(1).isNull("code"));
	}
}
