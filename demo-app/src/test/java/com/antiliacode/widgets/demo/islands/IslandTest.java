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

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.mock.MockApplication;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Checks {@link Island}: the host it renders, its props as JSON data, its key, and the answers to
 * its calls.
 */
class IslandTest
{
	private static final Pattern STATE = Pattern.compile(
		"<script type=\"application/json\" data-island-state>(.*?)</script>");

	private static final Pattern SETTLE = Pattern.compile(
		"AntiliaIslands\\.settle\\((.*)\\);\\}\\)\\(\\);");

	private WicketTester tester;

	private IslandPage page;

	@BeforeEach
	void start()
	{
		tester = new WicketTester(new MockApplication());
		page = tester.startPage(new IslandPage());
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	@Test
	void rendersItsHostWithItsTypeItsKeyItsPropsAndItsRoot()
	{
		TagTester host = TagTester.createTagByAttribute(tester.getLastResponseAsString(),
			"data-island", "test");
		assertEquals(page.island.getMarkupId(), host.getAttribute("id"));
		assertEquals(page.island.getKey(), host.getAttribute("data-island-key"));
		assertEquals(12, page.island.getKey().length());
		assertTrue(host.getValue().endsWith("<div data-island-root></div>"), host.getValue());

		JSONObject state = state();
		assertEquals("Wicket", state.getJSONObject("props").getString("name"));
		assertEquals(new JSONArray().put("echo").put("refuse").put("fail").toString(),
			state.getJSONArray("calls").toString());
		assertEquals("POST", state.getJSONObject("ajax").getString("m"));
		assertTrue(state.getJSONObject("ajax").getString("u").contains("island"),
			state.toString());
	}

	@Test
	void writesItsPropsAsDataNoBrowserRuns()
	{
		page.props.put("name", "</script><script>alert(1)</script>");
		tester.startPage(page);

		String response = tester.getLastResponseAsString();
		assertFalse(response.contains("<script>alert(1)"), response);
		assertEquals("</script><script>alert(1)</script>",
			state().getJSONObject("props").getString("name"));
	}

	@Test
	void keepsItsKeyAcrossRendersAndANewIslandHasAnother()
	{
		String key = page.island.getKey();
		tester.startPage(page);
		assertEquals(key, TagTester.createTagByAttribute(tester.getLastResponseAsString(),
			"data-island", "test").getAttribute("data-island-key"));

		assertNotEquals(key, new Island("other", "test", JSONObject::new).getKey());
	}

	@Test
	void answersACallWithItsValueAfterTheComponentsItUpdates()
	{
		JSONObject envelope = call("echo", page.island.getKey(), "{\"text\":\"hi\"}");

		assertEquals("7", envelope.getString("call"));
		assertTrue(envelope.getBoolean("ok"));
		assertEquals("hi", envelope.getJSONObject("value").getString("text"));
		String response = tester.getLastResponseAsString();
		int component = response.indexOf("<component id=\"" + page.counter.getMarkupId() + "\"");
		assertTrue(component >= 0, response);
		assertTrue(component < response.indexOf("AntiliaIslands.settle("), response);
	}

	@Test
	void rejectsACallWithTheKindAndTheMessagesItWasRefusedWith()
	{
		JSONObject envelope = call("refuse", page.island.getKey(), "{}");

		assertFalse(envelope.getBoolean("ok"));
		assertEquals("forbidden", envelope.getJSONObject("error").getString("kind"));
		assertEquals("Not you.", envelope.getJSONObject("error").getJSONArray("messages")
			.getString(0));
	}

	@Test
	void rejectsACallThatFailedAsAnErrorTellingNothing()
	{
		JSONObject envelope = call("fail", page.island.getKey(), "{}");

		assertFalse(envelope.getBoolean("ok"));
		assertEquals("error", envelope.getJSONObject("error").getString("kind"));
		assertEquals(0, envelope.getJSONObject("error").getJSONArray("messages").length());
	}

	@Test
	void rejectsAnUnknownCallAnotherKeyOrAPayloadNotJsonAsInvalid()
	{
		assertInvalid(call("nothing", page.island.getKey(), "{}"));
		assertInvalid(call("echo", "an island replaced", "{}"));
		assertInvalid(call("echo", page.island.getKey(), "{not json"));
	}

	private static void assertInvalid(JSONObject envelope)
	{
		assertFalse(envelope.getBoolean("ok"), envelope.toString());
		assertEquals("invalid", envelope.getJSONObject("error").getString("kind"));
	}

	private JSONObject state()
	{
		Matcher state = STATE.matcher(tester.getLastResponseAsString());
		assertTrue(state.find(), tester.getLastResponseAsString());
		return new JSONObject(state.group(1));
	}

	/**
	 * Calls the island as the islands runtime does.
	 *
	 * @return the answer the response settles the call with
	 */
	private JSONObject call(String name, String key, String payload)
	{
		tester.getRequest().setParameter(Island.PARAMETER_CALL, name);
		tester.getRequest().setParameter(Island.PARAMETER_CALL_ID, "7");
		tester.getRequest().setParameter(Island.PARAMETER_KEY, key);
		tester.getRequest().setParameter(Island.PARAMETER_PAYLOAD, payload);
		tester.executeBehavior(page.island.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
		Matcher settle = SETTLE.matcher(tester.getLastResponseAsString());
		assertTrue(settle.find(), tester.getLastResponseAsString());
		return new JSONObject(settle.group(1));
	}

	/**
	 * A page with an island whose calls echo the payload, refuse or fail, and a counter the echo
	 * updates.
	 */
	public static class IslandPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		final JSONObject props = new JSONObject().put("name", "Wicket");

		final Island island;

		final Label counter;

		private int calls;

		IslandPage()
		{
			counter = new Label("counter", () -> calls);
			counter.setOutputMarkupId(true);
			add(counter);
			island = new Island("island", "test", () -> props)
				.onCall("echo", (payload, target) -> {
					calls++;
					target.add(counter);
					return payload;
				})
				.onCall("refuse", (payload, target) -> {
					throw new IslandCallException(IslandCallException.Kind.FORBIDDEN, "Not you.");
				})
				.onCall("fail", (payload, target) -> {
					throw new IllegalStateException("on purpose, in a test");
				});
			add(island);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><body><span wicket:id=\"counter\"></span>" +
				"<div wicket:id=\"island\"></div></body></html>");
		}
	}
}
