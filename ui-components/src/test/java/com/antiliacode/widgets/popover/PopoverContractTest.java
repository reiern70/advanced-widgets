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
package com.antiliacode.widgets.popover;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

class PopoverContractTest extends WicketTestCase
{
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"closed.html", () -> new PopoverPage(false, true, true, false),
		"open.html", () -> new PopoverPage(true, true, true, false),
		"untitled.html", () -> new PopoverPage(true, false, true, false),
		"plain.html", () -> new PopoverPage(true, false, false, false),
		"styled.html", () -> new PopoverPage(true, true, true, true));

	@BeforeEach
	void stripWicketTags()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
	}

	@Test
	void writesEachStateAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "popover", Set.of("placed", "closing"), PAGES,
			Locale.ENGLISH);
	}

	@Test
	void closesAsTheBrowserSaysAndWritesItClosed()
	{
		PopoverPage page = tester.startPage(new PopoverPage(true, true, true, false));
		close(page, "1");

		assertFalse(page.popover.isOpen());
		assertEquals(1, page.closed);
		tester.assertComponentOnAjaxResponse(page.popover);
		assertFalse(tester.getLastResponseAsString().contains("antilia-popover-body"));
	}

	@Test
	void leavesALaterOpeningOpen()
	{
		PopoverPage page = tester.startPage(new PopoverPage(true, true, true, false));
		close(page, "2");
		close(page, "one");
		close(page, null);

		assertTrue(page.popover.isOpen());
		assertEquals(0, page.closed);
	}

	private void close(PopoverPage page, String opening)
	{
		if (opening != null)
		{
			tester.getRequest().setParameter("opening", opening);
		}
		tester.executeBehavior(page.popover.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
	}

	@Test
	void opensAnewInAnAjaxResponse()
	{
		PopoverPage page = tester.startPage(new PopoverPage(false, true, true, false));
		tester.clickLink("trigger");
		tester.clickLink("trigger");

		assertTrue(page.popover.isOpen());
		tester.assertComponentOnAjaxResponse(page.popover);
		assertTrue(tester.getLastResponseAsString().contains("data-antilia-popover=\"2\""));
	}

	@Test
	void showsItsContentInItsBody()
	{
		PopoverPage page = new PopoverPage(true, true, true, false);
		page.popover.setContent(new Label(PopoverPanel.CONTENT_ID, "More"));
		tester.startPage(page);

		tester.assertContains("All systems run &lt;&amp;&gt;<div>More</div></div>");
		assertThrows(IllegalArgumentException.class,
			() -> page.popover.setContent(new WebMarkupContainer("other")));
	}

	@Test
	void takesAWidthOfANumberAndAUnitAlone()
	{
		PopoverPanel popover = new PopoverPanel("p");

		assertThrows(IllegalArgumentException.class, () -> popover.setMaxWidth("1px;color:red"));
		popover.setMaxWidth("40ch").setMaxWidth(null);
	}

	@Test
	void bringsItsScriptAndStyleSheets()
	{
		tester.startPage(new PopoverPage(false, true, true, false));

		tester.assertContains("antilia-popover.js");
		tester.assertContains("antilia-popover.css");
		tester.assertContains("antilia-popover-server.css");
	}

	/** A page of a trigger and its popover. */
	public static class PopoverPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		final AjaxLink<Void> trigger = new AjaxLink<>("trigger")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				popover.open(target, this);
			}
		};

		final PopoverPanel popover;

		int closed;

		PopoverPage(boolean open, boolean titled, boolean closable, boolean styled)
		{
			super("<div wicket:id=\"p\"></div>");
			add(trigger);
			popover = new PopoverPanel("p")
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onClose(AjaxRequestTarget target)
				{
					closed++;
				}
			};
			popover.setText(Model.of("All systems run <&>")).setClosable(closable);
			if (titled)
			{
				popover.setTitle(Model.of("Server status"));
			}
			if (styled)
			{
				popover.setPlacement(PopoverPlacement.TOP_LEFT)
					.setMaxWidth("16rem")
					.setVariant(PopoverVariant.INFO)
					.setDesign(PopoverDesign.CALLOUT);
			}
			if (open)
			{
				popover.open(trigger);
			}
			add(popover);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" +
				"<button wicket:id=\"trigger\" type=\"button\">Status</button>" +
				"<div class=\"fixture\"><div wicket:id=\"p\"></div></div></body></html>");
		}
	}
}
