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
package com.antiliacode.widgets.collapsible;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.Component;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.icon.SvgIcon;

class CollapsibleContractTest extends WicketTestCase
{
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"collapsed.html", () -> new TestPage("Country", panel -> {
		}),
		"expanded.html", () -> new TestPage("Country", panel -> panel.setExpanded(true)),
		"remembered.html", () -> new TestPage("Country", panel -> panel.setRememberExpanded(true)),
		"remembered-open.html",
		() -> new TestPage("Country", panel -> panel.setRememberExpanded(true).setExpanded(true)),
		"actions.html", () -> new TestPage("Country (2)", panel -> {
			panel.setExpanded(true);
			panel.addAction(Model.of("Clear"), SvgIcon.ERASER, target -> {
			});
		}));

	@BeforeEach
	void stripWicketTags()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
	}

	@Test
	void writesEachStateAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "collapsible", Set.of(), PAGES, Locale.ENGLISH);
	}

	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String title, Consumer<CollapsiblePanel> setUp)
		{
			super("<div wicket:id=\"panel\"></div>");
			CollapsiblePanel panel = new CollapsiblePanel("panel", Model.of(title))
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected Component newBody(String id)
				{
					return new Label(id, "Panama <&> Spain");
				}
			};
			panel.setOutputMarkupId(true);
			setUp.accept(panel);
			add(panel);
		}
	}
}
