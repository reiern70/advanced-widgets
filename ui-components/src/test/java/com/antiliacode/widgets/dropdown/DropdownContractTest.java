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

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.markup.html.form.IChoiceRenderer;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

/**
 * The markup DropdownBehavior writes is that of the drop-down's contract in
 * {@code @antilia/rendered}: each state the server writes is rendered and compared with the
 * contract's fixtures.
 */
class DropdownContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("open", "filtered", "no-match");

	private static final List<String> SAUCES = List.of("Tomato & <basil>", "Pesto",
		"Cream \"fresca\"");

	private static final List<String> SIZES = List.of("XS", "S", "M", "L", "XL", "XXL", "XXXL");

	private static final List<String> TOPPINGS = List.of("Ham", "Olives", "Pineapple", "Onion",
		"Basil", "Chili \"hot\"");

	/** The page of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"closed.html", () -> sauce(),
		"no-script.html", () -> sauce(),
		"closed-groups.html", () -> new TestPage("drink",
			new Dropdown<>("drink", Model.of("Cola"),
				List.of("Water", "Lemonade", "Cola", "Red wine", "White wine"), Same.TEXT)
					.setGroup(drink -> switch (drink)
					{
						case "Lemonade", "Cola" -> "Soft";
						case "Water" -> null;
						default -> "Wine";
					})),
		"placeholder.html", () -> new TestPage("size",
			required(new Dropdown<>("size", Model.of((String)null), SIZES, Same.TEXT)
				.setNullValid(true))),
		"placeholder-none-text.html", () -> new TestPage("size",
			required(new Dropdown<>("size", Model.of((String)null), SIZES, Same.TEXT))),
		"several.html", () -> new TestPage("toppings",
			new MultiDropdown<>("toppings", Model.ofList(new ArrayList<>(List.of("Ham", "Olives",
				"Pineapple", "Onion", "Chili \"hot\""))), TOPPINGS, Same.TEXT)),
		"several-disabled-option.html", () -> new TestPage("toppings", someLocked()),
		"disabled.html", () -> new TestPage("locked", locked()));

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "dropdown", BROWSER, PAGES, Locale.ENGLISH);
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(sauce());
		String written = ContractFixtures.rendered(tester.getLastResponseAsString());
		String fixture = ContractFixtures.fixture("dropdown", "closed.html");

		assertEquals(List.of(), ContractFixtures.check(ContractFixtures.contract("dropdown"),
			fixture, written, "closed"));
		assertEquals(List.of(
			"closed: button has the attributes [aria-controls, aria-expanded, aria-haspopup, " +
				"class, data-antilia-options, title, type], not [aria-controls, aria-expanded, " +
				"aria-haspopup, class, title, type]",
			"closed: span says \"Basil\", not \"Pesto\"",
			"button has data-antilia-options, which the contract does not name"),
			ContractFixtures.check(ContractFixtures.contract("dropdown"), fixture,
				written.replace("<button ", "<button data-antilia-options=\"{}\" ")
					.replace(">Pesto</span><span class=\"antilia-dropdown-arrow\"",
						">Basil</span><span class=\"antilia-dropdown-arrow\""),
				"closed"));
	}

	private static TestPage sauce()
	{
		return new TestPage("sauce", new Dropdown<>("sauce", Model.of("Pesto"), SAUCES, Same.TEXT));
	}

	private static Dropdown<String> locked()
	{
		Dropdown<String> locked = new Dropdown<>("locked", Model.of("Pesto"), SAUCES, Same.TEXT);
		locked.setEnabled(false);
		return locked;
	}

	private static MultiDropdown<String> someLocked()
	{
		return new MultiDropdown<>("toppings", Model.ofList(new ArrayList<>(List.of("Ham",
			"Olives", "Pineapple", "Onion", "Chili \"hot\""))), TOPPINGS, Same.TEXT)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected boolean isDisabled(String topping, int index, String selected)
			{
				return "Olives".equals(topping) || "Chili \"hot\"".equals(topping);
			}
		};
	}

	private static <T extends FormComponent<?>> T required(T component)
	{
		component.setRequired(true);
		component.add(AttributeModifier.replace("aria-required", "true"));
		return component;
	}

	/** Renders a text as both its value and its label. */
	private enum Same implements IChoiceRenderer<String>
	{
		TEXT;

		@Override
		public Object getDisplayValue(String text)
		{
			return text;
		}

		@Override
		public String getIdValue(String text, int index)
		{
			return text;
		}

		@Override
		public String getObject(String id, IModel<? extends List<? extends String>> choices)
		{
			return choices.getObject().contains(id) ? id : null;
		}
	}

	/** A page of one drop-down. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String id, FormComponent<?> select)
		{
			super("<select wicket:id=\"" + id + "\"></select>");
			add(select);
		}
	}
}
