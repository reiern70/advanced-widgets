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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.feedback.ErrorLevelFeedbackMessageFilter;
import org.apache.wicket.feedback.FeedbackMessage;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.link.Link;
import org.apache.wicket.markup.html.panel.FeedbackPanel;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

class NotificationsTest extends WicketTestCase
{
	/** A notification written for the browser to show, up to the end of its countdown. */
	private static final Pattern SHOWN = Pattern.compile("<div class=\"([^\"]*)\" id=\"([^\"]*~\\d+)\" " +
		"aria-labelledby=\"[^\"]*\" role=\"([a-z]+)\" aria-atomic=\"true\" data-type=\"([^\"]*)\" " +
		"data-timeout=\"(\\d+)\"(?: data-position=\"[a-z-]+\")?>(.*?)" +
		"<div class=\"[^\"]*\" hidden=\"\"></div></div>", Pattern.DOTALL);

	/**
	 * A notification the component wrote for the browser to show.
	 *
	 * @param classes
	 *            its CSS classes
	 * @param id
	 *            its id
	 * @param role
	 *            its role
	 * @param type
	 *            its type
	 * @param timeout
	 *            how long it stays, in milliseconds
	 * @param inside
	 *            its markup inside, but its countdown
	 */
	private record Shown(String classes, String id, String role, String type, long timeout,
		String inside)
	{
		/** @return its title */
		String title()
		{
			return find("-title\">(.*?)</span>");
		}

		/** @return its body, {@code null} for none */
		String body()
		{
			return find("<div class=\"antilia-notification-body\">(.*?)</div>");
		}

		/** @return the path of its icon, {@code null} for none */
		String icon()
		{
			return find("<path d=\"([^\"]*)\">");
		}

		/** @return whether it has a button closing it */
		boolean closable()
		{
			return inside.contains("<button type=\"submit\" class=\"antilia-notification-close\"");
		}

		private String find(String regex)
		{
			Matcher matcher = Pattern.compile(regex, Pattern.DOTALL).matcher(inside);
			return matcher.find() ? matcher.group(1) : null;
		}
	}

	/** @return the notifications the last response wrote for the browser to show */
	private List<Shown> shown()
	{
		List<Shown> shown = new ArrayList<>();
		Matcher matcher = SHOWN.matcher(tester.getLastResponseAsString());
		while (matcher.find())
		{
			shown.add(new Shown(matcher.group(1), matcher.group(2), matcher.group(3),
				matcher.group(4), Long.parseLong(matcher.group(5)), matcher.group(6)));
		}
		return shown;
	}

	/** @return the notifications the last response wrote, as their type, title and body */
	private List<String> shownTexts()
	{
		return shown().stream().map(each -> each.type() + " " + each.title() + " " + each.body())
			.toList();
	}

	/** @return the tag of the last response with the attribute */
	private TagTester tag(String attribute)
	{
		List<TagTester> tags = TagTester.createTags(tester.getLastResponseAsString(),
			tag -> tag.getAttributes().containsKey(attribute), true);
		assertFalse(tags.isEmpty(), "no tag with " + attribute);
		return tags.get(0);
	}

	/** @return the tag of the template of the type */
	private TagTester template(NotificationType type)
	{
		return TagTester.createTagByAttribute(tester.getLastResponseAsString(),
			"data-antilia-notification", type.cssName());
	}

	/** @return the places of the live stacks, in their order */
	private List<String> places()
	{
		return Pattern.compile("data-antilia-notifications-live=\"([^\"]*)\"")
			.matcher(tester.getLastResponseAsString()).results().map(found -> found.group(1)).toList();
	}

	/** @return the stack of the notifications arriving, which an Ajax answer writes anew */
	private static Component incoming(TestPage page)
	{
		return page.notifications.get("host:form:incoming");
	}

	@Test
	void writesTheElementOfTheNotificationsAsTheContractHasIt()
	{
		TestPage page = tester.startPage(new TestPage(page1 -> {
		}));

		TagTester element = tester.getTagByWicketId("notifications");
		assertEquals(page.notifications.getMarkupId(), element.getAttribute("id"));
		TagTester host = tag("data-antilia-notifications");
		assertEquals("antilia-notifications", host.getAttribute("class"));
		assertEquals("top-right", host.getAttribute("data-antilia-notifications"));
		assertEquals("5", host.getAttribute("data-max"));
		assertEquals("true", host.getAttribute("data-pause-on-hover"));
		TagTester live = tag("data-antilia-notifications-live");
		assertEquals("antilia-notifications-stack antilia-notifications-stack-top-right",
			live.getAttribute("class"));
		assertEquals("polite", live.getAttribute("aria-live"));
		assertEquals("Notifications", live.getAttribute("aria-label"));
		assertEquals("", live.getValue());
		assertEquals(List.of("top-right", "top-left", "top-center", "middle-left", "middle-right",
			"bottom-left", "bottom-center", "bottom-right"), places());
		assertEquals("post", tag("method").getAttribute("method"));
		assertEquals("", tag("data-antilia-notifications-incoming").getValue());
		assertTrue(shown().isEmpty());
		for (NotificationType type : NotificationType.values())
		{
			String template = template(type).getValue();
			assertTrue(template.contains("data-type=\"" + type.cssName() + "\""), template);
			assertTrue(template.contains("<button type=\"button\" class=\"antilia-notification-close\" " +
				"title=\"Close\" aria-label=\"Close\">"), template);
		}
		assertTrue(template(NotificationType.SUCCESS).getValue().contains(
			"<span class=\"antilia-notification-title\">Success</span>"));
		assertTrue(template(NotificationType.ERROR).getValue().contains("data-timeout=\"0\""));
		assertTrue(template(NotificationType.INFO).getValue().contains("data-timeout=\"5000\""));
		tester.assertContains("antilia-notifications.*\\.js");
		tester.assertContains("antilia-notifications.*\\.css");
		assertFalse(tester.getLastResponseAsString().contains("Wicket.Notifications"), "no script");
		assertFalse(tester.getLastResponseAsString().contains("style="), "no inline style");
	}

	@Test
	void takesWhereTheNotificationsGoHowLongTheyStayAndTheTextsInTheLanguageOfTheSession()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		tester.startPage(new TestPage(page -> page.notifications
			.setPosition(NotificationPosition.BOTTOM_CENTER).setTimeout(Duration.ZERO)
			.setErrorTimeout(Duration.ofSeconds(20)).setMax(3).setPauseOnHover(false)));

		TagTester host = tag("data-antilia-notifications");
		assertEquals("bottom-center", host.getAttribute("data-antilia-notifications"));
		assertEquals("3", host.getAttribute("data-max"));
		assertEquals("false", host.getAttribute("data-pause-on-hover"));
		TagTester incoming = tag("data-antilia-notifications-incoming");
		assertEquals("antilia-notifications-stack antilia-notifications-stack-bottom-center",
			incoming.getAttribute("class"));
		assertEquals("Mitteilungen", incoming.getAttribute("aria-label"));
		assertEquals(List.of("bottom-center", "top-left", "top-center", "top-right", "middle-left",
			"middle-right", "bottom-left", "bottom-right"), places());
		assertTrue(template(NotificationType.INFO).getValue().contains("data-timeout=\"0\""));
		assertTrue(template(NotificationType.ERROR).getValue().contains("data-timeout=\"20000\""));
		assertTrue(template(NotificationType.WARNING).getValue().contains(
			"title=\"Schließen\" aria-label=\"Schließen\""));
	}

	@Test
	void showsTheNotificationsGivenBeforeTheComponentRenders()
	{
		TestPage page = tester.startPage(new TestPage(test -> test.notifications.show(Notification
			.success("The user was saved.").setTitle("Saved"))));

		List<Shown> shown = shown();
		assertEquals(1, shown.size());
		Shown saved = shown.get(0);
		assertEquals(page.notifications.getMarkupId() + "~1", saved.id());
		assertEquals("antilia-notification antilia-notification-success", saved.classes());
		assertEquals("status", saved.role());
		assertEquals("success", saved.type());
		assertEquals(5000, saved.timeout());
		assertEquals("Saved", saved.title());
		assertEquals("The user was saved.", saved.body());
		assertTrue(saved.closable());
		assertTrue(saved.icon().startsWith("M12 2C6.48"));
		assertTrue(tag("data-antilia-notifications-incoming").getValue().contains(saved.id()));
		assertTrue(page.notifications.getPending().isEmpty());

		// shown once only
		tester.startPage(page);
		assertTrue(shown().isEmpty());
	}

	@Test
	void showsANotificationViaAjax()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onAjax = target -> page.notifications.show(Notification.of("note", "Remember")
			.setTitle("Note").setTimeout(Duration.ofSeconds(10)).setClosable(false)
			.setPosition(NotificationPosition.TOP_LEFT).setIcon("M0 0h24v24H0z")
			.setCssClass("mine"));

		tester.clickLink("ajax");

		tester.assertComponentOnAjaxResponse(incoming(page));
		tester.assertComponentOnAjaxResponse(page.get("ajax"));
		List<Shown> shown = shown();
		assertEquals(1, shown.size());
		Shown note = shown.get(0);
		assertEquals(page.notifications.getMarkupId() + "~1", note.id());
		assertEquals("antilia-notification antilia-notification-note mine", note.classes());
		assertEquals("status", note.role());
		assertEquals("note", note.type());
		assertEquals(10000, note.timeout());
		assertEquals("Note", note.title());
		assertEquals("Remember", note.body());
		assertFalse(note.closable());
		assertEquals("M0 0h24v24H0z", note.icon());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("data-timeout=\"10000\" data-position=\"top-left\""),
			"its own place");
		assertFalse(response.contains("data-antilia-notifications-live"), "only those arriving");
		assertFalse(response.contains("Wicket.Notifications"), "no script");
		assertTrue(page.notifications.getPending().isEmpty());

		page.onAjax = target -> page.notifications.show(Notification.of("Note 2!", "Again"));
		tester.clickLink("ajax");
		assertEquals(List.of(page.notifications.getMarkupId() + "~2 note-2"), shown().stream()
			.map(each -> each.id() + " " + each.type()).toList(), "a new id, the type as named");
	}

	@Test
	void showsANotificationOfAPageRenderedAnewWhenItRenders()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onClick = () -> page.notifications.show(Notification.warning("Careful")
			.withoutIcon());

		tester.clickLink("link");

		List<Shown> shown = shown();
		assertEquals(1, shown.size());
		assertEquals("alert", shown.get(0).role());
		assertEquals("Careful", shown.get(0).body());
		assertEquals("", shown.get(0).title());
		assertNull(shown.get(0).icon());
	}

	@Test
	void closesAllNotificationsViaAjaxBeforeShowingThoseOfTheAnswer()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onAjax = target -> page.notifications.closeAll();

		tester.clickLink("ajax");

		String closeAll = "Wicket.Event.publish(\"/antilia/call/antilia.notifications.close-all\", {});";
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains(closeAll), response);
		assertTrue(shown().isEmpty());

		page.onAjax = target -> page.notifications.show(Notification.info("Kept"))
			.closeAll().show(Notification.info("New"));
		tester.clickLink("ajax");
		response = tester.getLastResponseAsString();
		assertEquals(List.of("info  New"), shownTexts());
		// Wicket's script runs priority evaluations before it replaces the components
		assertTrue(Pattern.compile("<priority-evaluate>((?!</priority-evaluate>).)*" +
			Pattern.quote(closeAll), Pattern.DOTALL).matcher(response).find(), response);
	}

	@Test
	void forgetsTheNotificationsToShowWhenClosingAllBeforeRendering()
	{
		TestPage page = new TestPage(test -> {
		});
		page.notifications.show(Notification.info("Never shown")).closeAll();

		assertTrue(page.notifications.getPending().isEmpty());
	}

	@Test
	void makesTheFeedbackMessagesNotificationsTitledByTheirType()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
			test.error("Wrong");
			test.warn("Careful");
			test.success("Saved");
			test.info("Note this");
			test.fatal("Broken");
		}));

		// the newest first at the top
		assertEquals(List.of("error Error Broken", "info Information Note this",
			"success Success Saved", "warning Warning Careful", "error Error Wrong"), shownTexts());
		assertEquals(List.of(0L, 5000L, 5000L, 5000L, 0L), shown().stream().map(Shown::timeout)
			.toList(), "errors stay");
		assertTrue(page.getFeedbackMessages().toList().stream().allMatch(FeedbackMessage::isRendered));
	}

	@Test
	void makesTheFeedbackMessagesOfAnAjaxRequestNotifications()
	{
		tester.getSession().setLocale(Locale.of("es"));
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onAjax = target -> page.get("ajax").error("Mal");

		tester.clickLink("ajax");

		tester.assertComponentOnAjaxResponse(incoming(page));
		assertEquals(List.of("error Error Mal"), shownTexts());
		page.onAjax = target -> page.success("Bien");
		tester.clickLink("ajax");
		assertEquals(List.of("success Éxito Bien"), shownTexts());
		assertEquals(page.notifications.getMarkupId() + "~2", shown().get(0).id());
		assertFalse(tester.getLastResponseAsString().contains("Mal"), "shown once only");
	}

	@Test
	void makesTheFeedbackMessagesOfTheSessionNotificationsAfterARedirect()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onClick = () -> {
			page.getSession().success("Signed in");
			page.setResponsePage(new TestPage(test -> {
			}));
		};

		tester.clickLink("link");

		assertEquals(List.of("success Success Signed in"), shownTexts());
		assertTrue(tester.getSession().getFeedbackMessages().toList().stream()
			.allMatch(FeedbackMessage::isRendered));

		// shown once only
		tester.startPage(new TestPage(test -> {
		}));
		assertFalse(tester.getLastResponseAsString().contains("Signed in"));
	}

	@Test
	void showsTheNotificationsOfTheSessionOnTheNextPageOnce()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onClick = () -> {
			SessionNotifications.show(Notification.success("You are signed in.")
				.setTitle("GitHub"));
			page.setResponsePage(new TestPage(test -> {
			}));
		};

		tester.clickLink("link");

		TestPage next = (TestPage)tester.getLastRenderedPage();
		assertEquals(List.of("success GitHub You are signed in."), shownTexts());
		assertEquals(next.notifications.getMarkupId() + "~1", shown().get(0).id());
		assertTrue(SessionNotifications.getPending().isEmpty());
		assertFalse(tester.getSession().isTemporary(), "bound, to last until the next request");

		tester.startPage(next);
		assertTrue(shown().isEmpty());
	}

	@Test
	void showsTheNotificationsOfTheSessionViaAjax()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
		}));
		page.onAjax = target -> SessionNotifications.show(Notification.info("Elsewhere"));

		tester.clickLink("ajax");

		tester.assertComponentOnAjaxResponse(incoming(page));
		assertEquals(List.of("info  Elsewhere"), shownTexts());
		assertTrue(SessionNotifications.getPending().isEmpty());
	}

	@Test
	void showsOnlyTheFeedbackMessagesTheFilterAccepts()
	{
		tester.startPage(new TestPage(test -> {
			test.notifications.setFeedbackFilter(
				new ErrorLevelFeedbackMessageFilter(FeedbackMessage.WARNING));
			test.info("Hidden");
			test.warn("Shown");
		}));

		assertEquals(List.of("warning Warning Shown"), shownTexts());
		assertFalse(tester.getLastResponseAsString().contains("Hidden"));
	}

	@Test
	void leavesTheFeedbackMessagesAloneWhenToldTo()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
			test.notifications.setShowFeedback(false);
			test.error("Elsewhere");
		}));

		assertTrue(shown().isEmpty());
		assertFalse(page.notifications.isShowFeedback());
	}

	@Test
	void letsASubclassChooseTheNotificationOfAFeedbackMessage()
	{
		tester.startPage(new TestPage(test -> {
			test.error("Stays");
			test.info("Not shown");
		})
		{
			private static final long serialVersionUID = 1L;

			@Override
			Notifications newNotifications(String id)
			{
				return new Notifications(id)
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected Notification newNotification(FeedbackMessage message)
					{
						return message.isError() ? super.newNotification(message)
							.setTimeout(Duration.ofSeconds(30)) : null;
					}
				};
			}
		});

		assertEquals(List.of("error Error Stays"), shownTexts());
		assertEquals(30000, shown().get(0).timeout());
	}

	@Test
	void takesABodyOfMarkupWhenToldTo()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
			test.notifications.show(Notification.success("<b>Ada</b> was saved.")
				.setEscapeBody(false));
			test.notifications.show(Notification.info("<b>Bob</b>").setTitle("<i>Title</i>"));
		}));

		assertEquals(List.of("info &lt;i&gt;Title&lt;/i&gt; &lt;b&gt;Bob&lt;/b&gt;",
			"success  <b>Ada</b> was saved."), shownTexts());
		assertFalse(Notification.info("x").toJson().has("html"), "text by default");
		assertFalse(Notification.info(null).setEscapeBody(false).toJson().has("html"), "no body");

		page.onClick = () -> {
			page.notifications.setEscapeModelStrings(false);
			page.info("<i>Note</i>");
		};
		tester.clickLink("link");
		assertEquals(List.of("info Information <i>Note</i>"), shownTexts());
	}

	@Test
	void leavesTheFeedbackMessagesAFeedbackPanelShowsToIt()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
			test.feedback.setFilter(new ErrorLevelFeedbackMessageFilter(FeedbackMessage.ERROR))
				.setVisible(true);
			test.error("In the panel");
			test.info("A notification");
		}));

		assertEquals(List.of("info Information A notification"), shownTexts());
		tester.assertContains("In the panel");

		page.feedback.setFilter(null).setOutputMarkupId(true);
		page.onAjax = target -> {
			page.warn("Also in the panel");
			target.add(page.feedback);
		};
		tester.clickLink("ajax");
		assertTrue(shown().isEmpty());
		tester.assertComponentOnAjaxResponse(page.feedback);

		// the panel does not render, so the message becomes a notification
		page.onAjax = target -> page.warn("Not in the panel");
		tester.clickLink("ajax");
		assertEquals(List.of("warning Warning Not in the panel"), shownTexts());
	}

	@Test
	void showsNothingViaAjaxWhenHidden()
	{
		TestPage page = tester.startPage(new TestPage(test -> test.notifications.setVisible(false)));
		page.onAjax = target -> {
			page.notifications.show(Notification.info("Later"));
			SessionNotifications.show(Notification.info("Later too"));
			page.error("Wrong");
		};

		tester.clickLink("ajax");

		assertTrue(shown().isEmpty());
		assertFalse(tester.getLastResponseAsString().contains("data-antilia-notifications"));
		assertEquals(1, page.notifications.getPending().size());
		assertEquals(1, SessionNotifications.getPending().size());
	}

	@Test
	void writesTheNewestAsManyAsAStackShowsFirstAtTheTopAndLastAtTheBottom()
	{
		TestPage page = tester.startPage(new TestPage(test -> {
			test.notifications.setMax(2);
			for (String each : List.of("1", "2", "3"))
			{
				test.notifications.show(Notification.info(each));
			}
		}));

		String id = page.notifications.getMarkupId();
		assertEquals(List.of(id + "~2 3", id + "~1 2"), shown().stream()
			.map(each -> each.id() + " " + each.body()).toList());

		page.notifications.setPosition(NotificationPosition.BOTTOM_LEFT);
		page.onAjax = target -> List.of("4", "5", "6")
			.forEach(each -> page.notifications.show(Notification.info(each)));
		tester.clickLink("ajax");
		assertEquals(List.of(id + "~3 5", id + "~4 6"), shown().stream()
			.map(each -> each.id() + " " + each.body()).toList());
	}

	@Test
	void writesNoFormInAForm()
	{
		tester.startPage(new FormPage());

		assertEquals(1, tester.getLastResponseAsString().split("<form", -1).length - 1,
			"the page's form only");
		assertTrue(Pattern.compile("<div[^>]*><section[^>]*data-antilia-notifications-incoming")
			.matcher(tester.getLastResponseAsString()).find(), tester.getLastResponseAsString());
		// its close button would post the page's form
		String incoming = tester.getLastResponseAsString()
			.split("data-antilia-notifications-incoming", 2)[1];
		assertTrue(incoming.contains("<button type=\"button\" class=\""), incoming);
		assertFalse(tester.getLastResponseAsString().contains("type=\"submit\""),
			tester.getLastResponseAsString());
	}

	@Test
	void refusesNegativeTimeouts()
	{
		Notifications notifications = new Notifications("n");
		assertThrows(IllegalArgumentException.class,
			() -> notifications.setTimeout(Duration.ofSeconds(-1)));
		assertThrows(IllegalArgumentException.class,
			() -> Notification.info("x").setTimeout(Duration.ofSeconds(-1)));
		assertThrows(IllegalArgumentException.class,
			() -> notifications.setErrorTimeout(Duration.ofSeconds(-1)));
		assertThrows(IllegalArgumentException.class, () -> notifications.setMax(0));
		assertThrows(IllegalArgumentException.class, () -> Notification.of("", "x"));
	}

	@Test
	void namesTheTypesAndPositionsAsTheContractDoes()
	{
		assertEquals("info", NotificationType.INFO.cssName());
		assertEquals("bottom-right", NotificationPosition.BOTTOM_RIGHT.cssName());
		assertEquals(NotificationType.INFO, NotificationType.of(new FeedbackMessage(null, "x",
			FeedbackMessage.DEBUG)));
		assertEquals("note-2", Notifications.typeName(" Note 2! "));
		assertEquals("info", Notifications.typeName("2nd"));
		assertEquals("info", Notifications.typeName("Ärger"));
		Notification notification = Notification.error("Body").setTitle("Title");
		assertEquals("error", notification.getType());
		assertEquals("Body", notification.getBody());
		assertEquals("Title", notification.getTitle());
		assertEquals(null, notification.getTimeout());
		assertTrue(notification.isClosable());
		assertEquals(null, notification.getPosition());
		assertEquals(null, notification.setIcon("M1").withoutIcon().getIcon());
		assertEquals(null, notification.getCssClass());
		assertTrue(notification.isEscapeBody());
		assertEquals(Duration.ZERO, new Notifications("n").getErrorTimeout());
	}

	/**
	 * A page with the notifications in a form.
	 */
	public static class FormPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		FormPage()
		{
			Form<Void> form = new Form<>("form");
			add(form);
			form.add(new Notifications("notifications").show(Notification.info("Saved")));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body><form wicket:id=\"form\">" +
				"<div wicket:id=\"notifications\"></div></form></body></html>");
		}
	}

	/**
	 * A page with the notifications, a link, an Ajax link and a feedback panel, hidden.
	 */
	public static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		final Notifications notifications;

		final FeedbackPanel feedback;

		transient Consumer<AjaxRequestTarget> onAjax;

		transient Runnable onClick;

		TestPage(Consumer<TestPage> setUp)
		{
			notifications = newNotifications("notifications");
			add(notifications);
			feedback = new FeedbackPanel("feedback");
			add(feedback.setVisible(false));
			add(new AjaxLink<Void>("ajax")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					onAjax.accept(target);
					target.add(this);
				}
			}.setOutputMarkupId(true));
			add(new Link<Void>("link")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick()
				{
					onClick.run();
				}
			});
			setUp.accept(this);
		}

		Notifications newNotifications(String id)
		{
			return new Notifications(id);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" +
				"<a wicket:id=\"ajax\">Ajax</a><a wicket:id=\"link\">Link</a>" +
				"<div wicket:id=\"feedback\"></div><div wicket:id=\"notifications\"></div>" +
				"</body></html>");
		}
	}
}
