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
package com.antiliacode.widgets.progress;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

/** ProgressBar writes the markup of the progress bar's contract in @antilia/rendered. */
class ProgressBarContractTest extends WicketTestCase
{
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"known.html", () -> new TestPage(40, bar -> {
		}),
		"labelled.html", () -> new TestPage(75, bar -> bar.setLabel(Model.of("3 of 4 <&>"))
			.setAccessibleName(Model.of("Collected \"<&>'"))),
		"still.html", () -> new TestPage(60, bar -> bar.setStill(true)),
		"finished.html", () -> new TestPage(140, bar -> {
		}),
		"unknown.html", () -> new TestPage(null, bar -> {
		}),
		"no-script.html", () -> new TestPage(40, bar -> {
		}));

	@Test
	void writesEachStateAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "progress-bar", Set.of(), PAGES, Locale.ENGLISH);
	}

	@Test
	void writesTheContractsMarkupForTemplates()
	{
		assertEquals(List.of(), check("known.html", ProgressBar.markup("40")));
		assertEquals(List.of(), check("still.html", ProgressBar.markup("60", true)));
		assertEquals(List.of(), check("unknown.html", ProgressBar.indeterminateMarkup()));
	}

	private static List<String> check(String fixture, String written)
	{
		return ContractFixtures.check(ContractFixtures.contract("progress-bar"),
			ContractFixtures.fixture("progress-bar", fixture), written, fixture);
	}

	/** A page of one bar. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(Integer value, Consumer<ProgressBar> setUp)
		{
			super("<div wicket:id=\"bar\"></div>");
			ProgressBar bar = new ProgressBar("bar", Model.of(value));
			setUp.accept(bar);
			add(bar);
		}
	}
}
