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
package com.antiliacode.widgets.datepicker;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

/**
 * The date picker {@link DatePickerBehavior} writes is the one of {@code @antilia/rendered}'s
 * contract, in each state a server writes.
 */
class DatePickerContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("open", "open-up", "months", "years",
		"time-open", "outside", "unreadable");

	/** The page of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"empty.html", () -> new TestPage("birthday",
			new DatePicker("birthday", Model.of((LocalDate)null))),
		"chosen.html", () -> new TestPage("arrival", arrival(LocalDate.of(2027, 1, 5))),
		"no-script.html", () -> new TestPage("arrival", arrival(LocalDate.of(2027, 1, 5))),
		"time.html", () -> new TestPage("departure", departure()),
		"time-24.html", () -> new TestPage("meeting", meeting()),
		"disabled.html", () -> new TestPage("locked", locked()),
		"refused.html", () -> new TestPage("arrival", refused(arrival(LocalDate.of(2026, 12, 31)))));

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "date-picker", BROWSER, PAGES, Locale.ENGLISH);
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(PAGES.get("chosen.html").get());
		String written = ContractFixtures.rendered(tester.getLastResponseAsString());
		String fixture = ContractFixtures.fixture("date-picker", "chosen.html");

		assertEquals(List.of(), ContractFixtures.check(ContractFixtures.contract("date-picker"),
			fixture, written, "chosen"));
		assertEquals(List.of(
			"chosen: div has the attributes [class, data-antilia-datepicker, data-antilia-options, " +
				"data-choose-month, data-choose-year, data-day-label, data-first-day, data-max, " +
				"data-min, data-month-title, data-next-month, data-next-year, data-next-years, " +
				"data-outside-class, data-pattern, data-previous-month, data-previous-year, " +
				"data-previous-years, data-years-title], not [class, data-antilia-datepicker, " +
				"data-choose-month, data-choose-year, data-day-label, data-first-day, data-max, " +
				"data-min, data-month-title, data-next-month, data-next-year, data-next-years, " +
				"data-outside-class, data-pattern, data-previous-month, data-previous-year, " +
				"data-previous-years, data-years-title]",
			"chosen: li says \"Janvier\", not \"January\"",
			"div has data-antilia-options, which the contract does not name"),
			ContractFixtures.check(ContractFixtures.contract("date-picker"), fixture,
				written.replace("data-antilia-datepicker=\"\"",
					"data-antilia-datepicker=\"\" data-antilia-options=\"{}\"")
					.replace("<li>January</li>", "<li>Janvier</li>"),
				"chosen"));
	}

	private static DatePicker arrival(LocalDate day)
	{
		return required(new DatePicker("arrival", Model.of(day))
			.setMinimum(LocalDate.of(2027, 1, 1)).setMaximum(LocalDate.of(2027, 12, 31)));
	}

	private static DateTimePicker departure()
	{
		DateTimePicker departure = new DateTimePicker("departure",
			Model.of(LocalDateTime.of(2027, 1, 5, 14, 30)))
				.setMinimum(LocalDateTime.of(2027, 1, 1, 9, 0))
				.setMinuteStep(15);
		// a maximum of the behavior's own, with seconds
		departure.getDatePickerBehavior().setMaximum("2027-12-31T23:59:59");
		return departure;
	}

	private static DateTimePicker meeting()
	{
		DateTimePicker meeting = new DateTimePicker("meeting",
			Model.of(LocalDateTime.of(2027, 1, 5, 9, 15)));
		// English, with the week from Monday and a clock of 24 hours
		meeting.getDatePickerBehavior().setLocale(Locale.forLanguageTag("en-u-fw-mon-hc-h23"));
		return meeting;
	}

	private static DatePicker locked()
	{
		DatePicker locked = new DatePicker("locked", Model.of(LocalDate.of(2027, 3, 10)));
		locked.setEnabled(false);
		return locked;
	}

	private static <T extends FormComponent<?>> T required(T component)
	{
		component.setRequired(true);
		component.add(AttributeModifier.replace("aria-required", "true"));
		return component;
	}

	/** A date picker whose date the server refused. */
	private static <T extends FormComponent<?>> T refused(T component)
	{
		component.error("The date is out of range.");
		return component;
	}

	/** A page of one date picker. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String id, FormComponent<?> input)
		{
			super("<input type=\"text\" wicket:id=\"" + id + "\">");
			add(input);
		}
	}
}
