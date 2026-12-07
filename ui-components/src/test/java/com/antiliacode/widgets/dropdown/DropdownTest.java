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
package com.antiliacode.widgets.dropdown;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.form.AjaxFormComponentUpdatingBehavior;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.Markup;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

class DropdownTest extends WicketTestCase
{
	@Test
	void writesTheDropdownAroundTheSelectWithoutInlineScript()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		tester.assertContains("antilia-dropdown.*\\.js");
		tester.assertContains("antilia-dropdown.*\\.css");
		tester.assertContains("antilia-dropdown-server.*\\.css");
		String body = tester.getLastResponseAsString();
		assertFalse(body.contains("Wicket.Dropdown"), "no inline script");
		assertFalse(body.contains("style="), "no inline style");
		for (Dropdown<?> dropdown : List.of(page.single))
		{
			String id = dropdown.getMarkupId();
			assertTrue(body.contains("<div class=\"antilia-dropdown\" id=\"" + id + "-dropdown\" " +
				"data-antilia-dropdown=\"\""), body);
			assertTrue(body.contains("id=\"" + id + "-toggle\""), body);
			assertTrue(body.contains("id=\"" + id + "-list\""), body);
		}
		assertTrue(body.contains("<div class=\"antilia-dropdown antilia-dropdown-multiple\" id=\"" +
			page.multiple.getMarkupId() + "-dropdown\""), body);
		assertEquals("multiple", tester.getTagByWicketId("multiple").getAttribute("multiple"));
		assertTrue(tester.getTagByWicketId("single").getAttribute("class")
			.contains("antilia-dropdown-native"));
		assertEquals(page.single.getMarkupId() + "-dropdown",
			page.single.getAjaxRegionMarkupId());
	}

	@Test
	void replacesItsWholeWrapperInAnAjaxUpdate()
	{
		TestPage page = new TestPage();
		page.single.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				target.add(getComponent());
			}
		});
		tester.startPage(page);

		tester.newFormTester("form", false).select("single", 2);
		tester.executeAjaxEvent(page.single, "change");

		String answer = tester.getLastResponseAsString();
		String id = page.single.getMarkupId();
		assertTrue(answer.contains("<component id=\"" + id + "-dropdown\""), answer);
		assertTrue(answer.contains("title=\"Cherry\""), answer);
		assertFalse(answer.contains("Wicket.Dropdown"), answer);
	}

	@Test
	void showsItselfInAnAjaxUpdateFromItsPlaceholder()
	{
		TestPage page = new TestPage();
		page.single.setOutputMarkupPlaceholderTag(true);
		page.single.setVisible(false);
		page.multiple.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				target.add(page.single.setVisible(true));
			}
		});
		tester.startPage(page);
		String id = page.single.getMarkupId();
		assertTrue(tester.getLastResponseAsString().contains("id=\"" + id + "-dropdown\""),
			"the placeholder has the wrapper's id");

		tester.executeAjaxEvent(page.multiple, "change");

		String answer = tester.getLastResponseAsString();
		assertTrue(answer.contains("<component id=\"" + id + "-dropdown\""), answer);
	}

	@Test
	void readsTheOptionsOfAnySelect()
	{
		WebMarkupContainer plain = new WebMarkupContainer("plain");
		plain.add(new DropdownBehavior());
		tester.startComponentInPage(plain, Markup.of("<select wicket:id=\"plain\">" +
				"<option value=\"a\">A &amp; b</option>" +
				"<optgroup label=\"More\" disabled><option value=\"c\" selected>C</option>" +
				"</optgroup><option value=\"d\" disabled>  D\n d </option></select>"));

		String body = tester.getLastResponseAsString();
		assertTrue(body.contains("title=\"C\"><span class=\"antilia-dropdown-value\">C</span>"),
			body);
		assertTrue(body.contains("aria-selected=\"false\"><span class=\"antilia-dropdown-text\">" +
			"A &amp; b</span>"), body);
		assertTrue(body.contains("<div class=\"antilia-dropdown-group-label\" id=\"" +
			plain.getMarkupId() + "-group-0\" " +
			"role=\"presentation\">More</div>"), body);
		assertTrue(body.contains("aria-selected=\"true\" aria-disabled=\"true\"><span " +
			"class=\"antilia-dropdown-text\">C</span>"), body);
		assertTrue(body.contains("aria-disabled=\"true\"><span class=\"antilia-dropdown-text\">" +
			"D d</span>"), body);
	}

	@Test
	void escapesWhatItWrites()
	{
		TestPage page = new TestPage();
		page.single.setChoices(List.of("<b>\"x\"</b>", "Apple"));
		page.single.setModelObject("<b>\"x\"</b>");
		page.single.getDropdownBehavior().setPlaceholder(Model.of("<i>"));
		tester.startPage(page);

		String body = tester.getLastResponseAsString();
		assertFalse(body.contains("<b>"), body);
		assertFalse(body.contains("<i>"), body);
		assertTrue(body.contains("title=\"&lt;b&gt;&quot;x&quot;&lt;/b&gt;\""), body);
	}

	@Test
	void putsTheChoicesInTheirGroups()
	{
		TestPage page = new TestPage();
		page.single.setChoices(List.of("Apple", "Banana", "Cherry", "Date"));
		page.single.setGroup(fruit -> switch (fruit)
		{
			case "Apple", "Banana" -> "<Common>";
			case "Cherry" -> "Others";
			default -> null;
		});
		tester.startPage(page);

		String body = tester.getLastResponseAsString();
		String select = body.substring(body.indexOf("<select"), body.indexOf("</select>"));
		assertEquals(2, select.split("<optgroup", -1).length - 1, select);
		assertEquals(2, select.split("</optgroup>", -1).length - 1, select);
		String option = "\\s*<option[^>]*>";
		assertTrue(select.matches("(?s).*<optgroup label=\"&lt;Common&gt;\">" + option +
			"Apple</option>" + option + "Banana</option>\\s*</optgroup>\\s*" +
			"<optgroup label=\"Others\">" + option + "Cherry</option>\\s*</optgroup>" + option +
			"Date</option>.*"), select);

		FormTester form = tester.newFormTester("form");
		form.select("single", 2);
		form.submit();
		assertEquals("Cherry", page.single.getModelObject());
	}

	@Test
	void hasNoGroupsUnlessGiven()
	{
		tester.startPage(new TestPage());

		assertFalse(tester.getLastResponseAsString().contains("optgroup"));
	}

	@Test
	void writesTheTextsInTheLocaleOfTheSession()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		TestPage page = new TestPage();
		page.multiple.getDropdownBehavior().setFilterThreshold(0);
		tester.startPage(page);

		tester.assertContains("antilia-dropdown-placeholder\">Bitte wählen…</span>");
		tester.assertContains("placeholder=\"Filtern…\"");
		tester.assertContains("hidden=\"\">Keine Treffer</div>");
		tester.assertContains("data-remove=\"");
	}

	@Test
	void writesItsOwnPlaceholderAndFilterThreshold()
	{
		TestPage page = new TestPage();
		page.multiple.getDropdownBehavior()
			.setPlaceholder(Model.of("Pick a fruit"))
			.setFilterThreshold(0);
		tester.startPage(page);

		tester.assertContains("antilia-dropdown-placeholder\">Pick a fruit</span>");
		String body = tester.getLastResponseAsString();
		assertEquals(1, body.split("class=\"antilia-dropdown-filter\"", -1).length - 1, body);
	}

	@Test
	void showsTheTextOfTheOptionOfNoChoiceAsThePlaceholder()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		TestPage page = new TestPage();
		page.single.setModelObject(null);
		page.single.getDropdownBehavior().setPlaceholder(Model.of("Pick a fruit"));
		tester.startPage(page);

		String body = tester.getLastResponseAsString();
		assertTrue(body.contains("antilia-dropdown-placeholder\">Choose One</span><span " +
			"class=\"antilia-dropdown-arrow\">"), body);
		assertTrue(body.contains("antilia-dropdown-option antilia-dropdown-option-none\""), body);
		assertTrue(body.contains("<template><span class=\"antilia-dropdown-value\"></span><span " +
			"class=\"antilia-dropdown-value antilia-dropdown-placeholder\">Choose One</span>"), body);
	}

	@Test
	void keepsTheOptionsOfTheScriptThatDrewItBefore()
	{
		TestPage page = new TestPage();
		page.single.getDropdownBehavior().setPlaceholder(Model.of("Pick a fruit"))
			.setFilterThreshold(0);
		tester.startPage(page);

		@SuppressWarnings("deprecation")
		String options = page.single.getDropdownBehavior().newOptions(page.single).toString();
		assertTrue(options.contains("\"placeholder\":\"Pick a fruit\""), options);
		assertTrue(options.contains("\"filterThreshold\":0"), options);
	}

	@Test
	void postsTheChoiceLikeANativeSelect()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.select("single", 2);
		form.selectMultiple("multiple", new int[] { 0, 2 });
		form.submit();

		assertEquals("Cherry", page.single.getModelObject());
		assertEquals(List.of("Apple", "Cherry"), page.multiple.getModelObject());
	}

	@Test
	void notifiesAnAjaxBehaviorOfTheChange()
	{
		TestPage page = new TestPage();
		page.single.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				page.changes++;
			}
		});
		tester.startPage(page);

		tester.newFormTester("form", false).select("single", 1);
		tester.executeAjaxEvent(page.single, "change");

		assertEquals("Banana", page.single.getModelObject());
		assertEquals(1, page.changes);
	}

	@Test
	void refusesATagOtherThanASelect()
	{
		TestPage page = new TestPage();
		page.form.get("text").add(new DropdownBehavior());

		assertThrows(WicketRuntimeException.class, () -> tester.startPage(page));
	}

	@Test
	void defaultsToAFilterFromEightOptions()
	{
		assertEquals(8, new DropdownBehavior().getFilterThreshold());
		assertEquals(0, new DropdownBehavior().setFilterThreshold(-3).getFilterThreshold());
		assertTrue(new DropdownBehavior().getPlaceholder() == null);
	}

	private static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		private static final List<String> FRUITS = List.of("Apple", "Banana", "Cherry");

		final Form<Void> form = new Form<>("form");

		final Dropdown<String> single = new Dropdown<>("single", Model.of("Apple"), FRUITS);

		final MultiDropdown<String> multiple = new MultiDropdown<>("multiple",
			Model.ofList(new ArrayList<>()), FRUITS);

		int changes;

		TestPage()
		{
			add(form);
			form.add(single, multiple);
			form.add(new WebMarkupContainer("text"));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body><form wicket:id='form'>" +
				"<select wicket:id='single'></select><select wicket:id='multiple'></select>" +
				"<span wicket:id='text'></span></form></body></html>");
		}
	}
}
