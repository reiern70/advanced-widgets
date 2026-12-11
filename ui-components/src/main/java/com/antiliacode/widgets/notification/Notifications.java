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

import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.event.IEvent;
import org.apache.wicket.feedback.FeedbackCollector;
import org.apache.wicket.feedback.FeedbackMessage;
import org.apache.wicket.feedback.IFeedback;
import org.apache.wicket.feedback.IFeedbackMessageFilter;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.MarkupStream;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.panel.FeedbackPanel;
import org.apache.wicket.markup.html.panel.IMarkupSourcingStrategy;
import org.apache.wicket.markup.html.panel.PanelMarkupSourcingStrategy;
import org.apache.wicket.markup.repeater.RepeatingView;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.resource.CoreLibrariesContributor;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;
import org.apache.wicket.util.visit.IVisit;

import com.antiliacode.widgets.ScriptJson;
import com.github.openjson.JSONObject;

import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookAspect;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;

/**
 * Notifications, as toasts: short messages stacked in a corner of the browser window, or in the
 * middle of one of its edges: the component's {@link #setPosition(NotificationPosition) position},
 * or a notification's {@link Notification#setPosition(NotificationPosition) own}. The component writes the markup of the notifications' contract
 * of {@code @antilia/rendered} ({@code contract/notifications.json}), every notification it shows
 * included, and {@link #JS} runs that package's module on it, as Bails does. Each one has a
 * header, with the icon of its type, a title and a button closing it, and a body; it stays until
 * the user closes it, or goes after a timeout, which a bar along its bottom counts down and which
 * waits while the pointer is over it or the focus in it.
 *
 * <pre>
 * Notifications notifications = new Notifications("notifications");
 * add(notifications);
 * ...
 * notifications.show(Notification.success("The user was saved.").setTitle("Saved"));
 * </pre>
 *
 * {@link #show(Notification)} shows a notification via Ajax in an Ajax request, otherwise when the
 * page renders next: the component writes it into the stack of the notifications arriving, which
 * the module moves into the stack shown; {@link SessionNotifications#show(Notification)} shows one wherever the session
 * renders notifications next, also after a redirect. The feedback messages of the page and of the
 * session, as a {@link FeedbackPanel} shows them, become notifications too, unless
 * {@link #setShowFeedback(boolean) told otherwise}: errors, warnings, successes and the others as
 * information, titled by their type; a {@link #setFeedbackFilter(IFeedbackMessageFilter) filter}
 * may choose them, and those a {@link FeedbackPanel} of the page shows, of a form in a dialog for
 * example, stay there. Errors stay until the user closes them, unless
 * {@link #setErrorTimeout(Duration) told otherwise}. Put the component in the page's theme, as one
 * of the body for example: the notifications are in the colors of the
 * {@link com.antiliacode.widgets.theme.Theme theme} it is in.
 * Its tag is a {@code div}, which holds the element of the notifications.
 * <p>
 * <strong>Escaping:</strong> the feedback messages are text while the component
 * {@link #setEscapeModelStrings(boolean) escapes its model strings}, as by default. Turned off,
 * every feedback message becomes markup, also those that hold what the user typed, the messages of
 * validators for example, which then put the user's input into the page as HTML. Keep it on, and
 * show the page's own markup in a notification of its own,
 * {@link Notification#setEscapeBody(boolean)}, or override
 * {@link #newNotification(FeedbackMessage)}. A {@link FeedbackPanel} does the same.
 *
 * @since 11.0.0
 */
public class Notifications extends WebMarkupContainer implements IFeedback
{
	private static final long serialVersionUID = 1L;

	/** The script of the notifications: {@code @antilia/rendered}'s module, through Wicket's Ajax. */
	public static final ResourceReference JS = new JavaScriptResourceReference(Notifications.class,
		"antilia-notifications.js");

	/** The style sheet of the notifications. */
	public static final ResourceReference CSS = new CssResourceReference(Notifications.class,
		"antilia-notifications.css");

	/** The CSS class of the element of the notifications. */
	public static final String CSS_CLASS = "antilia-notifications";

	/** The topic of the call closing every notification, which the module registers. */
	static final String CLOSE_ALL_CALL = "/antilia/call/antilia.notifications.close-all";

	/** The types whose icons the notifications have, paths of SVGs of 24 by 24 (Material Icons). */
	private static final Map<String, String> ICONS = Map.of(
		"success", "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 " +
			"1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z",
		"error", "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-" +
			"4h-2V7h2v6z",
		"warning", "M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z",
		"info", "M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-6h2v6zm0-" +
			"8h-2V7h2v2z");

	/** How long notifications stay by default. */
	public static final Duration DEFAULT_TIMEOUT = Duration.ofSeconds(5);

	private NotificationPosition position = NotificationPosition.TOP_RIGHT;

	private Duration timeout = DEFAULT_TIMEOUT;

	private Duration errorTimeout = Duration.ZERO;

	private int max = 5;

	private boolean pauseOnHover = true;

	private boolean showFeedback = true;

	private IFeedbackMessageFilter feedbackFilter;

	/** The notifications shown when the component renders next. */
	private final List<Notification> pending = new ArrayList<>();

	/** The number of the last notification written, for its id. */
	private int written;

	/** The stack of the notifications arriving, which an Ajax answer writes anew. */
	private final WebMarkupContainer incoming;

	/**
	 * @param id
	 *            the component id
	 */
	public Notifications(String id)
	{
		super(id);
		setOutputMarkupId(true);
		WebMarkupContainer host = new WebMarkupContainer("host")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.NOTIFICATIONS);
				tag.put("data-antilia-notifications", position.cssName());
				tag.put("data-max", max);
				tag.put("data-pause-on-hover", String.valueOf(pauseOnHover));
			}
		};
		add(host);
		// a live stack for each place, the component's own first
		RepeatingView live = new RepeatingView("live");
		for (int at = 0; at < NotificationPosition.values().length; at++)
		{
			live.add(new Stack(live.newChildId(), at)
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onComponentTag(ComponentTag tag)
				{
					super.onComponentTag(tag);
					tag.put("aria-live", "polite");
					tag.put("aria-relevant", "additions");
					tag.put("data-antilia-notifications-live", place().cssName());
				}
			});
		}
		host.add(live);
		WebMarkupContainer form = new WebMarkupContainer("form")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				// for a page without script, whose button closing a notification posts it; a form
				// can't be in another
				if (findParent(Form.class) == null)
				{
					tag.put("method", "post");
				}
				else
				{
					tag.setName("div");
				}
			}
		};
		host.add(form);
		incoming = new Stack("incoming", 0)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				tag.put("data-antilia-notifications-incoming", "");
			}

			@Override
			public void onComponentTagBody(MarkupStream markupStream, ComponentTag openTag)
			{
				replaceComponentTagBody(markupStream, openTag, writeIncoming());
			}
		};
		form.add(incoming.setOutputMarkupId(true));
		for (NotificationType type : NotificationType.values())
		{
			host.add(new Template(type));
		}
	}

	@Override
	protected IMarkupSourcingStrategy newMarkupSourcingStrategy()
	{
		return PanelMarkupSourcingStrategy.get(false);
	}

	/**
	 * Shows a notification: via Ajax in an Ajax request, otherwise when the component renders
	 * next.
	 *
	 * @param notification
	 *            the notification
	 * @return {@code this}
	 */
	public Notifications show(Notification notification)
	{
		Args.notNull(notification, "notification");
		pending.add(notification);
		AjaxRequestTarget target = RequestCycle.get().find(AjaxRequestTarget.class).orElse(null);
		if (target != null && isRendered())
		{
			target.add(incoming);
		}
		return this;
	}

	/**
	 * Closes every notification shown, via Ajax in an Ajax request; the notifications that were
	 * to be shown when the component renders next are not.
	 *
	 * @return {@code this}
	 */
	public Notifications closeAll()
	{
		pending.clear();
		// before the answer writes the notifications it shows
		RequestCycle.get().find(AjaxRequestTarget.class).ifPresent(target -> target.prependJavaScript(
			"Wicket.Event.publish(" + ScriptJson.quote(CLOSE_ALL_CALL) + ", " +
				ScriptJson.of(new JSONObject()) + ");"));
		return this;
	}

	/**
	 * @return whether the component was rendered in the page, so that the browser has its
	 *         notifications
	 */
	private boolean isRendered()
	{
		return findPage() != null && isVisibleInHierarchy();
	}

	/**
	 * @return the notifications to be shown when the component renders next
	 */
	public List<Notification> getPending()
	{
		return List.copyOf(pending);
	}

	/**
	 * @return where notifications go, unless one says otherwise
	 */
	public NotificationPosition getPosition()
	{
		return position;
	}

	/**
	 * @param position
	 *            where notifications go, unless one says otherwise; {@link NotificationPosition#TOP_RIGHT}
	 *            by default
	 * @return {@code this}
	 */
	public Notifications setPosition(NotificationPosition position)
	{
		this.position = Args.notNull(position, "position");
		return this;
	}

	/**
	 * @return how long notifications stay, unless one says otherwise; {@link Duration#ZERO} keeps
	 *         them until the user closes them
	 */
	public Duration getTimeout()
	{
		return timeout;
	}

	/**
	 * @param timeout
	 *            how long notifications stay, unless one says otherwise, {@link #DEFAULT_TIMEOUT}
	 *            by default; {@link Duration#ZERO} keeps them until the user closes them
	 * @return {@code this}
	 */
	public Notifications setTimeout(Duration timeout)
	{
		Args.notNull(timeout, "timeout");
		Args.isFalse(timeout.isNegative(), "The timeout must not be negative");
		this.timeout = timeout;
		return this;
	}

	/**
	 * @return how long errors stay, unless one says otherwise; {@link Duration#ZERO} keeps them
	 *         until the user closes them
	 */
	public Duration getErrorTimeout()
	{
		return errorTimeout;
	}

	/**
	 * @param errorTimeout
	 *            how long errors stay, unless one says otherwise; {@link Duration#ZERO}, the
	 *            default, keeps them until the user closes them
	 * @return {@code this}
	 */
	public Notifications setErrorTimeout(Duration errorTimeout)
	{
		Args.notNull(errorTimeout, "errorTimeout");
		Args.isFalse(errorTimeout.isNegative(), "The error timeout must not be negative");
		this.errorTimeout = errorTimeout;
		return this;
	}

	/**
	 * @return how many notifications a stack shows at most
	 */
	public int getMax()
	{
		return max;
	}

	/**
	 * @param max
	 *            how many notifications a stack shows at most, 5 by default; the oldest go first
	 * @return {@code this}
	 */
	public Notifications setMax(int max)
	{
		this.max = Args.withinRange(1, Integer.MAX_VALUE, max, "max");
		return this;
	}

	/**
	 * @return whether the countdown waits while the pointer is over a notification
	 */
	public boolean isPauseOnHover()
	{
		return pauseOnHover;
	}

	/**
	 * @param pauseOnHover
	 *            whether the countdown waits while the pointer is over a notification, as it does
	 *            by default; it always waits while the focus is in one
	 * @return {@code this}
	 */
	public Notifications setPauseOnHover(boolean pauseOnHover)
	{
		this.pauseOnHover = pauseOnHover;
		return this;
	}

	/**
	 * @return whether the feedback messages of the page and of the session become notifications
	 */
	public boolean isShowFeedback()
	{
		return showFeedback;
	}

	/**
	 * @param showFeedback
	 *            whether the feedback messages of the page and of the session become
	 *            notifications, as they do by default
	 * @return {@code this}
	 */
	public Notifications setShowFeedback(boolean showFeedback)
	{
		this.showFeedback = showFeedback;
		return this;
	}

	/**
	 * @return the filter choosing the feedback messages that become notifications, if any
	 */
	public IFeedbackMessageFilter getFeedbackFilter()
	{
		return feedbackFilter;
	}

	/**
	 * @param feedbackFilter
	 *            the filter choosing the feedback messages that become notifications;
	 *            {@code null}, the default, for all of them
	 * @return {@code this}
	 */
	public Notifications setFeedbackFilter(IFeedbackMessageFilter feedbackFilter)
	{
		this.feedbackFilter = feedbackFilter;
		return this;
	}

	/**
	 * Makes the notification showing a feedback message: of its {@link NotificationType type},
	 * titled by it, its text the message's, markup when the component does not
	 * {@link #setEscapeModelStrings(boolean) escape its model strings}. Override it to give some
	 * another timeout, for example.
	 * <p>
	 * <strong>Warning:</strong> with escaping off, every feedback message is markup, also one that
	 * holds what the user typed, as the message of a validator may, which then goes into the page
	 * as HTML. Escape the body of the messages that can hold input, or keep escaping on.
	 *
	 * @param message
	 *            the feedback message
	 * @return the notification, {@code null} for none
	 */
	protected Notification newNotification(FeedbackMessage message)
	{
		NotificationType type = NotificationType.of(message);
		return Notification.of(type, String.valueOf(message.getMessage()))
			.setTitle(getString("Notifications." + type.cssName()))
			.setEscapeBody(getEscapeModelStrings());
	}

	/**
	 * @return the feedback messages that become notifications and were not shown yet, marked
	 *         shown
	 */
	private List<Notification> collectFeedback()
	{
		List<Notification> notifications = new ArrayList<>();
		if (!showFeedback)
		{
			return notifications;
		}
		List<FeedbackMessage> messages = new FeedbackCollector(getPage(), true).collect(message ->
			!message.isRendered() && (feedbackFilter == null || feedbackFilter.accept(message)) &&
			!isShownElsewhere(message));
		for (FeedbackMessage message : messages)
		{
			message.markRendered();
			Notification notification = newNotification(message);
			if (notification != null)
			{
				notifications.add(notification);
			}
		}
		return notifications;
	}

	/**
	 * Tells whether a feedback message is shown by a {@link FeedbackPanel} of the page, such as
	 * one of a form in a dialog, so that it does not become a notification too: a panel that is
	 * visible, accepts the message and renders, in an Ajax request because it or one of its
	 * parents was added to the request.
	 *
	 * @param message
	 *            the feedback message
	 * @return whether another component of the page shows the message
	 */
	protected boolean isShownElsewhere(FeedbackMessage message)
	{
		AjaxRequestTarget target = RequestCycle.get().find(AjaxRequestTarget.class).orElse(null);
		Boolean shown = getPage().visitChildren(FeedbackPanel.class,
			(FeedbackPanel panel, IVisit<Boolean> visit) -> {
				if (panel.isVisibleInHierarchy() &&
					(panel.getFilter() == null || panel.getFilter().accept(message)) &&
					(target == null || isUpdated(panel, target)))
				{
					visit.stop(true);
				}
			});
		return Boolean.TRUE.equals(shown);
	}

	/**
	 * @return whether a component renders in an Ajax request: it or one of its parents was added
	 */
	private static boolean isUpdated(Component component, AjaxRequestTarget target)
	{
		Collection<? extends Component> updated = target.getComponents();
		for (Component each = component; each != null; each = each.getParent())
		{
			if (updated.contains(each))
			{
				return true;
			}
		}
		return false;
	}

	/**
	 * Shows the notifications of the session and the feedback messages of an Ajax request as
	 * notifications, which the page broadcasts once the request was handled.
	 */
	@Override
	public void onEvent(IEvent<?> event)
	{
		super.onEvent(event);
		if (event.getPayload() instanceof AjaxRequestTarget target && isRendered())
		{
			List<Notification> notifications = new ArrayList<>(SessionNotifications.take());
			notifications.addAll(collectFeedback());
			if (notifications.isEmpty() == false)
			{
				pending.addAll(notifications);
				target.add(incoming);
			}
		}
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		checkComponentTag(tag, "div");
		super.onComponentTag(tag);
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		renderHeadItems(response);
	}

	/**
	 * @return the notifications arriving, written: those to be shown, of the session and of the
	 *         feedback messages, which are then shown; the newest, as many as a stack shows, the
	 *         newest first at the top and last at the bottom
	 */
	private String writeIncoming()
	{
		List<Notification> notifications = new ArrayList<>(pending);
		pending.clear();
		notifications.addAll(SessionNotifications.take());
		notifications.addAll(collectFeedback());
		ILook look = Looks.of(this);
		List<String> markup = new ArrayList<>();
		for (Notification notification : notifications.subList(Math.max(0,
			notifications.size() - max), notifications.size()))
		{
			written++;
			markup.add(write(look, notification, getMarkupId() + "~" + written));
		}
		if (position.cssName().startsWith("top"))
		{
			Collections.reverse(markup);
		}
		return String.join("", markup);
	}

	/**
	 * @param type
	 *            a type of notification, any text
	 * @return the type as the contract names it: lower case, its runs of other characters than
	 *         letters, digits and hyphens a hyphen, none at its end; {@code info} when it starts
	 *         with no letter
	 */
	static String typeName(String type)
	{
		String name = type.trim().toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9-]+", "-")
			.replaceAll("-+$", "");
		return name.matches("[a-z][a-z0-9-]*") ? name : "info";
	}

	/**
	 * @param type
	 *            the name of a type
	 * @return the part of the looks coloring the type, {@code null} for a type with none
	 */
	private static LookPart colorOf(String type)
	{
		for (LookPart part : LookPart.values())
		{
			if (part.getAspect() == LookAspect.COLOR &&
				part.name().equals("NOTIFICATION_" + type.toUpperCase(Locale.ROOT).replace('-', '_')))
			{
				return part;
			}
		}
		return null;
	}

	/**
	 * @param type
	 *            the name of a type
	 * @return how long a notification of the type stays, unless it says otherwise
	 */
	private Duration timeoutOf(String type)
	{
		return NotificationType.ERROR.cssName().equals(type) ? errorTimeout : timeout;
	}

	/**
	 * Writes a notification as the contract has it: shown when {@code id} is given, in the stack
	 * of those arriving; else the template of its type.
	 *
	 * @param look
	 *            the look the notifications are in
	 * @param notification
	 *            the notification
	 * @param id
	 *            its id; {@code null} for a template
	 * @return its markup
	 */
	private String write(ILook look, Notification notification, String id)
	{
		String type = typeName(notification.getType());
		LookPart color = colorOf(type);
		LinkedHashSet<String> classes = new LinkedHashSet<>(
			Arrays.asList(look.getPartClasses(LookPart.NOTIFICATION, color).split("\\s+")));
		if (color == null)
		{
			classes.add("antilia-notification-" + type);
		}
		if (Strings.isEmpty(notification.getCssClass()) == false)
		{
			classes.addAll(Arrays.asList(notification.getCssClass().trim().split("\\s+")));
		}
		boolean urgent = type.equals("error") || type.equals("warning");
		Duration stays = notification.getTimeout() != null ? notification.getTimeout()
			: timeoutOf(type);
		StringBuilder markup = new StringBuilder("<div class=\"")
			.append(escape(String.join(" ", classes)))
			.append('"');
		if (id != null)
		{
			markup.append(" id=\"").append(escape(id)).append("\" aria-labelledby=\"")
				.append(escape(id)).append("-title\"");
		}
		markup.append(" role=\"").append(urgent ? "alert" : "status")
			.append("\" aria-atomic=\"true\" data-type=\"").append(type)
			.append("\" data-timeout=\"").append(stays.toMillis()).append('"');
		if (notification.getPosition() != null)
		{
			markup.append(" data-position=\"").append(notification.getPosition().cssName()).append('"');
		}
		markup.append("><div class=\"")
			.append(escape(look.getPartClasses(LookPart.NOTIFICATION_HEADER))).append("\">");
		String icon = notification.isWithoutIcon() ? null
			: notification.getIcon() != null ? notification.getIcon() : ICONS.get(type);
		if (icon != null)
		{
			markup.append("<svg class=\"")
				.append(escape(look.getPartClasses(LookPart.NOTIFICATION_ICON)))
				.append("\" viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\">")
				.append("<path d=\"").append(escape(icon)).append("\"></path></svg>");
		}
		markup.append("<span class=\"")
			.append(escape(look.getPartClasses(LookPart.NOTIFICATION_TITLE))).append('"');
		if (id != null)
		{
			markup.append(" id=\"").append(escape(id)).append("-title\"");
		}
		markup.append('>').append(escape(notification.getTitle())).append("</span>");
		if (notification.isClosable())
		{
			String close = escape(getString("Notifications.close"));
			// a written one posts the stack's form without script; in a form of the page it would
			// post that form, so it waits for the script there
			markup.append("<button type=\"")
				.append(id == null || findParent(Form.class) != null ? "button" : "submit")
				.append("\" class=\"")
				.append(escape(look.getPartClasses(LookPart.NOTIFICATION_CLOSE)))
				.append("\" title=\"").append(close).append("\" aria-label=\"").append(close)
				.append("\">×</button>");
		}
		markup.append("</div>");
		String body = notification.getBody();
		if (id == null || Strings.isEmpty(body) == false)
		{
			markup.append("<div class=\"")
				.append(escape(look.getPartClasses(LookPart.NOTIFICATION_BODY))).append("\">")
				.append(notification.isEscapeBody() ? escape(body) : Strings.defaultIfEmpty(body, ""))
				.append("</div>");
		}
		return markup.append("<div class=\"")
			.append(escape(look.getPartClasses(LookPart.NOTIFICATION_COUNTDOWN)))
			.append("\" hidden=\"\"></div></div>").toString();
	}

	/** @return the text escaped for markup, nothing for {@code null} */
	private static String escape(String text)
	{
		return text == null ? "" : Strings.escapeMarkup(text).toString();
	}

	/**
	 * @return the places of the stacks, the component's own first, then the others in their order
	 */
	private List<NotificationPosition> places()
	{
		List<NotificationPosition> places = new ArrayList<>(Arrays.asList(NotificationPosition.values()));
		places.remove(position);
		places.add(0, position);
		return places;
	}

	/**
	 * A stack of notifications, in a corner or at an edge of the window.
	 */
	private class Stack extends WebMarkupContainer
	{
		private static final long serialVersionUID = 1L;

		/** Its place among {@link #places()}. */
		private final int at;

		Stack(String id, int at)
		{
			super(id);
			this.at = at;
		}

		/** @return where it stacks its notifications */
		NotificationPosition place()
		{
			return places().get(at);
		}

		@Override
		protected void onComponentTag(ComponentTag tag)
		{
			super.onComponentTag(tag);
			Looks.addClasses(tag, Looks.of(this), LookPart.NOTIFICATION_STACK);
			tag.append("class", "antilia-notifications-stack-" + place().cssName(), " ");
			tag.put("aria-label", getString("Notifications.label"));
		}
	}

	/**
	 * The template of the notifications of a type that the answers' calls show.
	 */
	private class Template extends WebMarkupContainer
	{
		private static final long serialVersionUID = 1L;

		private final NotificationType type;

		Template(NotificationType type)
		{
			super(type.cssName());
			this.type = type;
		}

		@Override
		protected void onComponentTag(ComponentTag tag)
		{
			super.onComponentTag(tag);
			tag.put("data-antilia-notification", type.cssName());
		}

		@Override
		public void onComponentTagBody(MarkupStream markupStream, ComponentTag openTag)
		{
			replaceComponentTagBody(markupStream, openTag, write(Looks.of(this),
				Notification.of(type, null).setTitle(getString("Notifications." + type.cssName())),
				null));
		}
	}

	/**
	 * Renders what the notifications need in the browser: {@link #JS} and {@link #CSS}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		CoreLibrariesContributor.contribute(Application.get(), response);
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
	}
}
