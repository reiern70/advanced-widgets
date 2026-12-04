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

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.resource.loader.IStringResourceLoader;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.theme.ThemeBehaviorTest.OwnTheme;

/**
 * Chooses the themes of the components, and those of an application too.
 */
class ThemeChoiceTest extends WicketTestCase
{
	@Test
	void listsTheThemesOfTheComponentsByTheirClasses()
	{
		tester.startPage(new ChoicePage(Model.of(Theme.BLUE), null));

		assertEquals(Theme.values().length,
			tester.getLastResponseAsString().split("<option ", -1).length - 1);
		TagTester blue = TagTester.createTagByAttribute(tester.getLastResponseAsString(), "value",
			"antilia-theme-blue");
		assertEquals("selected", blue.getAttribute("selected"));
		assertEquals("Blue", blue.getValue());
	}

	@Test
	void anApplicationsThemesAreChosenAsThoseOfTheComponents()
	{
		// the name the application gives one of its themes
		tester.getApplication().getResourceSettings().getStringResourceLoaders().add(0,
			new IStringResourceLoader()
			{
				@Override
				public String loadStringResource(Class<?> clazz, String key, Locale locale,
					String style, String variation)
				{
					return "theme.own-theme-ocean".equals(key) ? "Ocean" : null;
				}

				@Override
				public String loadStringResource(Component component, String key, Locale locale,
					String style, String variation)
				{
					return loadStringResource((Class<?>)null, key, locale, style, variation);
				}
			});
		List<ITheme> themes = new ArrayList<>(List.of(Theme.values()));
		themes.addAll(List.of(OwnTheme.values()));
		IModel<ITheme> theme = Model.of(Theme.BLUE);
		ChoicePage page = tester.startPage(new ChoicePage(theme, themes));

		String html = tester.getLastResponseAsString();
		assertEquals("Ocean", TagTester.createTagByAttribute(html, "value", "own-theme-ocean")
			.getValue(), "its name from the application's properties");
		assertEquals("own-theme-night", TagTester.createTagByAttribute(html, "value",
			"own-theme-night").getValue(), "its class without a name");

		tester.getRequest().getPostParameters().setParameterValue("theme", "own-theme-ocean");
		tester.executeAjaxEvent("form:theme", "change");

		assertEquals(OwnTheme.OCEAN, theme.getObject());
		assertEquals(1, page.changes);
	}

	public static class ChoicePage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		int changes;

		ChoicePage(IModel<ITheme> theme, List<ITheme> themes)
		{
			Form<Void> form = new Form<>("form");
			add(form);
			if (themes == null)
			{
				form.add(new ThemeChoice("theme", theme)
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected void onThemeChanged(AjaxRequestTarget target)
					{
						changes++;
					}
				});
			}
			else
			{
				form.add(new ThemeChoice("theme", theme, themes)
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected void onThemeChanged(AjaxRequestTarget target)
					{
						changes++;
					}
				});
			}
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" +
				"<form wicket:id=\"form\"><select wicket:id=\"theme\"></select></form>" +
				"</body></html>");
		}
	}
}
