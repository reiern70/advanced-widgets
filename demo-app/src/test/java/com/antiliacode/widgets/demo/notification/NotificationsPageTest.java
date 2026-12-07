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
package com.antiliacode.widgets.demo.notification;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Locale;

import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.Shown;
import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.notification.NotificationPosition;
import com.antiliacode.widgets.notification.Notifications;
import com.github.openjson.JSONObject;

/**
 * Shows the notifications {@link NotificationsPage} chooses, via Ajax, and those of its feedback
 * messages; and gives the React and Svelte apps the same texts and form.
 */
class NotificationsPageTest
{
	private WicketTester tester;

	private NotificationsPage page;

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		page = tester.startPage(NotificationsPage.class);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	private String id()
	{
		return page.getNotifications().getMarkupId();
	}

	private List<Shown> shown()
	{
		return Shown.in(tester.getLastResponseAsString());
	}

	private List<String> shownTexts()
	{
		return Shown.textsIn(tester.getLastResponseAsString());
	}

	@Test
	void rendersTheNotificationsAndTheFormsWithTheirDefaults()
	{
		tester.assertContains("id=\"" + id() + "\"><div class=\"antilia-notifications\" " +
			"data-antilia-notifications=\"top-right\"");
		tester.assertContains("data-demo=\"notifications\"");
		tester.assertContains("antilia-notifications.*\\.css");
		tester.assertContains("NotificationsPage.*\\.css");
		tester.assertModelValue("themed:showForm:title", "Saved");
		tester.assertModelValue("themed:showForm:message", "The changes were saved.");
		tester.assertContains("<option selected=\"selected\" value=\"success\">Success</option>");
		tester.assertContains("<option selected=\"selected\" value=\"top-right\">Top right</option>");
		tester.assertContains("<option selected=\"selected\" value=\"-1\">Default: 5 seconds, " +
			"errors until closed</option>");
		tester.assertModelValue("themed:showForm:html", false);
		tester.assertContains("<option value=\"0\">Until closed</option>");
		assertTrue(shown().isEmpty());
		// the notifications of the other positions render once used
		assertFalse(tester.getLastResponseAsString().contains("data-antilia-notifications=\"" +
			"bottom-left\""));
	}

	@Test
	void showsTheNotificationTheFormChooses()
	{
		FormTester form = tester.newFormTester("themed:showForm");
		form.select("type", 1);
		form.setValue("title", "Oops");
		form.setValue("message", "Something broke.");
		form.select("position", 4);
		form.select("timeout", 4);
		form.submit();
		tester.executeAjaxEvent("themed:showForm:show", "click");

		// the notifications of the position render with it
		Notifications at = page.notificationsAt(NotificationPosition.BOTTOM_CENTER);
		String bottom = at.getMarkupId();
		tester.assertComponentOnAjaxResponse(at);
		tester.assertContains("data-antilia-notifications=\"bottom-center\"");
		assertEquals(List.of("error Oops Something broke."), shownTexts());
		assertEquals(bottom + "~1", shown().get(0).id());
		assertEquals(0, shown().get(0).timeout());

		// and are there from then on
		form = tester.newFormTester("themed:showForm");
		form.setValue("title", "Again");
		form.select("position", 4);
		form.submit();
		tester.executeAjaxEvent("themed:showForm:show", "click");
		assertFalse(tester.getLastResponseAsString().contains("data-antilia-notifications="));
		assertEquals(List.of(bottom + "~2"), shown().stream().map(Shown::id).toList());
	}

	@Test
	void showsAMessageOfHtmlWithTheTimeoutOfTheNotifications()
	{
		FormTester form = tester.newFormTester("themed:showForm");
		form.setValue("message", "The user <strong>Ada</strong> was saved.");
		form.setValue("html", true);
		form.submit();
		tester.executeAjaxEvent("themed:showForm:show", "click");

		assertEquals(List.of("success Saved The user <strong>Ada</strong> was saved."),
			shownTexts());
		assertEquals(5000, shown().get(0).timeout());
		assertEquals(id() + "~1", shown().get(0).id());
	}

	@Test
	void showsTheNoteWithItsLightBulb()
	{
		FormTester form = tester.newFormTester("themed:showForm");
		form.select("type", 4);
		form.submit();
		tester.executeAjaxEvent("themed:showForm:show", "click");

		assertEquals("note", shown().get(0).type());
		assertEquals("Saved", shown().get(0).title());
		assertEquals(NotificationsPage.NOTE_ICON, shown().get(0).icon());
	}

	@Test
	void showsTheNotificationOnANewPageAfterARedirect()
	{
		FormTester form = tester.newFormTester("themed:showForm");
		form.setValue("title", "Welcome back");
		form.submit("showAfterRedirect");

		NotificationsPage next = (NotificationsPage)tester.getLastRenderedPage();
		assertTrue(next != page, "a new page");
		assertEquals(List.of("success Welcome back The changes were saved."), shownTexts());
		assertEquals(next.getNotifications().getMarkupId() + "~1", shown().get(0).id());
	}

	@Test
	void showsTheNotificationOnANewPageWhereTheFormSays()
	{
		FormTester form = tester.newFormTester("themed:showForm");
		form.select("position", 3);
		form.submit("showAfterRedirect");

		NotificationsPage next = (NotificationsPage)tester.getLastRenderedPage();
		assertEquals(next.notificationsAt(NotificationPosition.BOTTOM_LEFT).getMarkupId() + "~1",
			shown().get(0).id());
		tester.assertModelValue("themed:showForm:position", NotificationPosition.BOTTOM_LEFT);
	}

	@Test
	void closesAllNotifications()
	{
		tester.clickLink("themed:showForm:closeAll");

		tester.assertContains("Wicket.Event.publish\\(\"/antilia/call/antilia.notifications." +
			"close-all\", \\{\\}\\);");
	}

	@Test
	void showsTheErrorOfTheRequiredNameAsANotification()
	{
		tester.executeAjaxEvent("themed:saveForm:save", "click");

		assertEquals(List.of("error Error &#039;Name&#039; is required."), shownTexts());
		assertEquals(id() + "~1", shown().get(0).id());
	}

	@Test
	void showsTheSuccessOfSavingAsANotification()
	{
		FormTester form = tester.newFormTester("themed:saveForm", false);
		form.setValue("name", " Ada ");
		tester.executeAjaxEvent("themed:saveForm:save", "click");

		assertEquals(List.of("success Success Hello, Ada! Your name was saved."), shownTexts());
	}

	@Test
	void givesTheAppsTheTextsInTheLanguageOfTheSessionAndTheForm()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		page = tester.startPage(NotificationsPage.class);

		JSONObject config = page.getFrameworkConfig();
		JSONObject texts = config.getJSONObject("texts");
		assertEquals("Titel", texts.getString("title"));
		assertEquals("Schließen", texts.getString("close"));
		assertEquals("Notiz", texts.getJSONObject("types").getString("note"));
		assertEquals("Unten mittig", texts.getJSONObject("positions").getString("bottom-center"));
		assertEquals("Bis geschlossen", texts.getJSONObject("timeouts").getString("0"));
		assertEquals("'{0}' ist ein Pflichtfeld.", texts.getString("required"));
		assertEquals("success", config.getString("type"));
		assertEquals("Gespeichert", config.getString("title"));
		assertEquals("top-right", config.getString("position"));
		assertEquals(-1, config.getInt("timeout"));
		assertFalse(config.getBoolean("html"));
		assertEquals("Die Nachricht ist HTML", texts.getString("html"));
		assertEquals("Standard: 5 Sekunden, Fehler bis geschlossen",
			texts.getJSONObject("timeouts").getString("-1"));
		assertEquals("Mitteilungen", texts.getString("label"));
		tester.assertContains("aria-label=\"Mitteilungen\"");
	}
}
