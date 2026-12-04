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
package com.antiliacode.widgets.theme;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

class ThemeBehaviorTest extends WicketTestCase
{
	@Test
	void addsTheClassOfTheThemeAndItsStyleSheet()
	{
		tester.startPage(new ThemedPage(Model.of(Theme.RED)));

		assertEquals("box antilia-theme antilia-theme-red",
			tester.getTagByWicketId("themed").getAttribute("class"));
		tester.assertContains("antilia-theme.*\\.css");
	}

	@Test
	void switchesWithItsModel()
	{
		IModel<Theme> theme = Model.of(Theme.BLUE);
		tester.startPage(new ThemedPage(theme));

		theme.setObject(Theme.GREEN);
		tester.startPage(tester.getLastRenderedPage());

		assertEquals("box antilia-theme antilia-theme-green",
			tester.getTagByWicketId("themed").getAttribute("class"));
	}

	@Test
	void noThemeWithoutAModelObject()
	{
		tester.startPage(new ThemedPage(Model.of((Theme)null)));

		assertEquals("box", tester.getTagByWicketId("themed").getAttribute("class"));
		tester.assertContains("antilia-theme.*\\.css");
	}

	@Test
	void anApplicationsThemeIsPutOnAsAThemeOfTheComponents()
	{
		tester.startPage(new ThemedPage(Model.of(OwnTheme.OCEAN)));

		TagTester themed = tester.getTagByWicketId("themed");
		assertEquals("box antilia-theme own-theme-ocean", themed.getAttribute("class"));
		assertEquals("ocean", themed.getAttribute("data-own-theme"));
		String page = tester.getLastResponseAsString();
		int components = page.indexOf("antilia-theme.css");
		int own = page.indexOf("own-theme.css");
		assertTrue(components >= 0 && own > components,
			"its style sheet comes after that of the components' themes");
	}

	@Test
	void aLookTakesTheColorModeOfAnApplicationsTheme()
	{
		tester.startPage(new LooksTest.LookedPage(Model.of(OwnTheme.NIGHT),
			Model.of(Look.BOOTSTRAP)));

		TagTester themed = tester.getTagByWicketId("themed");
		assertEquals("box antilia-theme own-theme-night antilia-look-bootstrap",
			themed.getAttribute("class"));
		assertEquals("dark", themed.getAttribute("data-bs-theme"));
	}

	@Test
	void onlyTheThemesOfBootstrapSetItsColorModeWithoutALook()
	{
		tester.startPage(new ThemedPage(Model.of(Theme.BOOTSTRAP_DARK)));
		assertEquals("dark", tester.getTagByWicketId("themed").getAttribute("data-bs-theme"));

		tester.startPage(new ThemedPage(Model.of(Theme.BOOTSTRAP)));
		assertEquals("light", tester.getTagByWicketId("themed").getAttribute("data-bs-theme"));

		tester.startPage(new ThemedPage(Model.of(Theme.DARK)));
		assertNull(tester.getTagByWicketId("themed").getAttribute("data-bs-theme"));

		tester.startPage(new ThemedPage(Model.of(OwnTheme.NIGHT)));
		assertNull(tester.getTagByWicketId("themed").getAttribute("data-bs-theme"));
	}

	@Test
	void everyThemeHasItsClassInTheStyleSheet() throws Exception
	{
		String css = new String(Theme.class.getResourceAsStream("antilia-theme.css").readAllBytes(),
			"UTF-8");
		for (Theme theme : Theme.values())
		{
			assertTrue(Pattern.compile("^\\." + theme.getCssClass() + "\\s*[{,]", Pattern.MULTILINE)
				.matcher(css)
				.find(), theme.name());
		}
	}

	@Test
	void everyThemeSetsEveryProperty() throws Exception
	{
		String css = new String(Theme.class.getResourceAsStream("antilia-theme.css").readAllBytes(),
			"UTF-8");
		List<String> properties = new ArrayList<>(ThemeEditorPanel.PROPERTIES);
		for (String color : List.of("primary", "accent", "accent-hover", "text", "surface",
			"success", "error", "warning", "info"))
		{
			properties.add(color + "-rgb");
		}
		for (Theme theme : Theme.values())
		{
			Set<String> set = new HashSet<>();
			Matcher block = Pattern.compile("^([^{}/*]+)\\{([^}]*)\\}", Pattern.MULTILINE).matcher(css);
			while (block.find())
			{
				if (Pattern.compile("(^|,)\\s*\\." + theme.getCssClass() + "\\s*(,|$)")
					.matcher(block.group(1).strip())
					.find())
				{
					Matcher property = Pattern.compile("--antilia-theme-([a-z-]+):")
						.matcher(block.group(2));
					while (property.find())
					{
						set.add(property.group(1));
					}
				}
			}
			for (String property : properties)
			{
				assertTrue(set.contains(property), theme.name() + " sets --antilia-theme-" + property);
			}
		}
	}

	/**
	 * The themes of an application: CSS classes of its own style sheet.
	 */
	enum OwnTheme implements ITheme
	{
		OCEAN("own-theme-ocean", false),

		NIGHT("own-theme-night", true);

		private final String cssClass;

		private final boolean dark;

		OwnTheme(String cssClass, boolean dark)
		{
			this.cssClass = cssClass;
			this.dark = dark;
		}

		@Override
		public String getCssClass()
		{
			return cssClass;
		}

		@Override
		public boolean isDark()
		{
			return dark;
		}

		@Override
		public void renderHead(IHeaderResponse response)
		{
			response.render(CssHeaderItem.forUrl("own-theme.css"));
		}

		@Override
		public void onComponentTag(ComponentTag tag)
		{
			tag.put("data-own-theme", name().toLowerCase());
		}
	}

	public static class ThemedPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		ThemedPage(IModel<? extends ITheme> theme)
		{
			add(new WebMarkupContainer("themed").add(new ThemeBehavior(theme)));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" +
				"<div wicket:id=\"themed\" class=\"box\"></div></body></html>");
		}
	}
}
