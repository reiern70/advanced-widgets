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
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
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

import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.demo.datatable.DatabaseLocator;
import com.antiliacode.widgets.demo.datatable.User;
import com.antiliacode.widgets.demo.datatable.UserEditPanel;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Checks {@link JsonTableIslandPage}: the columns its table islands have from the Wicket grid, the
 * users they save and delete, what is refused, the selection, the form of Wicket they open, and the
 * users marked as stale.
 */
class JsonTableIslandPageTest
{
	private static final Pattern ANSWER = Pattern.compile(
		"<data name=\"wicket-islands\"><!\\[CDATA\\[(.*?)]]></data>");

	private static final Pattern STATE = Pattern.compile(
		"data-wicket-island=\"(table-[a-z]+)\"[^>]*><script type=\"application/json\" " +
			"data-wicket-island-state>(.*?)</script>");

	private static final Pattern INVALIDATED = Pattern.compile("invalidate[^<]*users");

	private static final String FORM = "dialog:overlay:dialog:content:body:form";

	private WicketTester tester;

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		tester.startPage(JsonTableIslandPage.class);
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
	 * Calls the server in an island.
	 *
	 * @return the answer the response settles the call with
	 */
	private JSONObject call(String id, String name, JSONObject payload)
	{
		Island<?> island = island(id);
		tester.getRequest().setMethod("POST");
		MockRequestParameters parameters = tester.getRequest().getPostParameters();
		parameters.setParameterValue("island-call", name);
		parameters.setParameterValue("island-call-id", "1");
		parameters.setParameterValue("island-key", island.getKey());
		parameters.setParameterValue("island-payload", payload.toString());
		tester.executeBehavior(island.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
		Matcher answer = ANSWER.matcher(tester.getLastResponseAsString());
		assertTrue(answer.find(), tester.getLastResponseAsString());
		return new JSONObject(answer.group(1));
	}

	private static JSONObject save(String key, String firstName, String country)
	{
		return new JSONObject().put("key", key == null ? JSONObject.NULL : key).put("user",
			new JSONObject().put("firstName", firstName).put("lastName", "Lovelace")
				.put("country", country).put("city", "London").put("address", "1 Square"));
	}

	private JSONObject state(String type)
	{
		Matcher state = STATE.matcher(tester.getLastResponseAsString());
		while (state.find())
		{
			if (state.group(1).equals(type))
			{
				return new JSONObject(state.group(2));
			}
		}
		throw new AssertionError("no island " + type + " in " + tester.getLastResponseAsString());
	}

	private static List<String> strings(JSONArray array)
	{
		List<String> strings = new ArrayList<>();
		for (int i = 0; i < array.length(); i++)
		{
			strings.add(array.getString(i));
		}
		return strings;
	}

	private static void assertStale(JSONObject envelope)
	{
		assertEquals("[\"users\"]", envelope.getJSONArray("invalidate").toString());
	}

	private static User user(long id)
	{
		return DatabaseLocator.getLargeDatabase().get(id);
	}

	@Test
	void givesBothIslandsTheColumnsOfTheWicketGridAndTheUrlsOfTheirPagelessCalls()
	{
		for (String type : List.of(JsonTableIslandPage.REACT_TABLE, JsonTableIslandPage.SVELTE_TABLE))
		{
			JSONObject state = state(type);
			JSONObject props = state.getJSONObject("props");
			JSONArray columns = props.getJSONArray("columns");
			List<String> ids = new ArrayList<>();
			for (int i = 0; i < columns.length(); i++)
			{
				ids.add(columns.getJSONObject(i).getString("id"));
				assertFalse(columns.getJSONObject(i).getString("template").isEmpty());
			}
			assertTrue(ids.containsAll(List.of("firstName", "lastName", "city")), ids.toString());
			JSONObject texts = props.getJSONObject("texts");
			assertEquals("Edit in Wicket", texts.getString("editInWicket"));
			assertEquals("Wicket does not allow that.", texts.getJSONObject("errors").getString(
				"forbidden"));
			String pageless = state.toString();
			for (String name : List.of("rows", "users", "existing"))
			{
				assertTrue(pageless.contains("wicket-islands-call/" + name) ||
					pageless.contains("wicket-islands-call\\/" + name), pageless);
			}
		}
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("wicket-islands/assets/table-react-"), response);
		assertTrue(response.contains("wicket-islands/assets/table-svelte-"), response);
		// the grid the columns come from is never rendered
		tester.assertInvisible("columns");
	}

	@Test
	void savesAUserAndTellsTheIslandsTheUsersChanged()
	{
		JSONObject envelope = call("react", "save", save("1", " Ada ", "gb"));

		assertTrue(envelope.getBoolean("ok"), envelope.toString());
		assertEquals("Ada", envelope.getJSONObject("value").getString("firstName"));
		assertStale(envelope);
		assertEquals("Ada", user(1).getFirstName());
		assertEquals("GB", user(1).getCountry());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("Ada Lovelace saved, both tables told"), response);

		envelope = call("svelte", "save", save(null, "Grace", "US"));
		assertTrue(envelope.getBoolean("ok"), envelope.toString());
		assertStale(envelope);
		assertEquals("Grace", user(Long.parseLong(envelope.getJSONObject("value").getString("key")))
			.getFirstName());
	}

	@Test
	void rejectsWhatIsWrongWithAUserInTheLanguageOfThePage()
	{
		String before = user(1).getFirstName();
		JSONObject envelope = call("react", "save", save("1", " ", "ZZ"));

		assertFalse(envelope.getBoolean("ok"), envelope.toString());
		JSONObject error = envelope.getJSONObject("error");
		assertEquals("invalid", error.getString("kind"));
		assertEquals(List.of("'First name' is required.", "Choose a country."),
			strings(error.getJSONArray("messages")));
		assertEquals(0, envelope.getJSONArray("invalidate").length(), envelope.toString());
		assertEquals(before, user(1).getFirstName());

		envelope = call("svelte", "save", save("1", "x".repeat(101), "GB"));
		assertEquals(List.of("'First name' is longer than 100 characters."), strings(envelope
			.getJSONObject("error").getJSONArray("messages")));

		tester.getSession().setLocale(Locale.GERMAN);
		tester.startPage(JsonTableIslandPage.class);
		envelope = call("react", "save", save("1", "", "GB"));
		List<String> messages = strings(envelope.getJSONObject("error").getJSONArray("messages"));
		assertEquals(1, messages.size());
		assertTrue(messages.get(0).contains("Vorname"), messages.toString());

		envelope = call("react", "save", new JSONObject().put("key", "1"));
		assertEquals(List.of("Es gibt keinen Benutzer zum Speichern."), strings(envelope
			.getJSONObject("error").getJSONArray("messages")));
	}

	@Test
	void deletesAUserAndRefusesOneThatIsGone()
	{
		JSONObject payload = new JSONObject().put("key", "2");
		JSONObject envelope = call("svelte", "delete", payload);

		assertTrue(envelope.getBoolean("ok"), envelope.toString());
		assertStale(envelope);
		assertThrows(IllegalArgumentException.class, () -> user(2));

		for (String name : List.of("delete", "edit"))
		{
			envelope = call("react", name, payload);
			assertEquals("invalid", envelope.getJSONObject("error").getString("kind"));
			assertEquals(List.of("That user no longer exists."), strings(envelope
				.getJSONObject("error").getJSONArray("messages")));
			assertStale(envelope);
		}
		envelope = call("react", "delete", new JSONObject().put("key", "drop table"));
		assertEquals("invalid", envelope.getJSONObject("error").getString("kind"));
	}

	@Test
	void showsTheSelectionInThePanelOfWicket()
	{
		tester.assertLabel("server:selectedReact", "Nobody selected");
		tester.assertInvisible("server:details");

		call("react", "select", new JSONObject().put("keys", new JSONArray(
			List.of("3", "5000", "4"))));
		tester.assertLabel("server:selectedReact", "2 selected: " + name(3) + ", " + name(4));
		tester.assertLabel("server:selectedSvelte", "Nobody selected");
		tester.assertLabel("server:details:name", name(4));
		// the model of the user, which the label just read
		tester.getLastRenderedPage().detach();

		call("svelte", "delete", new JSONObject().put("key", "4"));
		tester.assertLabel("server:selectedReact", "1 selected: " + name(3));
		tester.assertInvisible("server:details");

		JSONObject envelope = call("react", "select", new JSONObject().put("keys", new JSONArray(
			new int[JsonTableIslandPage.MAXIMUM_SELECTED + 1])));
		assertFalse(envelope.getBoolean("ok"), envelope.toString());
		tester.assertLabel("server:selectedReact", "1 selected: " + name(3));
	}

	private static String name(long id)
	{
		return user(id).getFirstName() + " " + user(id).getLastName();
	}

	@Test
	void opensTheFormOfWicketFromAnIslandAndTellsTheIslandsOnceItSaves()
	{
		JSONObject envelope = call("react", "edit", new JSONObject().put("key", "5"));
		assertTrue(envelope.getBoolean("ok"), envelope.toString());
		tester.assertComponent("dialog:overlay:dialog:content:body", UserEditPanel.class);

		FormTester form = tester.newFormTester(FORM);
		form.setValue("fields:firstName", "Zoltan");
		tester.executeAjaxEvent(FORM + ":save", "click");

		assertEquals("Zoltan", user(5).getFirstName());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains(name(5) + " saved, both tables told"), response);
		assertTrue(INVALIDATED.matcher(response).find(), response);
	}

	@Test
	void opensTheFormOfWicketForANewUserAndForTheOneSelectedLast()
	{
		tester.clickLink("server:newUser");
		tester.assertComponent("dialog:overlay:dialog:content:body", UserEditPanel.class);
		assertNull(tester.newFormTester(FORM).getForm().get("fields:firstName")
			.getDefaultModelObject());

		tester.startPage(JsonTableIslandPage.class);
		call("svelte", "select", new JSONObject().put("keys", new JSONArray(List.of("6"))));
		tester.clickLink("server:details:edit");
		assertEquals(user(6).getFirstName(), tester.newFormTester(FORM).getForm()
			.get("fields:firstName").getDefaultModelObject());
	}

	@Test
	void keepsTheIslandsWhenTheirContainerIsRenderedAgainAndMakesNewOnesWhenReplaced()
	{
		String key = island("react").getKey();
		call("react", "select", new JSONObject().put("keys", new JSONArray(List.of("3"))));

		tester.clickLink("server:rerender");
		assertEquals(key, island("react").getKey());
		assertEquals(key, stateKey());
		tester.assertLabel("server:selectedReact", "1 selected: " + name(3));

		tester.clickLink("server:replace");
		assertNotEquals(key, island("react").getKey());
		tester.assertLabel("server:selectedReact", "Nobody selected");
		tester.assertInvisible("server:details");
	}

	private String stateKey()
	{
		Matcher key = Pattern.compile("data-wicket-island=\"table-react\"[^>]*" +
			"data-wicket-island-key=\"([^\"]+)\"").matcher(tester.getLastResponseAsString());
		assertTrue(key.find(), tester.getLastResponseAsString());
		return key.group(1);
	}
}
