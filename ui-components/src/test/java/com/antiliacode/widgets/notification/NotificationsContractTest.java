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
package com.antiliacode.widgets.notification;

import static com.antiliacode.widgets.ContractFixtures.checkAttributes;
import static com.antiliacode.widgets.ContractFixtures.checkInline;
import static com.antiliacode.widgets.ContractFixtures.compare;
import static com.antiliacode.widgets.ContractFixtures.parse;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.github.openjson.JSONObject;

/**
 * The markup {@link Notifications} writes is that of the notifications' contract of
 * {@code @antilia/rendered}, in each state a server writes.
 */
class NotificationsContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("shown", "paused", "leaving", "called", "placed");

	/** The page of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"empty.html", () -> new TestPage(notifications -> {
		}),
		"written.html", () -> new TestPage(
			notifications -> notifications.show(Notification.info("Hello <b>you</b>.")
				.setTitle("Information"))),
		"written-placed.html", () -> new TestPage(notifications -> {
			notifications.show(Notification.info("Hello <b>you</b>.").setTitle("Information"));
			notifications.show(Notification.warning("Mind the stairs.").setTitle("Warning")
				.setPosition(NotificationPosition.MIDDLE_LEFT));
		}),
		"written-bottom.html", () -> new TestPage(notifications -> {
			notifications.setPosition(NotificationPosition.BOTTOM_CENTER);
			for (int i = 4; i <= 7; i++)
			{
				notifications.show(Notification.success(String.valueOf(i)).setTitle("Success"));
			}
			notifications.show(Notification.error("Last.").setTitle("Error"));
		}));

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "notifications", BROWSER, PAGES, Locale.ENGLISH,
			"data-antilia-notifications");
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		JSONObject contract = ContractFixtures.contract("notifications");
		String written = ContractFixtures.fixture("notifications", "written.html");
		Element expected = parse(written);

		List<String> problems = new ArrayList<>();
		Element broken = parse(written.replace("data-max=\"5\"",
			"data-max=\"5\" data-antilia-notifications-options=\"{}\" style=\"top: 0\"")
			.replaceFirst("aria-live=\"polite\"", "aria-live=\"assertive\""));
		compare(expected, broken, "written", problems);
		problems.addAll(checkInline(broken));
		problems.addAll(checkAttributes(contract, broken));
		assertEquals(List.of(
			"written: div has the attributes [class, data-antilia-notifications, " +
				"data-antilia-notifications-options, data-max, data-pause-on-hover, style], not " +
				"[class, data-antilia-notifications, data-max, data-pause-on-hover]",
			"written: section has the aria-live assertive, not polite",
			"div has an inline style",
			"div has data-antilia-notifications-options, which the contract does not name"),
			problems);
	}

	/** A page of the notifications, given what they show. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(Consumer<Notifications> show)
		{
			super("<div wicket:id=\"notifications\"></div>");
			Notifications notifications = new Notifications("notifications");
			notifications.setMarkupId("notifications");
			add(notifications);
			show.accept(notifications);
		}
	}
}
