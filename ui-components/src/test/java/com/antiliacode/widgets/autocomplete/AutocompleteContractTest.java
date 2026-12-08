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

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.util.ListModel;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

/** The autocompletes' markup against the contract's fixtures. */
class AutocompleteContractTest extends WicketTestCase
{
	/** The browser's states, and Bails' written chips. */
	private static final Set<String> NOT_WRITTEN = Set.of("searching", "open", "no-match",
		"written", "written-open", "templated-open", "tooltip", "search-open");

	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"empty.html", () -> new TestPage("customer", required(single("customer", null))),
		"one-chosen.html", () -> new TestPage("chosen", single("chosen", "7")),
		"several.html", () -> new TestPage("copies", several()),
		"no-script.html", () -> new TestPage("copies", several()),
		"disabled.html", () -> new TestPage("locked", disabled()),
		"templated.html", () -> new TestPage("contact", templated()),
		"pick.html", () -> new TestPage("find", pick()),
		"search.html", () -> new TestPage("query", search()));

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "autocomplete", NOT_WRITTEN, PAGES, Locale.ENGLISH);
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(PAGES.get("one-chosen.html").get());
		String written = ContractFixtures.rendered(tester.getLastResponseAsString());
		String fixture = ContractFixtures.fixture("autocomplete", "one-chosen.html");

		assertEquals(List.of(), ContractFixtures.check(ContractFixtures.contract("autocomplete"),
			fixture, written, "one-chosen"));
		assertEquals(List.of(
			"one-chosen: span says \"Tom\", not \"Tom & <Jerry> \"T\"\"",
			"div has data-antilia-options, which the contract does not name"),
			ContractFixtures.check(ContractFixtures.contract("autocomplete"), fixture,
				written.replace("data-antilia-autocomplete=\"\"",
					"data-antilia-autocomplete=\"\" data-antilia-options=\"{}\"")
					.replace(">Tom &amp; &lt;Jerry&gt; &quot;T&quot;</span>", ">Tom</span>"),
				"one-chosen").stream().filter(problem -> !problem.contains("has the attributes"))
				.toList());
	}

	private static Autocomplete<Person> single(String id, String chosen)
	{
		Autocomplete<Person> autocomplete = new Autocomplete<>(id,
			Model.of(chosen != null ? People.PROVIDER.fromId(chosen) : null), People.PROVIDER);
		return common(autocomplete);
	}

	private static MultiAutocomplete<Person> several()
	{
		return common(new MultiAutocomplete<>("copies", new ListModel<>(new ArrayList<>(List.of(
			People.PROVIDER.fromId("1"), People.PROVIDER.fromId("4")))), People.PROVIDER)
				.setMaxValues(5));
	}

	private static Autocomplete<Person> disabled()
	{
		Autocomplete<Person> locked = single("locked", "2");
		locked.setEnabled(false);
		return locked;
	}

	private static Autocomplete<Person> templated()
	{
		Autocomplete<Person> contact = single("contact", null);
		contact.setTemplate("{{@labelMatch}} <small>{{city}}</small>");
		contact.addAction(new AutocompleteAction("info", "ⓘ")
			.setTooltip("<strong>{{@label}}</strong> {{email}}").setLabel(Model.of("About {0}")));
		contact.addAction(new AutocompleteAction("mail", "✉").setLabel(Model.of("Write to {0}")));
		return contact;
	}

	private static FindAutocomplete<Person> pick()
	{
		return common(new FindAutocomplete<>("find", People.PROVIDER)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onPick(AjaxRequestTarget target, Person value)
			{
			}
		});
	}

	private static SearchAutocomplete<Person> search()
	{
		return common(new SearchAutocomplete<>("query", Model.of("ana"), People.PROVIDER));
	}

	private static <A extends AbstractAutocomplete<?, ?>> A common(A autocomplete)
	{
		autocomplete.setMaxSuggestions(20);
		autocomplete.setHighlightMatch(true);
		return autocomplete;
	}

	private static <T extends FormComponent<?>> T required(T component)
	{
		component.setRequired(true);
		return component;
	}

	public record Person(String id, String name, String city, String email) implements Serializable
	{
	}

	private static final class People implements IAutocompleteProvider<Person>
	{
		private static final long serialVersionUID = 1L;

		static final People PROVIDER = new People();

		private static final List<Person> ALL = List.of(
			new Person("1", "Ana Pérez", "Panamá", "ana@example.com"),
			new Person("2", "Andrés Gil", "David", "andres@example.com"),
			new Person("4", "Luis Mora", "Colón", "luis@example.com"),
			new Person("7", "Tom & <Jerry> \"T\"", "Chitré", "tom@example.com"));

		@Override
		public List<Person> search(String term, int max)
		{
			return ALL.stream().filter(person -> person.name().contains(term)).limit(max).toList();
		}

		@Override
		public String getId(Person value)
		{
			return value.id();
		}

		@Override
		public Person fromId(String id)
		{
			return ALL.stream().filter(person -> person.id().equals(id)).findFirst().orElse(null);
		}

		@Override
		public String getLabel(Person value)
		{
			return value.name();
		}
	}

	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String id, FormComponent<?> autocomplete)
		{
			super("<input wicket:id=\"" + id + "\">");
			add(autocomplete);
		}
	}
}
