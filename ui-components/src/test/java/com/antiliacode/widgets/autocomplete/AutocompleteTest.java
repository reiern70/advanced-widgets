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
package com.antiliacode.widgets.autocomplete;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.Set;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.form.AjaxFormComponentUpdatingBehavior;
import org.apache.wicket.behavior.AbstractAjaxBehavior;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.util.ListModel;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.dynamicdatatable.BuiltInTemplateEngine;
import com.antiliacode.widgets.dynamicdatatable.Jackson2JsonSerializer;
import com.antiliacode.widgets.dynamicdatatable.JsonSerializers;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

class AutocompleteTest extends WicketTestCase
{
	@Test
	void writesTheAutocompleteAroundTheInputWithoutInlineScript()
	{
		TestPage page = new TestPage();
		page.single.setModelObject(Fruit.of("cherry"));
		page.multiple.setModelObject(new ArrayList<>(List.of(Fruit.of("apple"), Fruit.of("kiwi"))));
		tester.startPage(page);

		TagTester single = tester.getTagByWicketId("single");
		assertEquals("text", single.getAttribute("type"));
		assertEquals("[\"cherry\"]", single.getAttribute("value"));
		assertTrue(single.getAttribute("class").contains("antilia-autocomplete-native"));
		assertEquals("[\"apple\",\"kiwi\"]",
			tester.getTagByWicketId("multiple").getAttribute("value"));
		tester.assertContains("antilia-autocomplete.*\\.js");
		tester.assertContains("antilia-autocomplete.*\\.css");
		tester.assertContains("antilia-autocomplete-server.*\\.css");
		tester.assertContains("antilia-chips.*\\.css");
		String body = tester.getLastResponseAsString();
		assertFalse(body.contains("Wicket.Autocomplete"), "no inline script");
		assertFalse(body.contains("antilia-templates"), "no template engine");
		assertFalse(body.contains("style="), "no inline style");

		String id = page.single.getMarkupId();
		assertEquals(id + "-autocomplete", page.single.getAjaxRegionMarkupId());
		TagTester root = byId(id + "-autocomplete");
		assertEquals("antilia-autocomplete", root.getAttribute("class"));
		assertEquals("", root.getAttribute("data-antilia-autocomplete"));
		assertTrue(root.getAttribute("data-url").contains("single"), root.getAttribute("data-url"));
		assertEquals("1", root.getAttribute("data-min-length"));
		assertEquals("10", root.getAttribute("data-max"));
		assertEquals("Remove {0}", root.getAttribute("data-remove"));
		assertNull(root.getAttribute("data-multiple"));
		assertNull(root.getAttribute("data-antilia-on-action"));
		TagTester chip = TagTester.createTagByAttribute(body, "data-id", "cherry");
		assertEquals("antilia-chip", chip.getAttribute("class"));
		assertEquals("Cherry", chip.getChild("class", "antilia-chip-text").getValue());
		assertEquals("Remove Cherry",
			chip.getChild("class", "antilia-chip-remove").getAttribute("aria-label"));
		TagTester text = byId(id + "-text");
		assertEquals("combobox", text.getAttribute("role"));
		assertEquals(id + "-list", text.getAttribute("aria-controls"));
		assertEquals("200", text.getAttribute("maxlength"));
		assertEquals("", text.getAttribute("placeholder"));
		assertEquals("", text.getAttribute("hidden"));
		assertEquals("listbox", byId(id + "-list").getAttribute("role"));

		String multiple = page.multiple.getMarkupId();
		TagTester several = byId(multiple + "-autocomplete");
		assertEquals("antilia-autocomplete antilia-autocomplete-multiple",
			several.getAttribute("class"));
		assertEquals("", several.getAttribute("data-multiple"));
		assertNull(byId(multiple + "-text").getAttribute("hidden"));
		assertEquals("-1", TagTester.createTagByAttribute(body, "data-id", "kiwi")
			.getChild("class", "antilia-chip-remove").getAttribute("tabindex"));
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

		tester.newFormTester("form", false).setValue("single", "[\"kiwi\"]");
		tester.executeAjaxEvent(page.single, "change");

		String answer = tester.getLastResponseAsString();
		String id = page.single.getMarkupId();
		assertTrue(answer.contains("<component id=\"" + id + "-autocomplete\""), answer);
		assertTrue(answer.contains("data-id=\"kiwi\""), answer);
		assertFalse(answer.contains("Wicket.Autocomplete"), answer);
	}

	@Test
	void highlightingTheMatchTakesTheTemplateOfTheMarkedLabel()
	{
		TestPage page = new TestPage();
		assertFalse(page.single.isHighlightMatch());
		assertEquals(Autocomplete.DEFAULT_TEMPLATE, page.single.getTemplate());

		page.single.setHighlightMatch(true);
		tester.startPage(page);

		assertTrue(page.single.isHighlightMatch());
		assertEquals("{{@labelMatch}}", page.single.getTemplate());
		assertEquals("", root(page.single).getAttribute("data-highlight"));
		assertNull(root(page.multiple).getAttribute("data-highlight"));
		assertEquals("", templateOf(page.single).getChild("role", "option").getValue());

		// a template of the developer's stays
		page.single.setTemplate("<i>{{@labelMatch}}</i> {{name}}");
		assertEquals("<i>{{@labelMatch}}</i> {{name}}", page.single.getTemplate());
		page.single.setHighlightMatch(false);
		assertEquals("<i>{{@labelMatch}}</i> {{name}}", page.single.getTemplate());
	}

	@Test
	void writesTheTemplateOfTheRowsWithItsValuesAsTextFields()
	{
		TestPage page = new TestPage();
		page.single.setTemplate("<b class=\"name\">{{name}}</b> {{ @label }} {{{name}}}");
		tester.startPage(page);

		assertEquals("<b class=\"name\"><span data-antilia-field=\"name\"></span></b> " +
			"<span data-antilia-field=\"@label\"></span> <span data-antilia-field=\"name\"></span>",
			templateOf(page.single).getChild("role", "option").getValue());
		assertThrows(IllegalArgumentException.class,
			() -> page.single.setTemplate("<b title=\"{{name}}\">x</b>"));
		assertThrows(IllegalArgumentException.class,
			() -> page.single.addAction(new AutocompleteAction("info", "<i data-x='{{name}}'></i>")));
		assertThrows(IllegalArgumentException.class,
			() -> page.single.setTemplate("{{#if name}}<b>{{name}}</b>{{/if}}"));
		assertThrows(IllegalArgumentException.class, () -> page.single.setTemplate("{{> row}}"));
	}

	@Test
	void suggestsTheMatchingValuesAsJson()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		suggest(page.single, "an");

		JSONArray suggestions = new JSONArray(tester.getLastResponseAsString());
		assertEquals(2, suggestions.length(), tester.getLastResponseAsString());
		assertEquals("banana", suggestions.getJSONObject(0).getString("id"));
		assertEquals("Banana", suggestions.getJSONObject(0).getString("label"));
		assertEquals(Set.of("id", "label"), suggestions.getJSONObject(0).keySet());
		assertEquals("mango", suggestions.getJSONObject(1).getString("id"));
	}

	@Test
	void sendsTheTextsOfTheValuesTheTemplatesShow()
	{
		TestPage page = new TestPage();
		page.single.setTemplate("<b>{{name}}</b> {{@labelMatch}} {{@index}}");
		page.single.addAction(new AutocompleteAction("info", "(i)").setTooltip("{{@id}} {{size}}"));
		tester.startPage(page);

		suggest(page.single, "an");

		JSONArray suggestions = new JSONArray(tester.getLastResponseAsString());
		JSONObject fields = suggestions.getJSONObject(1).getJSONObject("fields");
		assertEquals("mango", fields.getString("name"));
		assertEquals("1", fields.getString("@index"));
		assertEquals("mango", fields.getString("@id"));
		assertEquals(Set.of("name", "@index", "@id"), fields.keySet());
	}

	@Test
	void suggestsAsTheApplicationsDefaultSerializerWrites()
	{
		JsonSerializers.setDefault(tester.getApplication(), Jackson2JsonSerializer.INSTANCE);
		TestPage page = new TestPage();
		page.single.setTemplate("{{name}}");
		tester.startPage(page);

		suggest(page.single, "an");

		assertSame(Jackson2JsonSerializer.INSTANCE, page.single.getJsonSerializer());
		JSONArray suggestions = new JSONArray(tester.getLastResponseAsString());
		assertEquals(2, suggestions.length(), tester.getLastResponseAsString());
		assertEquals("Banana", suggestions.getJSONObject(0).getString("label"));
		assertEquals("banana",
			suggestions.getJSONObject(0).getJSONObject("fields").getString("name"));

		page.single.setJsonSerializer(value -> "[]");
		suggest(page.single, "an");
		suggestions = new JSONArray(tester.getLastResponseAsString());
		assertTrue(suggestions.getJSONObject(0).getJSONObject("fields").length() == 0);
	}

	@Test
	void cutsTheTextsItSends()
	{
		TestPage page = new TestPage();
		page.single.setTemplate("{{name}}");
		page.single.setJsonSerializer(value -> new JSONObject().put("name", "x".repeat(5000))
			.toString());
		tester.startPage(page);

		suggest(page.single, "kiwi");

		assertEquals(1000, new JSONArray(tester.getLastResponseAsString()).getJSONObject(0)
			.getJSONObject("fields").getString("name").length());
	}

	@Test
	void writesTheMostCharactersIntoTheTextFieldAndSuggestsNothingForALongerTerm()
	{
		TestPage page = new TestPage();
		assertEquals(0, page.single.getMaxLength());
		page.single.setMaxLength(4);
		tester.startPage(page);

		assertEquals("4", byId(page.single.getMarkupId() + "-text").getAttribute("maxlength"));
		assertEquals("200", byId(page.multiple.getMarkupId() + "-text").getAttribute("maxlength"));

		suggest(page.single, " mang ");
		assertEquals(1, new JSONArray(tester.getLastResponseAsString()).length());
		suggest(page.single, "mango");
		assertEquals("[]", tester.getLastResponseAsString());

		assertThrows(IllegalArgumentException.class, () -> page.single.setMaxLength(-1));
	}

	@Test
	void givesTheTextFieldTheAttributesOfATextFieldOfTheInput()
	{
		TestPage page = new TestPage();
		page.single.add(AttributeModifier.replace("inputmode", "search"));
		page.single.add(AttributeModifier.replace("aria-describedby", "hint"));
		page.single.add(AttributeModifier.replace("spellcheck", "true"));
		page.single.setRequired(true);
		tester.startPage(page);

		TagTester text = byId(page.single.getMarkupId() + "-text");
		assertEquals("search", text.getAttribute("inputmode"));
		assertEquals("hint", text.getAttribute("aria-describedby"));
		assertEquals("true", text.getAttribute("spellcheck"));
		assertEquals("true", text.getAttribute("aria-required"));
		TagTester input = tester.getTagByWicketId("single");
		assertNull(input.getAttribute("required"));
		assertEquals("true", input.getAttribute("aria-required"));
	}

	@Test
	void suggestsNothingForATermTooShort()
	{
		TestPage page = new TestPage();
		page.single.setMinLength(3);
		tester.startPage(page);

		assertEquals("3", root(page.single).getAttribute("data-min-length"));
		suggest(page.single, "an");

		assertEquals("[]", tester.getLastResponseAsString());
	}

	@Test
	void suggestsForAnEmptyTermFromNoCharacters()
	{
		TestPage page = new TestPage();
		page.single.setMinLength(0);
		tester.startPage(page);

		assertEquals("0", root(page.single).getAttribute("data-min-length"));
		suggest(page.single, "");

		assertEquals(6, new JSONArray(tester.getLastResponseAsString()).length());
	}

	@Test
	void postsTheChosenValues()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("single", "[\"kiwi\"]");
		form.setValue("multiple", "[\"apple\",\"gone\",\"mango\",\"apple\"]");
		form.submit();

		assertEquals(Fruit.of("kiwi"), page.single.getModelObject());
		assertEquals(List.of(Fruit.of("apple"), Fruit.of("mango")),
			new ArrayList<>(page.multiple.getModelObject()));
	}

	@Test
	void postsTheChosenValuesAsTheScriptAndAUserWithoutScriptWriteThem()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("single", "[{\"id\":\"kiwi\",\"label\":\"Kiwi\"}]");
		form.setValue("multiple", "[[\"pear\",\"Pear\"],{\"id\":\"apple\",\"label\":\"Apple\"}]");
		form.submit();
		assertEquals(Fruit.of("kiwi"), page.single.getModelObject());
		assertEquals(List.of(Fruit.of("pear"), Fruit.of("apple")),
			new ArrayList<>(page.multiple.getModelObject()));

		form = tester.newFormTester("form");
		form.setValue("single", " mango ");
		form.setValue("multiple", "kiwi, cherry,,");
		form.submit();
		assertEquals(Fruit.of("mango"), page.single.getModelObject());
		assertEquals(List.of(Fruit.of("kiwi"), Fruit.of("cherry")),
			new ArrayList<>(page.multiple.getModelObject()));
	}

	@Test
	void takesNoMoreValuesThanTheMost()
	{
		TestPage page = new TestPage();
		assertEquals(0, page.multiple.getMaxValues());
		page.multiple.setMaxValues(2);
		tester.startPage(page);

		assertEquals("2", root(page.multiple).getAttribute("data-max-values"));
		assertNull(root(page.single).getAttribute("data-max-values"));
		FormTester form = tester.newFormTester("form");
		form.setValue("multiple", "[\"apple\",\"gone\",\"apple\",\"mango\",\"pear\"]");
		form.submit();

		assertEquals(List.of(Fruit.of("apple"), Fruit.of("mango")),
			new ArrayList<>(page.multiple.getModelObject()));
		assertThrows(IllegalArgumentException.class, () -> page.multiple.setMaxValues(-1));
	}

	@Test
	void readsNoMoreIdsThanTheMost()
	{
		NumbersProvider provider = new NumbersProvider();
		List<String> many = new ArrayList<>();
		for (int i = 0; i < 3 * AbstractAutocomplete.MAX_IDS; i++)
		{
			many.add(String.valueOf(i % (2 * AbstractAutocomplete.MAX_IDS)));
		}

		for (String posted : List.of(new JSONArray(many).toString(), String.join(",", many)))
		{
			provider.looked.clear();
			assertEquals(AbstractAutocomplete.MAX_IDS, AbstractAutocomplete.parseIds(posted).size());
			MultiAutocomplete<String> numbers = new MultiAutocomplete<>("multiple",
				new ListModel<>(new ArrayList<>()), provider);
			TestPage page = new TestPage();
			((MarkupContainer) page.get("form")).replace(numbers);
			tester.startPage(page);
			FormTester form = tester.newFormTester("form");
			form.setValue("multiple", posted);
			form.submit();

			assertEquals(AbstractAutocomplete.MAX_IDS, numbers.getModelObject().size());
			assertEquals(AbstractAutocomplete.MAX_IDS, provider.looked.size());
			assertEquals(AbstractAutocomplete.MAX_IDS, Set.copyOf(provider.looked).size());
		}
	}

	@Test
	void clearsTheValueWhenNothingIsChosen()
	{
		TestPage page = new TestPage();
		page.single.setModelObject(Fruit.of("kiwi"));
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("single", "");
		form.setValue("multiple", "not a fruit");
		form.submit();

		assertNull(page.single.getModelObject());
		assertTrue(page.multiple.getModelObject().isEmpty());
	}

	@Test
	void aRequiredAutocompleteNeedsAValue()
	{
		TestPage page = new TestPage();
		page.single.setRequired(true);
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("single", "");
		form.submit();

		assertTrue(page.single.hasErrorMessage());
		assertEquals("true", tester.getTagByWicketId("single").getAttribute("aria-invalid"));
	}

	@Test
	void showsTheValuesSentWhenTheFormIsRefused()
	{
		TestPage page = new TestPage();
		page.single.setRequired(true);
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("single", "");
		form.setValue("multiple", "[\"pear\",\"gone\"]");
		form.submit();

		assertTrue(page.multiple.getModelObject().isEmpty());
		String body = tester.getLastResponseAsString();
		assertEquals("Pear", TagTester.createTagByAttribute(body, "data-id", "pear")
			.getChild("class", "antilia-chip-text").getValue());
		assertNull(TagTester.createTagByAttribute(body, "data-id", "gone"));
	}

	@Test
	void writesADisabledAutocompleteWithoutTheXOfItsChips()
	{
		TestPage page = new TestPage();
		page.multiple.setModelObject(new ArrayList<>(List.of(Fruit.of("apple"))));
		page.multiple.setEnabled(false);
		tester.startPage(page);

		String id = page.multiple.getMarkupId();
		assertEquals("antilia-autocomplete antilia-autocomplete-multiple " +
			"antilia-autocomplete-disabled", byId(id + "-autocomplete").getAttribute("class"));
		assertEquals("", byId(id + "-text").getAttribute("disabled"));
		assertNull(TagTester.createTagByAttribute(tester.getLastResponseAsString(), "data-id",
			"apple").getChild("class", "antilia-chip-remove"));
	}

	@Test
	void notifiesAnAjaxBehaviorOfTheChange()
	{
		TestPage page = new TestPage();
		page.multiple.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				page.changes++;
			}
		});
		tester.startPage(page);

		tester.newFormTester("form", false).setValue("multiple", "[\"pear\"]");
		tester.executeAjaxEvent(page.multiple, "change");

		assertEquals(List.of(Fruit.of("pear")), new ArrayList<>(page.multiple.getModelObject()));
		assertEquals(1, page.changes);
	}

	@Test
	void escapesTheTextsItWrites()
	{
		TestPage page = new TestPage();
		page.single.setModelObject(Fruit.of("cherry"));
		page.single.setPlaceholder(Model.of("\"><script>alert(1)</script>"));
		page.multiple.setPlaceholder(Model.of("\"><script>alert(1)</script>"));
		tester.startPage(page);

		String html = tester.getLastResponseAsString();
		assertFalse(html.contains("<script>alert"), html);
		assertEquals("\"><script>alert(1)</script>",
			root(page.single).getAttribute("data-placeholder"));
		assertEquals("\"><script>alert(1)</script>",
			byId(page.multiple.getMarkupId() + "-text").getAttribute("placeholder"));
	}

	@Test
	void writesTheActionsIntoTheTemplateOfTheRows()
	{
		TestPage page = new TestPage();
		page.single.addAction(new AutocompleteAction("info", "(i)").setTooltip("About {{name}}")
			.setLabel(Model.of("About {0}")));
		page.single.addAction(new AutocompleteAction("eat", "<b>Eat</b>"));
		tester.startPage(page);

		String id = page.single.getMarkupId();
		TagTester option = templateOf(page.single).getChild("role", "option");
		assertEquals("antilia-autocomplete-option antilia-autocomplete-has-actions",
			option.getAttribute("class"));
		assertEquals("<span data-antilia-field=\"@label\"></span>",
			option.getChild("class", "antilia-autocomplete-content").getValue());
		TagTester info = option.getChild("data-action", "info");
		assertEquals("antilia-autocomplete-action antilia-autocomplete-info",
			info.getAttribute("class"));
		assertEquals("button", info.getAttribute("type"));
		assertEquals("-1", info.getAttribute("tabindex"));
		assertEquals("About {0}", info.getAttribute("data-label"));
		assertEquals("(i)", info.getValue());
		assertEquals("<b>Eat</b>", option.getChild("data-action", "eat").getValue());
		assertEquals("About <span data-antilia-field=\"name\"></span>",
			TagTester.createTagByAttribute(templateOf(page.single).getValue(), "class",
				"antilia-autocomplete-tooltip").getValue());
		assertEquals("tooltip", byId(id + "-tooltip").getAttribute("role"));
		assertNull(byId(page.multiple.getMarkupId() + "-tooltip"));
	}

	@Test
	void handsAReportedActionToOnAction()
	{
		TestPage page = new TestPage();
		page.single.addAction(new AutocompleteAction("info", "(i)").setTooltip("About"));
		page.single.addAction(new AutocompleteAction("eat", "Eat"));
		tester.startPage(page);
		assertNotNull(root(page.single).getAttribute("data-antilia-on-action"));

		act(page, "eat", "kiwi");
		// an action shown as a tooltip, one there is not and a value the provider does not know
		act(page, "info", "kiwi");
		act(page, "drop", "kiwi");
		act(page, "eat", "gone");

		assertEquals(List.of("eat kiwi"), page.actions);
	}

	@Test
	void listensForNoActionWhenEveryActionHasATooltip()
	{
		TestPage page = new TestPage();
		page.single.addAction(new AutocompleteAction("info", "(i)").setTooltip("About"));
		tester.startPage(page);

		assertNull(root(page.single).getAttribute("data-antilia-on-action"));
	}

	private void act(TestPage page, String action, String id)
	{
		tester.getRequest().setParameter("action", action);
		tester.getRequest().setParameter("id", id);
		tester.executeBehavior(page.single.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
	}

	@Test
	void refusesATagOtherThanAnInput()
	{
		assertThrows(WicketRuntimeException.class,
			() -> tester.startPage(new TestPage("<span wicket:id='single'></span>")));
	}

	@SuppressWarnings("deprecation")
	@Test
	void keepsTheOptionsOfTheScriptThatDrewItBefore()
	{
		TestPage page = new TestPage();
		page.single.setModelObject(Fruit.of("cherry"));
		page.single.setTemplateEngine(BuiltInTemplateEngine.INSTANCE);
		tester.startPage(page);

		JSONObject options = page.single.newOptions();
		assertEquals("{{@label}}", options.getString("template"));
		assertEquals("cherry", options.getJSONArray("chosen").getJSONObject(0).getString("id"));
	}

	private TagTester byId(String id)
	{
		return TagTester.createTagByAttribute(tester.getLastResponseAsString(), "id", id);
	}

	private TagTester root(AbstractAutocomplete<?, ?> autocomplete)
	{
		return byId(autocomplete.getMarkupId() + "-autocomplete");
	}

	private TagTester templateOf(AbstractAutocomplete<?, ?> autocomplete)
	{
		return root(autocomplete).getChild("template");
	}

	private void suggest(AbstractAutocomplete<?, ?> autocomplete, String term)
	{
		AbstractAjaxBehavior behavior = autocomplete.getBehaviors(AbstractAjaxBehavior.class)
			.stream().filter(each -> !(each instanceof AbstractDefaultAjaxBehavior)).findFirst()
			.orElseThrow();
		tester.getRequest().setParameter("term", term);
		tester.executeBehavior(behavior);
	}

	/** A fruit, whose JSON has its name. */
	public static class Fruit implements Serializable
	{
		private static final long serialVersionUID = 1L;

		private final String name;

		private Fruit(String name)
		{
			this.name = name;
		}

		static Fruit of(String name)
		{
			return new Fruit(name);
		}

		public String getName()
		{
			return name;
		}

		@Override
		public boolean equals(Object other)
		{
			return other instanceof Fruit fruit && fruit.name.equals(name);
		}

		@Override
		public int hashCode()
		{
			return Objects.hash(name);
		}
	}

	/**
	 * Fruits by their names.
	 */
	static class FruitsProvider implements IAutocompleteProvider<Fruit>
	{
		private static final long serialVersionUID = 1L;

		private static final List<String> FRUITS = List.of("apple", "banana", "cherry", "kiwi",
			"mango", "pear");

		@Override
		public List<Fruit> search(String term, int max)
		{
			return FRUITS.stream().filter(fruit -> fruit.contains(term.toLowerCase())).limit(max)
				.map(Fruit::of).toList();
		}

		@Override
		public String getId(Fruit value)
		{
			return value.getName();
		}

		@Override
		public Fruit fromId(String id)
		{
			return FRUITS.contains(id) ? Fruit.of(id) : null;
		}

		@Override
		public String getLabel(Fruit value)
		{
			return Character.toUpperCase(value.getName().charAt(0)) + value.getName().substring(1);
		}
	}

	static class NumbersProvider implements IAutocompleteProvider<String>
	{
		private static final long serialVersionUID = 1L;

		final List<String> looked = new ArrayList<>();

		@Override
		public List<String> search(String term, int max)
		{
			return List.of();
		}

		@Override
		public String getId(String value)
		{
			return value;
		}

		@Override
		public String fromId(String id)
		{
			looked.add(id);
			return id;
		}

		@Override
		public String getLabel(String value)
		{
			return value;
		}
	}

	private static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		private final String singleMarkup;

		final List<String> actions = new ArrayList<>();

		final Autocomplete<Fruit> single = new Autocomplete<>("single", Model.of(),
			new FruitsProvider())
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onAction(AjaxRequestTarget target, String action, Fruit value)
			{
				actions.add(action + " " + value.getName());
			}
		};

		final MultiAutocomplete<Fruit> multiple = new MultiAutocomplete<Fruit>("multiple",
			new ListModel<>(new ArrayList<>()), new FruitsProvider());

		int changes;

		TestPage()
		{
			this("<input wicket:id='single'/>");
		}

		TestPage(String singleMarkup)
		{
			this.singleMarkup = singleMarkup;
			Form<Void> form = new Form<>("form");
			add(form);
			form.add(single, multiple);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body><form wicket:id='form'>" +
				singleMarkup + "<input wicket:id='multiple'/></form></body></html>");
		}
	}
}
