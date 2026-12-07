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
package com.antiliacode.widgets.clipboard;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.markup.IMarkupCacheKeyProvider;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

class ClipboardCopyBehaviorTest extends WicketTestCase
{
	/** The template of the check mark and the status, in the look of Antilia. */
	private static final String TEMPLATE = "<template><span class=\"antilia-clipboard-copied\" " +
		"aria-hidden=\"true\"><svg viewBox=\"0 0 24 24\"><path d=\"M4 12l5 5L20 6\" " +
		"fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" " +
		"stroke-linejoin=\"round\"></path></svg></span><span class=\"antilia-clipboard-status\" " +
		"role=\"status\"></span></template>";

	@Test
	void writesTheEscapedTextTheTriggerAndWhatTheBrowserShows()
	{
		tester.startPage(new TestPage(new ClipboardCopyBehavior(Model.of("<a \"b\">"))
			.setTrigger(ClipboardCopyBehavior.Trigger.DOUBLE_CLICK)));

		TagTester tag = tester.getTagByWicketId("phone");
		assertEquals("<a \"b\">", tag.getAttribute("data-antilia-copy"));
		assertEquals("dblclick", tag.getAttribute("data-antilia-copy-on"));
		assertEquals("Copied", tag.getAttribute("data-antilia-copied"));
		assertEquals("antilia-clipboard-host", tag.getAttribute("data-antilia-host-class"));
		String page = tester.getLastResponseAsString();
		assertTrue(page.contains("data-antilia-copy=\"&lt;a &quot;b&quot;&gt;\""), page);
		assertTrue(page.contains(">555" + TEMPLATE + "</span>"), page);
	}

	@Test
	void copiesOnAClickByDefaultWithTheScriptsAfterWicketsAjaxAndNoInlineScript()
	{
		tester.startPage(new BarePage());

		assertNull(tester.getTagByWicketId("phone").getAttribute("data-antilia-copy-on"));
		String page = tester.getLastResponseAsString();
		int ajax = page.indexOf("wicket-ajax");
		int script = page.indexOf("ClipboardCopyBehavior/antilia-clipboard.js");
		assertTrue(ajax >= 0 && script > ajax, "the script follows Wicket's Ajax: " + page);
		assertTrue(page.contains("ClipboardCopyBehavior/antilia-clipboard.css"), page);
		assertFalse(page.contains("Wicket.Clipboard"), page);
		assertFalse(page.matches("(?s).*<script(?![^>]*\\ssrc=)[^>]*>.*"),
			"no inline script: " + page);
	}

	@Test
	void takesAClickTriggerTheMarkupNamedOff()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555"))
			.setTrigger(ClipboardCopyBehavior.Trigger.DOUBLE_CLICK)
			.setTrigger(ClipboardCopyBehavior.Trigger.CLICK),
			"<span wicket:id=\"phone\" data-antilia-copy-on=\"dblclick\"></span>");
		tester.startPage(page);

		assertNull(tester.getTagByWicketId("phone").getAttribute("data-antilia-copy-on"));
		assertEquals(ClipboardCopyBehavior.Trigger.CLICK,
			((ClipboardCopyBehavior)page.get("phone").getBehaviors().get(0)).getTrigger());
	}

	@Test
	void saysCopiedInTheLanguageOfTheSession()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		tester.startPage(new TestPage(new ClipboardCopyBehavior(Model.of("555"))));

		assertEquals("Kopiert",
			tester.getTagByWicketId("phone").getAttribute("data-antilia-copied"));
	}

	@Test
	void copiesANullTextAsAnEmptyOne()
	{
		tester.startPage(new TestPage(new ClipboardCopyBehavior(Model.of((String)null))));

		assertEquals("", tester.getTagByWicketId("phone").getAttribute("data-antilia-copy"));
	}

	@Test
	void leavesTheTemplateOutOfATagWithoutBody()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555")),
			"<input type=\"button\" wicket:id=\"phone\" value=\"Copy\"/>");
		page.replace(new WebMarkupContainer("phone")
			.add(new ClipboardCopyBehavior(Model.of("555"))));
		tester.startPage(page);

		assertEquals("555", tester.getTagByWicketId("phone").getAttribute("data-antilia-copy"));
		assertFalse(tester.getLastResponseAsString().contains("<template>"));
	}

	@Test
	void writesTheTemplateIntoAComponentAnAjaxAnswerRendersAgain()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555")));
		tester.startPage(page);
		tester.executeAjaxEvent(page.get("refresh"), "click");

		String answer = tester.getLastResponseAsString();
		assertTrue(answer.contains(">555" + TEMPLATE + "</span>"), answer);
		assertEquals(1, answer.split("<template>", -1).length - 1, answer);
	}

	@SuppressWarnings("deprecation")
	@Test
	void withinOnlyRendersTheScripts()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555")));
		page.get("phone").remove(page.get("phone").getBehaviors().get(0));
		page.get("phone").add(ClipboardCopyBehavior.within());
		tester.startPage(page);

		String html = tester.getLastResponseAsString();
		assertTrue(html.contains("ClipboardCopyBehavior/antilia-clipboard.js"), html);
		assertTrue(html.contains("ClipboardCopyBehavior/antilia-clipboard.css"), html);
		assertFalse(html.contains("data-antilia-copy"), "the component itself copies nothing");
		assertFalse(html.contains("<template>"), html);
	}

	@Test
	void copiesATextFromAnAjaxAnswer()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555")));
		tester.startPage(page);
		tester.executeAjaxEvent(page.get("copy"), "click");

		String answer = tester.getLastResponseAsString();
		assertTrue(answer.contains("Wicket.Event.publish(" +
			"\"/antilia/call/antilia.clipboard.copy\", " +
			"{\"text\":\"a \\\"b\\\" \\u003c\\/script\\u003e\"});"),
			answer);
	}

	@Test
	void copiesNoTextLongerThanTheMost()
	{
		TestPage page = new TestPage(new ClipboardCopyBehavior(Model.of("555")));
		tester.startPage(page);
		page.text = "x".repeat(ClipboardCopyBehavior.MAX_TEXT + 1);

		assertThrows(IllegalArgumentException.class,
			() -> tester.executeAjaxEvent(page.get("copy"), "click"));
	}

	/** A page of one copy element, and nothing else. */
	public static class BarePage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		BarePage()
		{
			add(new Label("phone", "555").add(new ClipboardCopyBehavior(Model.of("555"))));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream(
				"<html><head></head><body><span wicket:id=\"phone\"></span></body></html>");
		}
	}

	public static class TestPage extends WebPage
		implements
			IMarkupResourceStreamProvider,
			IMarkupCacheKeyProvider
	{
		private static final long serialVersionUID = 1L;

		private final String markup;

		String text = "a \"b\" </script>";

		TestPage(Behavior behavior)
		{
			this(behavior, "<span wicket:id=\"phone\"></span>");
		}

		TestPage(Behavior behavior, String markup)
		{
			this.markup = markup;
			add(new Label("phone", "555").add(behavior).setOutputMarkupId(true));
			add(new AjaxLink<Void>("refresh")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					target.add(TestPage.this.get("phone"));
				}
			});
			add(new AjaxLink<Void>("copy")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					ClipboardCopyBehavior.copy(target, text);
				}
			});
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" + markup +
				"<a wicket:id=\"refresh\">Refresh</a><a wicket:id=\"copy\">Copy</a></body></html>");
		}

		@Override
		public String getCacheKey(MarkupContainer container, Class<?> containerClass)
		{
			return null;
		}
	}
}
