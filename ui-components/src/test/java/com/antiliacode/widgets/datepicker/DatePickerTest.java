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
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Locale;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.form.AjaxFormComponentUpdatingBehavior;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

class DatePickerTest extends WicketTestCase
{
	@Test
	void writesTheDatePickerAroundTheInput()
	{
		tester.getSession().setLocale(Locale.US);
		TestPage page = new TestPage();
		tester.startPage(page);

		String body = tester.getLastResponseAsString();
		tester.assertContains("antilia-date-picker.*\\.js");
		tester.assertContains("antilia-date-picker.*\\.css");
		tester.assertContains("antilia-date-picker-server.*\\.css");
		assertFalse(body.contains("Wicket.DatePicker"), body);
		assertFalse(body.contains("style="), "no inline style");
		String id = page.date.getMarkupId();
		assertTrue(body.contains("<div class=\"antilia-datepicker\" id=\"" + id + "-datepicker\" " +
			"data-antilia-datepicker=\"\" data-outside-class=\"antilia-datepicker-outside\" " +
			"data-pattern=\"MM/dd/yyyy\" data-first-day=\"0\""), body);
		assertTrue(body.contains("<div class=\"antilia-datepicker antilia-datepicker-time\" id=\"" +
			page.dateTime.getMarkupId() + "-datepicker\""), body);
		assertTrue(body.contains("id=\"" + id + "-text\" type=\"text\" autocomplete=\"off\" " +
			"spellcheck=\"false\" maxlength=\"64\" placeholder=\"mm/dd/yyyy\" lang=\"en-US\" " +
			"value=\"10/09/2026\""), body);
		assertTrue(body.contains("aria-controls=\"" + id + "-calendar\""), body);
		assertTrue(body.contains("value=\"10/09/2026, 02:30 PM\""), body);
		assertEquals("date", tester.getTagByWicketId("date").getAttribute("type"));
		assertEquals("2026-10-09", tester.getTagByWicketId("date").getAttribute("value"));
		assertEquals("datetime-local", tester.getTagByWicketId("dateTime").getAttribute("type"));
		assertEquals("2026-10-09T14:30", tester.getTagByWicketId("dateTime").getAttribute("value"));
		assertTrue(tester.getTagByWicketId("date").getAttribute("class")
			.contains("antilia-datepicker-native"));
		assertEquals(id + "-datepicker", page.date.getDatePickerBehavior()
			.getAjaxRegionMarkupId(page.date));
	}

	@Test
	void writesTheLocaleItsFirstDayOfWeekAndTheTextsOfTheSession()
	{
		tester.getSession().setLocale(Locale.GERMANY);
		tester.startPage(new TestPage());

		tester.assertContains("data-pattern=\"dd.MM.yyyy\" data-first-day=\"1\"");
		tester.assertContains("data-pattern=\"dd.MM.yyyy, HH:mm\" data-am=\"AM\" data-pm=\"PM\" " +
			"data-step=\"1\" data-first-day=\"1\"");
		tester.assertContains("data-month-title=\"\\{month\\} \\{year\\}\"");
		tester.assertContains("data-day-label=\"\\{weekday\\}, \\{day\\}. \\{month\\} \\{year\\}\"");
		tester.assertContains("data-previous-month=\"Vorheriger Monat\"");
		tester.assertContains(">Heute</button>");
		tester.assertContains("aria-label=\"Datum wählen\"");
		tester.assertContains("aria-label=\"Datum und Uhrzeit wählen\"");
		tester.assertContains("placeholder=\"TT.MM.JJJJ\" lang=\"de-DE\" value=\"09.10.2026\"");
		tester.assertContains("<ol data-months=\"\"><li>Januar</li><li>Februar</li><li>März</li>");
		tester.assertContains("<ol data-weekdays-short=\"\"><li>So</li><li>Mo</li>");
	}

	@Test
	void takesTheFirstDayOfWeekOfALanguageFromItsLikeliestCountry()
	{
		// Java answers Sunday for German and Spanish without a country; their countries, Monday
		tester.getSession().setLocale(Locale.GERMAN);
		tester.startPage(new TestPage());
		tester.assertContains("lang=\"de\"");
		assertEquals(2, firstDays("1"));

		tester.getSession().setLocale(Locale.forLanguageTag("es"));
		tester.startPage(new TestPage());
		tester.assertContains("data-month-title=\"\\{month\\} de \\{year\\}\"");
		assertEquals(2, firstDays("1"));

		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(new TestPage());
		assertEquals(2, firstDays("0"));

		// a locale's own first day and clock
		tester.getSession().setLocale(Locale.forLanguageTag("en-u-fw-mon-hc-h23"));
		tester.startPage(new TestPage());
		assertEquals(2, firstDays("1"));
		tester.assertContains("data-pattern=\"MM/dd/yyyy, HH:mm\"");
		tester.assertContains("lang=\"en\" value=\"10/09/2026, 14:30\"");
		tester.assertContains("min=\"0\" max=\"23\"");
		assertFalse(tester.getLastResponseAsString().contains("antilia-datepicker-period"));
	}

	private int firstDays(String day)
	{
		return tester.getLastResponseAsString().split("data-first-day=\"" + day + "\"", -1).length -
			1;
	}

	@Test
	void writesALocaleOfItsOwnTheBoundsAndTheMinuteStep()
	{
		TestPage page = new TestPage();
		page.date.setMinimum(LocalDate.of(2026, 1, 1)).setMaximum(LocalDate.of(2026, 12, 31))
			.getDatePickerBehavior()
			.setLocale(Locale.US)
			.setPlaceholder(Model.of("When? <now> & \"then\""));
		page.dateTime.setMinuteStep(15).setMinimum(LocalDateTime.of(2026, 10, 9, 8, 0, 59));
		tester.startPage(page);

		tester.assertContains("data-first-day=\"0\" data-min=\"2026-01-01\" data-max=\"2026-12-31\"");
		tester.assertContains(
			"placeholder=\"When\\? &lt;now&gt; &amp; &quot;then&quot;\" lang=\"en-US\"");
		tester.assertContains("data-step=\"15\"");
		tester.assertContains("data-min=\"2026-10-09T08:00\"");
		tester.assertContains("min=\"0\" max=\"59\" step=\"15\"");
		assertEquals("2026-01-01", tester.getTagByWicketId("date").getAttribute("min"));
		assertEquals("2026-12-31", tester.getTagByWicketId("date").getAttribute("max"));
		assertEquals("2026-10-09T08:00", tester.getTagByWicketId("dateTime").getAttribute("min"));
	}

	@Test
	void locksTheButtonOfADisabledOrReadOnlyInput()
	{
		tester.getSession().setLocale(Locale.US);
		TestPage page = new TestPage();
		page.date.setEnabled(false);
		page.dateTime.add(AttributeModifier.replace("readonly", "readonly"));
		tester.startPage(page);

		String body = tester.getLastResponseAsString();
		assertTrue(body.contains("antilia-datepicker antilia-datepicker-disabled\" id=\"" +
			page.date.getMarkupId() + "-datepicker\""), body);
		assertTrue(body.contains("value=\"10/09/2026\" disabled=\"disabled\"><button"), body);
		assertTrue(body.contains("value=\"10/09/2026, 02:30 PM\" readonly=\"readonly\"><button"),
			body);
		assertEquals(2, body.split("title=\"Choose date(?: and time)?\" disabled=\"\"", -1).length - 1,
			body);
	}

	@Test
	void postsTheIsoText()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("date", "2027-02-01");
		form.setValue("dateTime", "2027-02-01T17:45");
		form.submit();

		tester.assertNoErrorMessage();
		assertEquals(LocalDate.of(2027, 2, 1), page.date.getModelObject());
		assertEquals(LocalDateTime.of(2027, 2, 1, 17, 45), page.dateTime.getModelObject());
	}

	@Test
	void takesAnEmptyValueAsNone()
	{
		TestPage page = new TestPage();
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("date", "");
		form.submit();

		assertNull(page.date.getModelObject());
	}

	@Test
	void refusesTextThatIsNoDate()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		TestPage page = new TestPage();
		page.date.setLabel(Model.of("Geboren"));
		page.dateTime.setLabel(Model.of("Termin"));
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("date", "gestern");
		form.setValue("dateTime", "2027-02-30T10:00");
		form.submit();

		tester.assertErrorMessages("Der Wert von 'Geboren' ist kein gültiges Datum.",
			"Der Wert von 'Termin' ist kein gültiges Datum mit Uhrzeit.");
		assertEquals(LocalDate.of(2026, 10, 9), page.date.getModelObject());
		// the field shows the text refused, invalid
		assertEquals("true", tester.getTagByWicketId("date").getAttribute("aria-invalid"));
		String body = tester.getLastResponseAsString();
		assertTrue(body.contains("antilia-datepicker antilia-datepicker-invalid\" id=\"" +
			page.date.getMarkupId() + "-datepicker\""), body);
		assertTrue(body.contains("lang=\"de\" value=\"gestern\" aria-invalid=\"true\""), body);
	}

	@Test
	void refusesDatesOutsideItsBounds()
	{
		TestPage page = new TestPage();
		page.date.setMinimum(LocalDate.of(2026, 1, 1)).setMaximum(LocalDate.of(2026, 12, 31))
			.setLabel(Model.of("Born"));
		page.dateTime.setMaximum(LocalDateTime.of(2026, 10, 9, 18, 0)).setLabel(Model.of("Meeting"));
		tester.startPage(page);

		FormTester form = tester.newFormTester("form");
		form.setValue("date", "2025-12-31");
		form.setValue("dateTime", "2026-10-09T18:01");
		form.submit();

		tester.assertErrorMessages("'Born' must not be before Jan 1, 2026.",
			"'Meeting' must not be after Oct 9, 2026, 6:00 PM.");

		form = tester.newFormTester("form");
		form.setValue("date", "2027-01-01");
		form.setValue("dateTime", "2026-10-09T18:00");
		form.submit();
		tester.assertErrorMessages("'Born' must not be after Dec 31, 2026.");
	}

	@Test
	void notifiesAnAjaxBehaviorOfTheChange()
	{
		TestPage page = new TestPage();
		page.date.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				page.changes++;
			}
		});
		tester.startPage(page);

		tester.newFormTester("form", false).setValue("date", "2026-12-24");
		tester.executeAjaxEvent(page.date, "change");

		assertEquals(LocalDate.of(2026, 12, 24), page.date.getModelObject());
		assertEquals(1, page.changes);
	}

	@Test
	void replacesItsWholeWrapperInAnAjaxUpdate()
	{
		tester.getSession().setLocale(Locale.US);
		TestPage page = new TestPage();
		page.date.add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				target.add(getComponent());
			}
		});
		tester.startPage(page);

		tester.newFormTester("form", false).setValue("date", "2026-12-24");
		tester.executeAjaxEvent(page.date, "change");

		String answer = tester.getLastResponseAsString();
		assertTrue(answer.contains("<component id=\"" + page.date.getMarkupId() + "-datepicker\""),
			answer);
		assertTrue(answer.contains("value=\"12/24/2026\""), answer);
		assertFalse(answer.contains("Wicket.DatePicker"), answer);
	}

	@Test
	void refusesATagOtherThanAnInput()
	{
		TestPage page = new TestPage();
		page.form.get("text").add(new DatePickerBehavior());

		assertThrows(WicketRuntimeException.class, () -> tester.startPage(page));
	}

	@Test
	void hasDefaults()
	{
		DatePickerBehavior behavior = new DatePickerBehavior();
		assertFalse(behavior.isTime());
		assertTrue(new DatePickerBehavior(true).isTime());
		assertEquals(1, behavior.getMinuteStep());
		assertEquals(59, behavior.setMinuteStep(90).getMinuteStep());
		assertEquals(1, behavior.setMinuteStep(0).getMinuteStep());
		assertNull(behavior.getLocale());
		assertNull(behavior.getMinimum());
		assertNull(behavior.getMaximum());
		assertNull(behavior.getPlaceholder());
		DatePicker picker = new DatePicker("date");
		assertNull(picker.getMinimum());
		assertNull(picker.setMaximum(null).getMaximum());
		assertNull(picker.getDatePickerBehavior().getMaximum());
		assertNull(new DateTimePicker("time").setMinimum(null).getMinimum());
	}

	private static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		final Form<Void> form = new Form<>("form");

		final DatePicker date = new DatePicker("date", Model.of(LocalDate.of(2026, 10, 9)));

		final DateTimePicker dateTime = new DateTimePicker("dateTime",
			Model.of(LocalDateTime.of(2026, 10, 9, 14, 30)));

		int changes;

		TestPage()
		{
			add(form);
			form.add(date, dateTime);
			form.add(new WebMarkupContainer("text"));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body><form wicket:id='form'>" +
				"<input type='text' wicket:id='date'/><input type='text' wicket:id='dateTime'/>" +
				"<span wicket:id='text'></span></form></body></html>");
		}
	}
}
