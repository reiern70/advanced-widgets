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
package com.antiliacode.widgets.menu;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.Component;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.link.ExternalLink;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.icon.IIcon;

/**
 * The markup {@link Menu} writes is that of the menu's contract of {@code @antilia/rendered}, in
 * each state a server writes: its element, a {@code <div>} in the page's {@code <nav>}, where the
 * fixtures have the {@code <nav>}, as the contract allows.
 */
class MenuContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes: submenus the user opened or closed. */
	private static final Set<String> BROWSER = Set.of("open", "inline-closed");

	private static final IIcon HOME = () -> "<i class=\"icon-home\"></i>";

	private static final IIcon HELP = () ->
		"<svg viewBox=\"0 0 16 16\"><circle cx=\"8\" cy=\"8\" r=\"7\"></circle></svg>";

	/** The page of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"bar.html", () -> new TestPage(notes()),
		"bar-hover.html", () -> new TestPage(notes().setOpenOnHover(true)),
		"inline.html", () -> new TestPage(new Menu("menu", List.of(
			new SubMenu(Model.of("Guide")).add(
				new SubMenu(Model.of("Basics")).add(
					new Item("Introduction", "/guide/intro").setSelected(true),
					new Item("Setup", "/guide/setup")),
				MenuSeparator.INSTANCE,
				new Item("Questions", "/guide/faq")),
			new Item("About", "/about")))
			.setOrientation(MenuOrientation.VERTICAL).setDesign(MenuDesign.PILLS).setInline(true)
			.setLabel(Model.of("Menu"))),
		"disabled.html", () -> new TestPage(new Menu("menu", List.of(
			new SubMenu(Model.of("Tags")).setEnabled(false).add(
				new Item("Work", null).setSelected(true),
				new Item("Family", null)),
			new Item("Archive", null).setEnabled(false)))
			.setOrientation(MenuOrientation.VERTICAL).setDesign(MenuDesign.SIDEBAR).setInline(true)
			.setLabel(Model.of("Menu"))));

	/** @return the bar of the notes, as the fixtures of the closed menu have it */
	private static Menu notes()
	{
		return new Menu("menu", List.of(
			new Item("Home", "/notes").setIcon(HOME).setSelected(true),
			new SubMenu(Model.of("File")).add(
				new Item("New", null),
				new Item("Save", null),
				MenuSeparator.INSTANCE,
				new SubMenu(Model.of("Export")).add(new Item("PDF", null), new Item("HTML", null))),
			new Item("Administer", null),
			new Item("Help", "https://example.com/help").setIcon(HELP))).setLabel(Model.of("Notes"));
	}

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "menu", BROWSER, PAGES, Locale.ENGLISH,
			"data-antilia-menu");
	}

	/** An item of the fixtures: its link an {@code <a>} to the address given, or to none. */
	private static class Item extends MenuItem
	{
		private static final long serialVersionUID = 1L;

		private final String href;

		Item(String label, String href)
		{
			super(Model.of(label));
			this.href = href;
		}

		@Override
		public Component getLink(String id)
		{
			return href != null ? new ExternalLink(id, href) : new WebMarkupContainer(id);
		}
	}

	/** A page of a menu, in a {@code <nav>} of its own. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(Menu menu)
		{
			super("<nav wicket:id=\"menu\"></nav>");
			add(menu);
		}
	}
}
