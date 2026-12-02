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
package com.antiliacode.widgets.demo.islands;

import java.io.Serializable;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.list.ListItem;
import org.apache.wicket.markup.html.list.ListView;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptPackageResource;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.demo.BasePage;
import com.antiliacode.widgets.demo.DemoPage;
import com.antiliacode.widgets.demo.Demos;
import com.antiliacode.widgets.demo.Demos.Demo;
import com.antiliacode.widgets.demo.islands.Conversation.Link;
import com.antiliacode.widgets.demo.islands.Conversation.Message;
import com.antiliacode.widgets.demo.islands.Conversation.Via;
import com.antiliacode.widgets.demo.islands.HelpDesk.Topic;
import com.antiliacode.widgets.demo.theme.ThemeEditorPage;
import com.antiliacode.widgets.scrollbar.ScrollbarBehavior;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * A help desk chat in React and one in Svelte, {@link Island}s inside a Wicket page, both answered
 * by Wicket: the page keeps the conversation and its {@link HelpDesk} finds what a question is
 * about. It tries out the three ideas of Wicket Islands that issue #176 proposes for the widgets:
 * <ul>
 * <li>a question is a call whose promise settles once Wicket replaced, in the same Ajax response,
 * both islands, which get the conversation as their props, and the panel of the server;</li>
 * <li>re-rendering the container of the islands keeps them living, with what the user typed, while
 * replacing them by new components, which have new keys, mounts them anew;</li>
 * <li>their props are JSON data in the markup.</li>
 * </ul>
 * The form of the page asks too, from Wicket: the islands get the answer as new props.
 */
public class IslandsPage extends DemoPage
{
	private static final long serialVersionUID = 1L;

	/** The longest question, in characters. */
	public static final int MAXIMUM_LENGTH = 280;

	/** What the user types to see a call fail. */
	public static final String FAIL = "/error";

	/** The type of the React chat, as islands-react.js registers it. */
	public static final String REACT_CHAT = "chat-react";

	/** The type of the Svelte chat, as islands-svelte.js registers it. */
	public static final String SVELTE_CHAT = "chat-svelte";

	/**
	 * The topics of the help desk besides the demos, which come first: "the tree in Svelte" is about
	 * the tree.
	 */
	static final List<String> TOPICS = List.of("islands", "wicket", "react", "svelte", "themes",
		"security", "license", "install", "languages", "help", "hello", "thanks", "time", "count",
		"who");

	/** The sites some topics link to. */
	private static final Map<String, String> SITES = Map.of(
		"islands", "https://github.com/apache/wicket/pull/1834",
		"wicket", "https://wicket.apache.org",
		"license", "https://github.com/reiern70/advanced-widgets",
		"install", "https://central.sonatype.com/artifact/com.antiliacode.widgets/ui-components");

	/** The suggestions the islands offer, by their keys. */
	private static final List<String> SUGGESTIONS = List.of("suggestion.islands",
		"suggestion.datePicker", "suggestion.install", "suggestion.count", "suggestion.password");

	/** The most events the panel of the server lists. */
	private static final int EVENTS = 6;

	private static final ResourceReference REACT_ISLANDS = new Bundle("islands-react.js");

	private static final ResourceReference SVELTE_ISLANDS = new Bundle("islands-svelte.js");

	private static final ResourceReference CSS = new CssResourceReference(IslandsPage.class,
		"IslandsPage.css");

	/**
	 * Something the server did, as its panel lists it.
	 *
	 * @param time
	 *            when
	 * @param who
	 *            where it came from: React, Svelte or Wicket's form
	 * @param what
	 *            what was asked or done
	 * @param outcome
	 *            how it ended
	 * @param question
	 *            whether it was a question, rather than something the page did
	 */
	record Event(LocalTime time, String who, String what, String outcome, boolean question)
		implements Serializable
	{
	}

	private final Conversation conversation = new Conversation();

	private final List<Event> events = new ArrayList<>();

	private final WebMarkupContainer islands;

	private final WebMarkupContainer server;

	private final IModel<String> question = Model.of();

	private String formMessage;

	private transient HelpDesk helpDesk;

	/**
	 * Constructor.
	 */
	public IslandsPage()
	{
		islands = newThemedContainer("islands");
		add(islands);
		islands.add(new Label("containerRendered", () -> format(getString("containerRendered"),
			clock(now()))));
		islands.add(newChat("react", REACT_CHAT, Via.REACT));
		islands.add(newChat("svelte", SVELTE_CHAT, Via.SVELTE));

		server = new WebMarkupContainer("server");
		server.setOutputMarkupId(true);
		add(server);
		server.add(new Label("serverRendered", () -> format(getString("serverRendered"),
			clock(now()))));
		server.add(new Label("count", () -> format(getString("count"), conversation.questions(),
			conversation.questions(Via.REACT), conversation.questions(Via.SVELTE),
			conversation.questions(Via.WICKET))));
		server.add(new WebMarkupContainer("noEvents")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(events.isEmpty());
			}
		});
		server.add(new ListView<>("events", () -> events)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void populateItem(ListItem<Event> item)
			{
				Event event = item.getModelObject();
				item.add(new Label("time", clock(event.time())));
				item.add(new Label("who", event.who()));
				item.add(new Label("what", event.what()).add(AttributeModifier.append("class",
					event.question() ? "islands__event-question" : null)));
				item.add(new Label("outcome", event.outcome()));
			}
		});
		server.add(newForm("form"));
		server.add(new AjaxLink<Void>("rerender")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				log("Wicket", getString("rerender"), getString("rerendered"), false);
				target.add(islands, server);
			}
		}.add(new ButtonBehavior()));
		server.add(new AjaxLink<Void>("replace")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				islands.replace(newChat("react", REACT_CHAT, Via.REACT));
				islands.replace(newChat("svelte", SVELTE_CHAT, Via.SVELTE));
				log("Wicket", getString("replace"), getString("replaced"), false);
				target.add(islands, server);
			}
		}.add(new ButtonBehavior()));
		server.add(new AjaxLink<Void>("clear")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				conversation.clear();
				events.clear();
				target.add(islands, server);
			}
		}.add(new ButtonBehavior()));
	}

	/**
	 * @return a chat island, asking in the name of where it is
	 */
	private Island newChat(String id, String type, Via via)
	{
		return new Island(id, type, () -> props(via))
			.onCall("ask", (payload, target) -> ask(via, payload, target));
	}

	/**
	 * @return the form asking from Wicket: the islands get the answer as props
	 */
	private Form<Void> newForm(String id)
	{
		Form<Void> form = new Form<>(id);
		form.add(new TextField<>("question", question).add(
			AttributeModifier.replace("maxlength", MAXIMUM_LENGTH)));
		form.add(new Label("formMessage", () -> formMessage)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(formMessage != null);
			}
		});
		form.add(new AjaxButton("ask")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onSubmit(AjaxRequestTarget target)
			{
				String text = Strings.defaultIfEmpty(question.getObject(), "");
				formMessage = null;
				try
				{
					answer(Via.WICKET, text, null);
					question.setObject(null);
				}
				catch (IslandCallException e)
				{
					formMessage = String.join(" ", e.getMessages());
					log(who(Via.WICKET), text, format(getString("refused"), e.getKind().id()),
						true);
				}
				target.add(islands.get("react"), islands.get("svelte"), server);
			}
		}.add(new ButtonBehavior(ButtonBehavior.Variant.PRIMARY, ButtonBehavior.Size.MEDIUM)));
		return form;
	}

	/**
	 * Answers the question of an island. Both islands get the conversation as new props, and the
	 * panel of the server what happened, in the response the promise of the call settles after.
	 *
	 * @return the id of the answer, and how many components the response replaces
	 */
	private Object ask(Via via, JSONObject payload, AjaxRequestTarget target)
	{
		String text = payload.optString("question", "");
		String clientId = payload.optString("clientId", null);
		try
		{
			Message answer = answer(via, text, clientId != null && clientId.length() <= 64
				? clientId : null);
			target.add(islands.get("react"), islands.get("svelte"), server);
			return new JSONObject()
				.put("answer", answer.id())
				.put("updated", target.getComponents().size());
		}
		catch (IslandCallException e)
		{
			log(who(via), text, format(getString("refused"), e.getKind().id()), true);
			target.add(server);
			throw e;
		}
	}

	/**
	 * Takes a question into the conversation and answers it.
	 *
	 * @return the answer
	 * @throws IslandCallException
	 *             for a question refused: empty, too long, after a secret, or {@link #FAIL}
	 */
	Message answer(Via via, String text, String clientId)
	{
		String question = text.strip();
		if (question.isEmpty())
		{
			throw new IslandCallException(IslandCallException.Kind.INVALID, getString("blank"));
		}
		if (question.length() > MAXIMUM_LENGTH)
		{
			throw new IslandCallException(IslandCallException.Kind.INVALID,
				format(getString("tooLong"), MAXIMUM_LENGTH));
		}
		if (FAIL.equals(question))
		{
			throw new IslandCallException(IslandCallException.Kind.ERROR,
				getString("failedOnPurpose"));
		}
		if (HelpDesk.mentions(question, keywordsOf("forbidden.keywords")))
		{
			throw new IslandCallException(IslandCallException.Kind.FORBIDDEN,
				getString("forbidden"));
		}
		Message asked = conversation.ask(via, question, clientId, now());
		Reply reply = reply(question);
		log(who(via), question, reply.topic(), true);
		return conversation.answer(asked, reply.text(), reply.link(), reply.code(), now());
	}

	/**
	 * What Wicket answers.
	 *
	 * @param text
	 *            the text
	 * @param topic
	 *            the name of the topic, as the panel of the server shows it
	 * @param link
	 *            a link, {@code null} for none
	 * @param code
	 *            a piece of code, {@code null} for none
	 */
	private record Reply(String text, String topic, Link link, String code)
	{
	}

	private Reply reply(String question)
	{
		Topic topic = helpDesk().topicOf(question).orElse(null);
		if (topic == null)
		{
			List<Demo> demos = demos();
			int first = Math.floorMod(question.hashCode(), demos.size());
			return new Reply(format(getString("fallback"),
				getString(demos.get(first).nameKey()),
				getString(demos.get((first + 1) % demos.size()).nameKey()),
				getString(demos.get((first + 2) % demos.size()).nameKey())),
				getString("noTopic"), null, null);
		}
		if (topic.id().startsWith("demo:"))
		{
			Demo demo = Demos.all().stream()
				.filter(d -> topic.id().equals("demo:" + d.id()))
				.findFirst()
				.orElseThrow();
			String name = getString(demo.nameKey());
			return new Reply(getString(demo.descriptionKey()), name,
				new Link(urlFor(demo.page(), null).toString(),
					format(getString("openDemo"), name), false),
				null);
		}
		String id = topic.id();
		String text = switch (id)
		{
			case "time" -> format(getString("topic.time.answer"),
				now().format(DateTimeFormatter.ofLocalizedTime(FormatStyle.MEDIUM)
					.withLocale(getLocale())));
			case "count" -> format(getString("topic.count.answer"), conversation.questions(),
				conversation.questions(Via.REACT), conversation.questions(Via.SVELTE),
				conversation.questions(Via.WICKET));
			default -> getString("topic." + id + ".answer");
		};
		Link link = null;
		if (SITES.containsKey(id))
		{
			link = new Link(SITES.get(id), getString("topic." + id + ".link"), true);
		}
		else if ("themes".equals(id))
		{
			link = new Link(urlFor(ThemeEditorPage.class, null).toString(),
				format(getString("openDemo"), getString("demo.themeEditor")), false);
		}
		String code = getString("topic." + id + ".code", null, "");
		return new Reply(text, getString("topic." + id), link, code.isEmpty() ? null : code);
	}

	/**
	 * @return the help desk, its topics in every language of the site
	 */
	HelpDesk helpDesk()
	{
		if (helpDesk == null)
		{
			List<Topic> topics = new ArrayList<>();
			for (Demo demo : demos())
			{
				Set<String> keywords = new LinkedHashSet<>();
				for (Locale language : BasePage.LANGUAGES)
				{
					keywords.addAll(HelpDesk.keywordsOfName(stringIn(demo.nameKey(), language)));
					keywords.addAll(HelpDesk.keywords(stringIn("keywords." + demo.id(),
						language)));
				}
				topics.add(new Topic("demo:" + demo.id(), keywords));
			}
			for (String id : TOPICS)
			{
				topics.add(new Topic(id, keywordsOf("topic." + id + ".keywords")));
			}
			helpDesk = new HelpDesk(topics);
		}
		return helpDesk;
	}

	/**
	 * @return the demos the help desk knows, all but this one
	 */
	private static List<Demo> demos()
	{
		return Demos.all().stream()
			.filter(demo -> !demo.page().equals(IslandsPage.class))
			.toList();
	}

	/**
	 * @return the keywords under a key, in every language of the site
	 */
	private Set<String> keywordsOf(String key)
	{
		Set<String> keywords = new LinkedHashSet<>();
		for (Locale language : BasePage.LANGUAGES)
		{
			keywords.addAll(HelpDesk.keywords(stringIn(key, language)));
		}
		return keywords;
	}

	private String stringIn(String key, Locale language)
	{
		return getLocalizer().getString(key, this, null, language, null, "");
	}

	/**
	 * @return the props of a chat island: its texts, the conversation and the suggestions
	 */
	private JSONObject props(Via via)
	{
		JSONObject texts = new JSONObject();
		for (String key : List.of("label", "life", "empty", "you", "wicket", "thinking",
			"question", "placeholder", "ask", "suggestions", "answered"))
		{
			texts.put(key, getString("chat." + key));
		}
		JSONObject errors = new JSONObject();
		for (String kind : List.of("invalid", "forbidden", "expired", "error", "network"))
		{
			errors.put(kind, getString("chat.error." + kind));
		}
		texts.put("errors", errors);
		JSONArray suggestions = new JSONArray();
		SUGGESTIONS.forEach(key -> suggestions.put(getString(key)));
		return new JSONObject()
			.put("framework", via.id())
			.put("texts", texts)
			.put("messages", conversation.toJson(getLocale()))
			.put("suggestions", suggestions)
			.put("maxLength", MAXIMUM_LENGTH)
			.put("names", new JSONObject()
				.put(Via.REACT.id(), who(Via.REACT))
				.put(Via.SVELTE.id(), who(Via.SVELTE))
				.put(Via.WICKET.id(), who(Via.WICKET)));
	}

	private String who(Via via)
	{
		return switch (via)
		{
			case REACT -> "React";
			case SVELTE -> "Svelte";
			case WICKET -> getString("via.wicket");
		};
	}

	private void log(String who, String what, String outcome, boolean question)
	{
		events.add(0, new Event(now(), who, what, outcome, question));
		while (events.size() > EVENTS)
		{
			events.remove(events.size() - 1);
		}
	}

	/**
	 * @return the time of the server, to the second
	 */
	private static LocalTime now()
	{
		return LocalTime.now().truncatedTo(ChronoUnit.SECONDS);
	}

	private String clock(LocalTime time)
	{
		return time.format(DateTimeFormatter.ofLocalizedTime(FormatStyle.MEDIUM)
			.withLocale(getLocale()));
	}

	/**
	 * @return the text with {0}, {1}... replaced by the values
	 */
	static String format(String text, Object... values)
	{
		String formatted = text;
		for (int i = 0; i < values.length; i++)
		{
			formatted = formatted.replace("{" + i + "}", String.valueOf(values[i]));
		}
		return formatted;
	}

	/**
	 * @return the conversation
	 */
	Conversation getConversation()
	{
		return conversation;
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(CssHeaderItem.forReference(ButtonBehavior.CSS));
		response.render(CssHeaderItem.forReference(ScrollbarBehavior.CSS));
		response.render(CssHeaderItem.forReference(CSS));
		response.render(JavaScriptHeaderItem.forReference(REACT_ISLANDS).setDefer(true));
		response.render(JavaScriptHeaderItem.forReference(SVELTE_ISLANDS).setDefer(true));
	}

	/**
	 * A bundle of islands, built from {@code frontend/demo} and minified already: Wicket's own
	 * compressor would take the // in a template literal for a comment.
	 */
	private static final class Bundle extends JavaScriptResourceReference
	{
		private static final long serialVersionUID = 1L;

		Bundle(String name)
		{
			super(IslandsPage.class, name);
		}

		@Override
		public JavaScriptPackageResource getResource()
		{
			JavaScriptPackageResource resource = super.getResource();
			resource.setCompress(false);
			return resource;
		}
	}
}
