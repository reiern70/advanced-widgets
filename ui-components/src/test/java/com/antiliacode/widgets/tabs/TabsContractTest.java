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
package com.antiliacode.widgets.tabs;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.icon.IIcon;

/** The markup {@link TabbedPanel} writes is that of the tabs' contract in each state a server writes. */
class TabsContractTest extends WicketTestCase
{
	private static final Set<String> BROWSER = Set.of("loading", "overflowing", "menu-open", "closed");

	private static final IIcon FILE = () -> "<svg viewBox=\"0 0 24 24\" width=\"16\" height=\"16\" " +
		"aria-hidden=\"true\" focusable=\"false\"><path d=\"M6 3h9l4 4v14H6z\" fill=\"none\" " +
		"stroke=\"currentColor\" stroke-width=\"2\"></path></svg>";

	private static final IIcon SHARE = () -> "<svg viewBox=\"0 0 24 24\" width=\"14\" height=\"14\" " +
		"aria-hidden=\"true\" focusable=\"false\"><path d=\"M12 15V3 M7 8l5-5 5 5 M5 13v8h14v-8\" " +
		"fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" stroke-linecap=\"round\"></path></svg>";

	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"settings.html", () -> new TestPage(settings(null)),
		"billing.html", () -> new TestPage(settings("billing")),
		"reports.html", () -> new TestPage(reports(null)),
		"reports-stock.html", () -> new TestPage(reports("stock")),
		"editor.html", () -> new TestPage(editor()));

	private static TabbedPanel settings(String selected)
	{
		return new TabbedPanel("tabs", Model.of(selected))
			.addTab(tab("profile", "Your profile", "<span>Ana</span>"))
			.addTab(tab("billing", "Billing", "<span>Free</span> <a href=\"/settings\">Upgrade</a>"));
	}

	private static TabbedPanel reports(String selected)
	{
		return new TabbedPanel("tabs", Model.of(selected))
			.setOrientation(TabsOrientation.VERTICAL).setDesign(TabsDesign.PILLS)
			.addTab(lazy("sales", "Sales", "<span>1200</span>").setCaching(false))
			.addTab(lazy("stock", "Stock", "<span>40</span>"))
			.addTab(lazy("staff", "Staff", "<span>3</span>"));
	}

	private static TabbedPanel editor()
	{
		return new TabbedPanel("tabs").setLabel(Model.of("Open files"))
			.addTab(tab("notes", "Notes", "<textarea name=\"notes\">Buy milk</textarea>").setIcon(FILE)
				.setClosable(true).addAction(share("Share Notes")))
			.addTab(tab("draft", "Draft", "<input name=\"subject\" value=\"Hello\">").setIcon(FILE)
				.setClosable(true).setModified(true).addAction(share("Share Draft")))
			.addTab(tab("report", "Report", "<input name=\"total\" value=\"12\">").setIcon(FILE)
				.setClosable(true).setCloseOnServer(true))
			.addTab(tab("help", "Help", "<p>Ask us.</p>"));
	}

	private static TabAction share(String title)
	{
		return new TabAction(SHARE, Model.of(title))
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target, Tab tab, Component button)
			{
			}
		};
	}

	private static Tab tab(String name, String title, String markup)
	{
		return new Tab(name, Model.of(title))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return new Label(id, markup).setEscapeModelStrings(false);
			}
		};
	}

	private static LazyTab lazy(String name, String title, String markup)
	{
		return new LazyTab(name, Model.of(title))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return new Label(id, markup).setEscapeModelStrings(false);
			}
		};
	}

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		ContractFixtures.checkStates(tester, "tabs", BROWSER, PAGES, Locale.ENGLISH,
			"data-antilia-tabs");
	}

	/** A page of tabs. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(TabbedPanel tabs)
		{
			super("<div wicket:id=\"tabs\"></div>");
			add(tabs);
		}
	}
}
