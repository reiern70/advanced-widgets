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
import java.util.EnumMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.islands.Island;
import org.apache.wicket.islands.IslandCall;
import org.apache.wicket.islands.IslandTargets;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.list.ListItem;
import org.apache.wicket.markup.html.list.ListView;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.LoadableDetachableModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.model.StringResourceModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.ResourceReference;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.demo.DemoPage;
import com.antiliacode.widgets.demo.datatable.DatabaseLocator;
import com.antiliacode.widgets.demo.datatable.DynamicTableExamplePage;
import com.antiliacode.widgets.demo.datatable.IUsersTableHost;
import com.antiliacode.widgets.demo.datatable.JsonTableApps;
import com.antiliacode.widgets.demo.datatable.JsonUsersTablePanel;
import com.antiliacode.widgets.demo.datatable.User;
import com.antiliacode.widgets.demo.datatable.UserEditPanel;
import com.antiliacode.widgets.demo.datatable.UserFields;
import com.antiliacode.widgets.demo.datatable.UsersDatabase;
import com.antiliacode.widgets.demo.datatable.UsersProvider;
import com.antiliacode.widgets.demo.datatable.UsersTablePanel;
import com.antiliacode.widgets.demo.frameworks.ChoicesResource;
import com.antiliacode.widgets.demo.frameworks.FrameworkTabs;
import com.antiliacode.widgets.demo.islands.Conversation.Via;
import com.antiliacode.widgets.demo.islands.TableProps.Act;
import com.antiliacode.widgets.demo.islands.TableProps.Done;
import com.antiliacode.widgets.demo.islands.TableProps.Save;
import com.antiliacode.widgets.demo.islands.TableProps.Select;
import com.antiliacode.widgets.dropdown.DropdownBehavior;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.JsonRowsResource;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.progress.ProgressBar;
import com.antiliacode.widgets.scrollbar.ScrollbarBehavior;
import com.antiliacode.widgets.table.MovableColumnsBehavior;
import com.antiliacode.widgets.table.ResizableColumnsBehavior;
import com.github.openjson.JSONObject;

/**
 * The JSON based data table in React and in Svelte, each the peer of an {@link Island} of Wicket
 * Islands (apache/wicket#1834) inside a Wicket page.
 * <ul>
 * <li>Their rows come by a page-less call, {@link UsersEndpoints}, outside the lock of the page, in
 * which a table sorted or scrolled would wait for the Ajax requests of the page.</li>
 * <li>Saving and deleting a user are calls of the page, which answers with the panel of the server
 * in the same response, or rejects what is wrong with the fields. Another call opens the form of
 * Wicket, in a dialog of the page.</li>
 * <li>After any change, of an island or of Wicket, the page marks the users as stale: both islands
 * load the rows they show again.</li>
 * <li>The users selected in an island show in the panel of the server.</li>
 * <li>Re-rendering the container of the islands keeps them living, with their page, sort, filter,
 * selection and columns, while replacing them by new components mounts them anew.</li>
 * </ul>
 */
public class JsonTableIslandPage extends DemoPage implements IUsersTableHost
{
	private static final long serialVersionUID = 1L;

	/** Where the page is mounted. */
	public static final String PATH = "jsonTableIsland";

	/** The type of the React table, as build.mjs of frontend/islands names its module. */
	public static final String REACT_TABLE = "table-react";

	/** The type of the Svelte table, as build.mjs of frontend/islands names its module. */
	public static final String SVELTE_TABLE = "table-svelte";

	/** The height of the rows of a table, in pixels. */
	static final int BODY_HEIGHT = 280;

	/** The most users an island tells it has selected. */
	static final int MAXIMUM_SELECTED = JsonRowsResource.MAX_COUNT;

	/** The narrowest the columns get, in pixels: a phone scrolls the tables sideways. */
	private static final Map<String, Integer> MIN_WIDTHS = Map.ofEntries(Map.entry("number", 40),
		Map.entry("actions", 104), Map.entry("id", 48), Map.entry("firstName", 130),
		Map.entry("lastName", 130), Map.entry("bornDate", 100), Map.entry("address", 220),
		Map.entry("phones", 160), Map.entry("homePhone", 120), Map.entry("cellPhone", 120),
		Map.entry("progress", 110), Map.entry("city", 100), Map.entry("country", 110));

	/** The most users the panel of the server names of those selected in an island. */
	private static final int NAMES = 4;

	/** The most events the panel of the server lists. */
	private static final int EVENTS = 6;

	private static final ResourceReference CSS = new CssResourceReference(
		JsonTableIslandPage.class, "JsonTableIslandPage.css");

	/**
	 * Something the server did, as its panel lists it.
	 *
	 * @param time
	 *            when
	 * @param who
	 *            where it came from: React, Svelte or Wicket
	 * @param what
	 *            the call, or what Wicket did
	 * @param outcome
	 *            how it ended
	 */
	record Event(LocalTime time, String who, String what, String outcome) implements Serializable
	{
	}

	/** The ids of the users selected in each island, in the order they were selected. */
	private final EnumMap<Via, List<Long>> selected = new EnumMap<>(Via.class);

	private final List<Event> events = new ArrayList<>();

	private final WebMarkupContainer islands;

	private final WebMarkupContainer server;

	private final JsonUsersTablePanel columns;

	private final Modal dialog;

	/** The id of the user selected last, {@code null} if it was none. */
	private Long shown;

	/**
	 * Constructor.
	 */
	public JsonTableIslandPage()
	{
		// the Wicket grid, never rendered: the islands have its columns, with their templates
		columns = new JsonUsersTablePanel("columns", this);
		columns.setVisible(false);
		add(columns);

		islands = newThemedContainer("islands");
		add(islands);
		islands.add(new Label("containerRendered",
			() -> IslandsPage.format(getString("containerRendered"), clock(now()))));
		islands.add(newTable("react", REACT_TABLE, Via.REACT));
		islands.add(newTable("svelte", SVELTE_TABLE, Via.SVELTE));

		server = new WebMarkupContainer("server");
		server.setOutputMarkupId(true);
		add(server);
		server.add(new Label("serverRendered",
			() -> IslandsPage.format(getString("serverRendered"), clock(now()))));
		server.add(new Label("selectedReact", () -> selection(Via.REACT)));
		server.add(new Label("selectedSvelte", () -> selection(Via.SVELTE)));
		server.add(newDetails("details"));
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
				item.add(new Label("what", event.what()));
				item.add(new Label("outcome", event.outcome()));
			}
		});
		server.add(new AjaxLink<Void>("newUser")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				showForm(new User(), target);
			}
		}.add(new ButtonBehavior(ButtonBehavior.Variant.PRIMARY, ButtonBehavior.Size.MEDIUM)));
		server.add(new AjaxLink<Void>("rerender")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				log(getString("via.wicket"), getString("rerender"), getString("rerendered"));
				target.add(islands, server);
			}
		}.add(new ButtonBehavior()));
		server.add(new AjaxLink<Void>("replace")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				islands.replace(newTable("react", REACT_TABLE, Via.REACT));
				islands.replace(newTable("svelte", SVELTE_TABLE, Via.SVELTE));
				// a new island has nothing selected
				selected.clear();
				shown = null;
				log(getString("via.wicket"), getString("replace"), getString("replaced"));
				target.add(islands, server);
			}
		}.add(new ButtonBehavior()));

		dialog = new Modal("dialog");
		add(dialog);
	}

	/**
	 * @return a table island, acting in the name of where it is
	 */
	private Island<TableProps> newTable(String id, String type, Via via)
	{
		return new Island<>(id, type, this::props)
			.usePageless(UsersEndpoints.ROWS)
			.usePageless(UsersEndpoints.USERS)
			.usePageless(UsersEndpoints.EXISTING)
			.onCall("select", Select.class, (select, call) -> select(via, select, call))
			.onCall("save", Save.class, Done.class, (save, call) -> save(via, save, call))
			.onCall("delete", Act.class, Done.class, (act, call) -> delete(via, act, call))
			.onCall("edit", Act.class, Done.class, (act, call) -> edit(via, act, call));
	}

	/**
	 * @return the user selected last, shown by Wicket, with a button opening the form of Wicket
	 */
	private WebMarkupContainer newDetails(String id)
	{
		IModel<User> user = LoadableDetachableModel.of(() -> find(shown));
		WebMarkupContainer details = new WebMarkupContainer(id, user)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(user.getObject() != null);
			}
		};
		details.add(new Label("name", user.map(JsonTableIslandPage::name)));
		details.add(new Label("born", user.map(User::getBorn)));
		details.add(new Label("address", user.map(shown -> String.join(", ", shown.getAddress(),
			shown.getCity(), shown.getCountryName()))));
		details.add(new Label("homePhone", user.map(User::getHomePhone)));
		details.add(new Label("cellPhone", user.map(User::getCellPhone)));
		details.add(new AjaxLink<>("edit", user)
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				User edited = getModelObject();
				if (edited != null)
				{
					showForm(edited, target);
				}
			}
		}.add(new ButtonBehavior()));
		return details;
	}

	/**
	 * Takes which users are selected in an island, those there are, and shows the one selected last.
	 */
	private void select(Via via, Select select, IslandCall call)
	{
		List<String> keys = select.keys();
		if (keys == null || keys.size() > MAXIMUM_SELECTED)
		{
			throw call.reject(IslandsPage.format(getString("call.tooMany"), MAXIMUM_SELECTED));
		}
		List<Long> ids = new ArrayList<>(keys.stream()
			.map(JsonTableIslandPage::find)
			.filter(Objects::nonNull)
			.map(User::getId)
			.distinct()
			.toList());
		selected.put(via, ids);
		shown = ids.isEmpty() ? null : ids.get(ids.size() - 1);
		call.getTarget().add(server);
	}

	/**
	 * Saves a user, new or not. What is wrong with its fields rejects the call, in the language of
	 * the page: the form of the island shows it.
	 */
	private Done save(Via via, Save save, IslandCall call)
	{
		call.getTarget().add(server);
		List<String> wrong = save.user() == null ? List.of(getString("call.noFields"))
			: save.user().wrong().stream().map(this::message).toList();
		if (wrong.isEmpty() == false)
		{
			log(who(via), "save", IslandsPage.format(getString("log.rejected"), wrong.size()));
			throw call.reject(wrong.toArray(String[]::new));
		}
		User user;
		if (save.key() == null)
		{
			try
			{
				user = save.user().create();
			}
			catch (IllegalStateException full)
			{
				throw call.reject(IslandsPage.format(getString("call.full"), UsersDatabase.MAX_USERS));
			}
		}
		else
		{
			user = save.user().change(existing(save.key(), call).getId());
		}
		log(who(via), "save", told("log.saved", user));
		call.invalidate(UsersEndpoints.USERS);
		return done(user);
	}

	private Done delete(Via via, Act act, IslandCall call)
	{
		call.getTarget().add(server);
		User user = existing(act.key(), call);
		DatabaseLocator.getOwnDatabase().delete(user);
		selected.values().forEach(ids -> ids.remove(user.getId()));
		log(who(via), "delete", told("log.deleted", user));
		call.invalidate(UsersEndpoints.USERS);
		return done(user);
	}

	/**
	 * Opens the form of Wicket for a user of an island.
	 */
	private Done edit(Via via, Act act, IslandCall call)
	{
		call.getTarget().add(server);
		User user = existing(act.key(), call);
		log(who(via), "edit", told("log.opened", user));
		showForm(user, call.getTarget());
		return done(user);
	}

	/**
	 * Shows the form of a user, Wicket's, in the dialog of the page. Once saved, the islands are told
	 * that the users changed.
	 */
	private void showForm(User user, AjaxRequestTarget target)
	{
		IModel<String> title = user.getId() == null ? new ResourceModel("form.newUser")
			: new StringResourceModel("form.editUser", this, Model.of(user));
		dialog.open(title, new UserEditPanel(Modal.BODY_ID, user)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onSaved(User saved, AjaxRequestTarget target)
			{
				savedInWicket(saved, target);
			}

			@Override
			protected void onCancel(AjaxRequestTarget target)
			{
				dialog.close(target);
			}
		}, target);
	}

	/**
	 * A method of the page, as the form is no longer in the page once its dialog is closed, and
	 * finds no texts of it.
	 */
	private void savedInWicket(User saved, AjaxRequestTarget target)
	{
		dialog.close(target);
		log(getString("via.wicket"), getString("log.form"), told("log.saved", saved));
		target.add(server);
		IslandTargets.invalidate(target, UsersEndpoints.USERS);
	}

	/**
	 * @return the user an island acts on
	 */
	private User existing(String key, IslandCall call)
	{
		User user = find(key);
		if (user == null)
		{
			// the island shows a user that is gone
			call.invalidate(UsersEndpoints.USERS);
			throw call.reject(getString("call.userGone"));
		}
		return user;
	}

	private static User find(String key)
	{
		return find(key != null ? new UsersProvider().parseKey(key) : null);
	}

	private static User find(Long id)
	{
		return id != null ? new UsersProvider().findByKey(id) : null;
	}

	private static Done done(User user)
	{
		return new Done(new UsersProvider().formatKey(user.getId()), user.getFirstName(),
			user.getLastName());
	}

	private static String name(User user)
	{
		return user.getFirstName() + " " + user.getLastName();
	}

	private String told(String key, User user)
	{
		return IslandsPage.format(getString(key), name(user));
	}

	/**
	 * @return what is wrong with a field of a user, as Wicket's validators tell it
	 */
	private String message(UserFields.Wrong wrong)
	{
		String label = JsonTableApps.texts(this).getString(wrong.field());
		return switch (wrong.problem())
		{
			case REQUIRED -> getString("Required", Model.ofMap(Map.of("label", label)));
			case TOO_LONG -> IslandsPage.format(getString("call.tooLong"), label,
				UserFields.MAX_LENGTH);
			case UNKNOWN_COUNTRY -> getString("call.unknownCountry");
		};
	}

	/**
	 * @return which users are selected in an island, the first of them by name
	 */
	private String selection(Via via)
	{
		List<User> users = selected.getOrDefault(via, List.of()).stream()
			.map(JsonTableIslandPage::find)
			.filter(Objects::nonNull)
			.toList();
		if (users.isEmpty())
		{
			return getString("selection.none");
		}
		String names = users.stream().limit(NAMES).map(JsonTableIslandPage::name)
			.collect(Collectors.joining(", "));
		return IslandsPage.format(getString("selection.some"), users.size(),
			users.size() > NAMES ? names + "…" : names);
	}

	/**
	 * @return the props of the table islands: the texts, the columns and the sizes
	 */
	private TableProps props()
	{
		Map<String, Object> texts = new LinkedHashMap<>(plain(JsonTableApps.texts(this)));
		for (String key : List.of("label", "life", "summary", "editInWicket"))
		{
			texts.put(key, getString("table." + key));
		}
		Map<String, String> errors = new LinkedHashMap<>();
		for (String kind : List.of("invalid", "forbidden", "expired", "error", "network"))
		{
			errors.put(kind, getString("table.error." + kind));
		}
		texts.put("errors", errors);
		return new TableProps(texts, JsonTableApps.columns(columns.getTable()).stream()
			.map(column -> column.withMinWidth(MIN_WIDTHS.get(column.id())))
			.toList(),
			FrameworkTabs.urlOf(this, ChoicesResource.REFERENCE), UsersTablePanel.ROWS_PER_PAGE,
			List.of(25, 50, 100, 500), new TableProps.BodyHeight(BODY_HEIGHT, "px"));
	}

	/**
	 * @return the values of the JSON, texts and objects of texts, as maps
	 */
	private static Map<String, Object> plain(JSONObject json)
	{
		Map<String, Object> map = new LinkedHashMap<>();
		for (String key : json.keySet())
		{
			Object value = json.get(key);
			map.put(key, value instanceof JSONObject object ? plain(object) : value);
		}
		return map;
	}

	private String who(Via via)
	{
		return via == Via.REACT ? "React" : "Svelte";
	}

	private void log(String who, String what, String outcome)
	{
		events.add(0, new Event(now(), who, what, outcome));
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
	 * @return the ids of the users selected in an island
	 */
	List<Long> getSelected(Via via)
	{
		return selected.getOrDefault(via, List.of());
	}

	@Override
	public User getSelected()
	{
		return find(shown);
	}

	/**
	 * Does nothing: the Wicket grid is never shown.
	 */
	@Override
	public void select(User user, AjaxRequestTarget target)
	{
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		// the styles of the components the islands are made of
		response.render(CssHeaderItem.forReference(ButtonBehavior.CSS));
		response.render(CssHeaderItem.forReference(ScrollbarBehavior.CSS));
		response.render(CssHeaderItem.forReference(DropdownBehavior.CSS));
		response.render(CssHeaderItem.forReference(Modal.CSS));
		response.render(CssHeaderItem.forReference(ProgressBar.CSS));
		response.render(CssHeaderItem.forReference(ResizableColumnsBehavior.CSS));
		response.render(CssHeaderItem.forReference(MovableColumnsBehavior.CSS));
		response.render(CssHeaderItem.forReference(new CssResourceReference(
			BaseDynamicDataTable.class, "ant-data-table.css")));
		// the form of a user and the filter, as the pages of the grids style them
		response.render(CssHeaderItem.forReference(new CssResourceReference(
			DynamicTableExamplePage.class, "DynamicTableExamplePage.css")));
		response.render(CssHeaderItem.forReference(new CssResourceReference(IslandsPage.class,
			"IslandsPage.css")));
		response.render(CssHeaderItem.forReference(CSS));
	}
}
