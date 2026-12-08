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
package com.antiliacode.widgets.palette;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import java.util.function.Consumer;
import java.util.function.Function;
import java.util.function.Supplier;

import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.IChoiceRenderer;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

/**
 * The markup PaletteBehavior writes is that of the palette's contract in
 * frontend/rendered/contract.
 */
class PaletteContractTest extends WicketTestCase
{
	private static final List<String> COLORS = List.of("red", "green", "blue", "yellow", "black");

	private static final Map<String, String> LABELS = Map.of("red", "Red", "green", "Green", "blue",
		"Blue <&>", "yellow", "Yellow", "black", "Black");

	private static final Map<String, String> COUNTRIES = List.of("Panama", "Peru", "Paraguay",
		"Portugal", "Poland", "South Africa", "South Georgia", "Spain", "Sweden", "Switzerland").stream()
		.collect(Collectors.toMap(country -> country.toLowerCase(Locale.ROOT).replace(' ', '-'),
			Function.identity(), (one, other) -> one, LinkedHashMap::new));

	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"any-order.html", () -> colors(List.of("green"), palette -> {
		}),
		"no-script.html", () -> colors(List.of("green"), palette -> {
		}),
		"empty.html", () -> colors(List.of(), palette -> {
		}),
		"ordered.html", () -> colors(List.of("yellow", "red"), palette -> palette.setOrdered(true)
			.setNumbered(true)
			.setAvailableTitle(Model.of("Colours"))
			.setSelectedTitle(Model.of("Your order"))),
		"disabled.html", () -> colors(List.of("green"), palette -> palette.setEnabled(false)),
		"filtered.html", () -> countries(palette -> palette.setMatcher(PaletteMatcher.WORDS)),
		"paged.html", () -> countries(palette -> palette.setPageSize(4)));

	@BeforeEach
	void stripWicketTags()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
	}

	@Test
	void writesEachStateAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "palette", Set.of(), PAGES, Locale.ENGLISH,
			"data-antilia-palette");
	}

	private static TestPage colors(List<String> chosen, Consumer<Palette<String>> setUp)
	{
		Palette<String> palette = new Palette<>("colors", Model.ofList(new ArrayList<>(chosen)),
			COLORS, new Renderer(LABELS))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected boolean isDisabled(String object, int index, String selected)
			{
				return "black".equals(object);
			}
		};
		setUp.accept(palette);
		return new TestPage("colors", palette);
	}

	private static TestPage countries(Consumer<Palette<String>> setUp)
	{
		Palette<String> palette = new Palette<>("countries",
			Model.ofList(new ArrayList<>(List.of("spain"))),
			List.copyOf(COUNTRIES.keySet()), new Renderer(Map.copyOf(COUNTRIES)));
		setUp.accept(palette);
		return new TestPage("countries", palette);
	}

	private record Renderer(Map<String, String> labels) implements IChoiceRenderer<String>
	{
		@Override
		public Object getDisplayValue(String id)
		{
			return labels.get(id);
		}

		@Override
		public String getIdValue(String id, int index)
		{
			return id;
		}

		@Override
		public String getObject(String id, IModel<? extends List<? extends String>> choices)
		{
			return choices.getObject().contains(id) ? id : null;
		}
	}

	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String id, Palette<String> palette)
		{
			super("<select wicket:id=\"" + id + "\"></select>");
			add(palette);
		}
	}
}
