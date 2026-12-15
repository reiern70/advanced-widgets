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
package com.antiliacode.widgets.dynamicdatatable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.Serializable;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import org.apache.wicket.Application;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.behavior.AbstractAjaxBehavior;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.protocol.ws.WebSocketSettings;
import org.apache.wicket.protocol.ws.api.IWebSocketConnection;
import org.apache.wicket.protocol.ws.api.registry.PageIdKey;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.CallbackUrls;
import com.antiliacode.widgets.progress.ProgressBar;
import com.github.openjson.JSONObject;

class DynamicDataTableTest extends WicketTestCase
{
	private static final List<Person> PEOPLE = List.of(new Person("1", "Ada"),
		new Person("2", "Linus"));

	private TestTable table;

	private RecordingAction select;

	@BeforeEach
	void startTable()
	{
		select = new RecordingAction("select");

		List<IDynamicColumn<Person>> columns = new ArrayList<>();
		columns.add(new DynamicColumn<>(Model.of("Name"), "<b>{{name}}</b>"));
		columns.add(new CompoundDynamicColumn<>(Model.of("Actions"),
			List.<IDynamicColumnContributor<Person>> of(select, () -> " | {{id}}"))
				.setCssClass("actions"));

		table = new TestTable("table", columns);
		tester.startPage(new TestPage(table));
	}

	@Test
	void rendersHeadersAndInitScript()
	{
		String page = tester.getLastResponseAsString();
		TagTester header = tester.getTagByWicketId("headers");
		assertEquals("Name", tester.getTagByWicketId("header").getValue());
		assertTrue(page.contains(
			"<span wicket:id=\"header\" class=\"ant-data-table-sort-title\">Actions</span>"),
			page);
		assertTrue(page.contains("<th wicket:id=\"headers\" class=\"actions\""), page);
		assertFalse(header.hasChildTag("a"), "a header that does not sort is no link");
		// empty until the script fills it, with an id for the rows' own veil
		assertTrue(page.contains("<tbody wicket:id=\"body\" id=\""
			+ table.getRowsBody().getMarkupId() + "\"></tbody>"), page);
		assertTrue(page.contains("new Wicket.DynamicDataTable({"), page);
		assertFalse(page.contains("\"m\":\"GET\""), "the table posts its requests");
		assertTrue(page.contains("\"m\":\"POST\""), page);
		assertTrue(page.contains("\"template\":\"\\u003cb\\u003e{{name}}\\u003c\\/b\\u003e\""),
			page);
	}

	@Test
	void theBodyHasNoHeightByDefault()
	{
		assertEquals(-1, table.getBodyHeight());
		assertEquals(JsonBasedDynamicDataTable.BodyHeightUnits.PIXELS, table.getBodyHeightUnits());
		tester.assertContainsNot(Pattern.quote("\"bodyHeight\""));
	}

	@Test
	void theBodyHeightIsSentWithItsCssUnit()
	{
		table.setBodyHeight(40, JsonBasedDynamicDataTable.BodyHeightUnits.VIEWPORT_HEIGHT);
		tester.startPage(new TestPage(table));
		tester.assertContains(Pattern.quote("\"bodyHeight\":{\"value\":40,\"unit\":\"vh\"}"));

		table.setBodyHeight(75, JsonBasedDynamicDataTable.BodyHeightUnits.PERCENT);
		tester.startPage(new TestPage(table));
		tester.assertContains(Pattern.quote("\"bodyHeight\":{\"value\":75,\"unit\":\"%\"}"));

		table.setBodyHeight(-5, JsonBasedDynamicDataTable.BodyHeightUnits.PIXELS);
		tester.startPage(new TestPage(table));
		tester.assertContainsNot(Pattern.quote("\"bodyHeight\""));
	}

	@Test
	void aBodyHeightOfZeroOrWithoutUnitsIsRejected()
	{
		assertThrows(IllegalArgumentException.class,
			() -> table.setBodyHeight(0, JsonBasedDynamicDataTable.BodyHeightUnits.PIXELS));
		assertThrows(IllegalArgumentException.class, () -> table.setBodyHeight(100, null));
		assertEquals(-1, table.getBodyHeight());
	}

	@Test
	void compoundColumnConcatenatesTheContributorTemplates()
	{
		CompoundDynamicColumn<Person> column = new CompoundDynamicColumn<>(Model.of("Actions"),
			List.<IDynamicColumnContributor<Person>> of(select, () -> " | {{id}}"));

		assertEquals("<a href=\"#\" data-dt-action=\"select\">select</a> | {{id}}",
			column.getTemplate());
	}

	@Test
	void servesRowsAsJson()
	{
		tester.executeBehavior(dataBehavior());

		assertEquals(
			"{\"rows\":[{\"key\":\"1\",\"number\":1,\"selected\":false," +
				"\"data\":{\"id\":\"1\",\"name\":\"Ada\"}}," +
				"{\"key\":\"2\",\"number\":2,\"selected\":false," +
				"\"data\":{\"id\":\"2\",\"name\":\"Linus\"}}]," +
				"\"itemCount\":2,\"currentPage\":0}",
			tester.getLastResponseAsString());
	}

	@Test
	void servesItsRowsToThePageRenderedAgainBeforeTheyArrived()
	{
		String rows = dataBehavior().getCallbackUrl().toString();
		assertNull(CallbackUrls.renderCountOf(rows), rows);

		// a reload renders the same page again, which counts one render more
		tester.startPage(table.getPage());
		tester.getRequest().setMethod("GET");
		tester.executeUrl(rows);

		assertEquals("application/json",
			tester.getLastResponse().getContentType().split(";")[0]);
		assertTrue(tester.getLastResponseAsString().startsWith("{\"rows\":[{\"key\":\"1\""),
			tester.getLastResponseAsString());
	}

	@Test
	void sendsTheActionsLeftOutOfARowAndThoseDisabledOnItWithIt()
	{
		table.addActionContributor(new AdaOnlyAction("greet"));
		table.addActionContributor(new AdaOnlyAction("wave"));
		table.addActionContributor(new IssueAction("issue", Model.of("Already issued")));
		table.addActionContributor(new IssueAction("remind", null));

		tester.executeBehavior(dataBehavior());

		assertEquals(
			"{\"rows\":[{\"key\":\"1\",\"number\":1,\"selected\":false," +
				"\"data\":{\"id\":\"1\",\"name\":\"Ada\"}}," +
				"{\"key\":\"2\",\"number\":2,\"selected\":false," +
				"\"data\":{\"id\":\"2\",\"name\":\"Linus\"}," +
				"\"hiddenActions\":[\"greet\",\"wave\"]," +
				"\"disabledActions\":{\"issue\":\"Already issued\",\"remind\":\"\"}}]," +
				"\"itemCount\":2,\"currentPage\":0}",
			tester.getLastResponseAsString());
		assertEquals(List.of(), table.getHiddenActions(PEOPLE.get(0)));
		assertEquals(Map.of(), table.getDisabledActions(PEOPLE.get(0)));
	}

	@Test
	void anActionIsNotDisabledOnARowItIsLeftOutOf()
	{
		table.addActionContributor(new IssueAction("issue", Model.of("Already issued"))
		{
			private static final long serialVersionUID = 1L;

			@Override
			public boolean isVisible(Person row)
			{
				return false;
			}
		});

		assertEquals(List.of("issue"), table.getHiddenActions(PEOPLE.get(1)));
		assertEquals(Map.of(), table.getDisabledActions(PEOPLE.get(1)));
	}

	@Test
	void theReasonOfADisabledActionIsResolvedAgainstTheTable()
	{
		table.addActionContributor(new IssueAction("issue",
			new ResourceModel("issued", "Already issued")));

		assertEquals(Map.of("issue", "Already issued"), table.getDisabledActions(PEOPLE.get(1)));
	}

	@Test
	void aDisabledActionIsNotRunOnTheRow()
	{
		IssueAction issue = new IssueAction("issue", null);
		table.addActionContributor(issue);

		executeAction("issue", "2");
		assertNull(issue.lastRow);
		assertEquals("issue", table.notFoundAction);
		assertEquals("Linus", table.notFoundRow.getName());

		executeAction("issue", "1");
		assertEquals("Ada", issue.lastRow.getName());
	}

	@Test
	void navigationIsHiddenOnASinglePage()
	{
		String page = tester.getLastResponseAsString();

		assertEquals(1, table.getPageCount());
		assertFalse(page.contains("navigatorLabel\">Showing"), page);
	}

	@Test
	void servesTheRowsOfTheCurrentPage()
	{
		table.setItemsPerPage(1);
		table.setCurrentPage(1);

		tester.executeBehavior(dataBehavior());

		assertEquals("{\"rows\":[{\"key\":\"2\",\"number\":2,\"selected\":false," +
			"\"data\":{\"id\":\"2\",\"name\":\"Linus\"}}]," +
			"\"itemCount\":2,\"currentPage\":1}", tester.getLastResponseAsString());
	}

	@Test
	void scrollingInfinitelyAddsTheNextPageOfRowsUntilThereAreNoMore()
	{
		table.setItemsPerPage(1);
		table.setInfiniteScroll(true);
		tester.startPage(tester.getLastRenderedPage());
		tester.assertContains(Pattern.quote("\"infinite\":true"));
		tester.assertContains("Showing 1 to 1 of 2");
		assertFalse(tester.getLastResponseAsString().contains("navigator:next"),
			"no paging links while scrolling infinitely");

		tester.getRequest().getPostParameters().setParameterValue("more", "true");
		tester.executeBehavior(dataBehavior());
		assertEquals("{\"rows\":[{\"key\":\"2\",\"number\":2,\"selected\":false," +
			"\"data\":{\"id\":\"2\",\"name\":\"Linus\"}}]," +
			"\"itemCount\":2,\"currentPage\":0}", tester.getLastResponseAsString());

		tester.getRequest().getPostParameters().setParameterValue("more", "true");
		tester.executeBehavior(dataBehavior());
		assertTrue(tester.getLastResponseAsString().startsWith("{\"rows\":[],"),
			tester.getLastResponseAsString());

		tester.executeBehavior(dataBehavior());
		assertTrue(tester.getLastResponseAsString().contains("\"name\":\"Ada\"") &&
			tester.getLastResponseAsString().contains("\"name\":\"Linus\""),
			"a reload sends every row shown");
	}

	@Test
	void settingThePageStartsInfiniteScrollingOverAtTheTop()
	{
		table.setItemsPerPage(1);
		table.setInfiniteScroll(true);
		tester.getRequest().getPostParameters().setParameterValue("more", "true");
		tester.executeBehavior(dataBehavior());

		table.setCurrentPage(3);
		tester.executeBehavior(dataBehavior());

		assertEquals(0, table.getCurrentPage());
		assertEquals("{\"rows\":[{\"key\":\"1\",\"number\":1,\"selected\":false," +
			"\"data\":{\"id\":\"1\",\"name\":\"Ada\"}}]," +
			"\"itemCount\":2,\"currentPage\":0,\"top\":true}", tester.getLastResponseAsString());
	}

	@Test
	void currentPageIsClampedToTheLastPage()
	{
		table.setItemsPerPage(1);
		table.setCurrentPage(5);

		assertEquals(2, table.getPageCount());
		assertEquals(1, table.getCurrentPage());
	}

	@Test
	void pagingReloadsTheRowsAndUpdatesTheNavigation()
	{
		table.setItemsPerPage(1);
		tester.startPage(tester.getLastRenderedPage());
		tester.assertContains("Showing 1 to 1 of 2");

		tester.clickLink("table:topNavigation:span:paging:navigator:next");

		assertEquals(1, table.getCurrentPage());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("Showing 2 to 2 of 2"), response);
		assertTrue(response.contains(varName() + ".update({"), response);
		assertTrue(response.contains("\"name\":\"Linus\""), response);
	}

	@Test
	void actionIsDispatchedToItsContributor()
	{
		executeAction("select", "2");

		assertSame(PEOPLE.get(1), select.lastRow);
		assertNull(table.notFoundAction);
	}

	@Test
	void actionOnVanishedRowIsNotFound()
	{
		executeAction("select", "42");

		assertNull(select.lastRow);
		assertEquals("select", table.notFoundAction);
		assertEquals("42", table.notFoundKey);
		assertNull(table.notFoundRow);
	}

	@Test
	void unregisteredActionIsNotFound()
	{
		executeAction("unknown", "1");

		assertNull(select.lastRow);
		assertEquals("unknown", table.notFoundAction);
		assertEquals("1", table.notFoundKey);
		assertSame(PEOPLE.get(0), table.notFoundRow);
	}

	@Test
	void secondContributorForTheSameActionIsRejected()
	{
		assertThrows(IllegalArgumentException.class,
			() -> table.addActionContributor(new RecordingAction("select")));
	}

	@Test
	void refreshRepaintsTheRowsFromTheResponse()
	{
		executeAction("refresh", "1");

		String var = varName();
		assertTrue(tester.getLastResponseAsString()
			.contains("if (" + var + ") { " + var + ".update({\"rows\":[{\"key\":\"1\"," +
				"\"number\":1,\"selected\":false,\"data\":{\"id\":\"1\",\"name\":\"Ada\"}}," +
				"{\"key\":\"2\",\"number\":2,\"selected\":false," +
				"\"data\":{\"id\":\"2\",\"name\":\"Linus\"}}],\"itemCount\":2," +
				"\"currentPage\":0}); }"), tester.getLastResponseAsString());
	}

	@Test
	void navigationCallbackReRendersTheNavigation()
	{
		String navigationId = table.get("topNavigation").getMarkupId();

		tester.executeBehavior(table.getBehaviors(AbstractDefaultAjaxBehavior.class).get(1));

		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("<component id=\"" + navigationId + "\""), response);
	}

	@Test
	void initScriptCarriesThePagingState()
	{
		String page = tester.getLastResponseAsString();

		assertTrue(page.contains("\"itemCount\":2,\"currentPage\":0"), page);
	}

	@Test
	void removalInAjaxRequestDestroysTheInstance()
	{
		String var = varName();

		tester.executeBehavior(tester.getLastRenderedPage()
			.getBehaviors(RemoveTableBehavior.class)
			.get(0));

		assertTrue(tester.getLastResponseAsString()
			.contains("if (" + var + ") { " + var + ".destroy(); }"));
	}

	@Test
	void updateRowsMessageIsSentAsJsonAddressingTheTable() throws IOException
	{
		JSONObject message = send(table.newUpdateRowsMessage(List.of(PEOPLE.get(0))));

		assertEquals(table.getMarkupId(), message.getString("tableId"));
		assertEquals("updateRows", message.getString("typeId"));
		JSONObject row = message.getJSONArray("rows").getJSONObject(0);
		assertEquals("1", row.getString("key"));
		assertEquals("Ada", row.getJSONObject("data").getString("name"));
	}

	@Test
	void refreshMessageIsSentAsJsonAddressingTheTable() throws IOException
	{
		JSONObject message = send(table.newRefreshMessage());

		assertEquals(table.getMarkupId(), message.getString("tableId"));
		assertEquals("refresh", message.getString("typeId"));
		assertEquals(2, message.length());
	}

	@Test
	void defaultMessageTypesAreHandedToTheInstance()
	{
		tester.assertContains(Pattern.quote(", {\"updateRows\": " +
			UpdateRowsMessageType.INSTANCE.getTypeFunction() + ", \"refresh\": " +
			RefreshMessageType.INSTANCE.getTypeFunction() + ", \"updateRow\": " +
			UpdateRowMessageType.INSTANCE.getTypeFunction() + "});"));
	}

	@Test
	void updateRowMessageIsSentAsJsonAddressingTheRow() throws IOException
	{
		JSONObject message = send(table.newUpdateRowMessage(PEOPLE.get(1)));

		assertEquals(table.getMarkupId(), message.getString("tableId"));
		assertEquals("updateRow", message.getString("typeId"));
		assertEquals("2", message.getString("key"));
		assertEquals("Linus", message.getJSONObject("data").getString("name"));
		assertEquals(0, message.getJSONArray("hiddenActions").length());
		assertEquals(0, message.getJSONObject("disabledActions").length());
	}

	@Test
	void updateRowMessageCarriesTheActionsLeftOutOfTheRowAndThoseDisabledOnIt()
		throws IOException
	{
		table.addActionContributor(new AdaOnlyAction("greet"));
		table.addActionContributor(new IssueAction("issue", Model.of("Already issued")));

		JSONObject linus = send(table.newUpdateRowMessage(PEOPLE.get(1)));
		JSONObject ada = send(table.newUpdateRowMessage(PEOPLE.get(0)));
		JSONObject built = send(UpdateRowMessageType.newMessage("table1", "2", PEOPLE.get(1),
			List.of("greet"), Map.of("issue", "Done")));

		assertEquals("greet", linus.getJSONArray("hiddenActions").getString(0));
		assertEquals(1, linus.getJSONArray("hiddenActions").length());
		assertEquals("Already issued", linus.getJSONObject("disabledActions").getString("issue"));
		assertEquals(0, ada.getJSONArray("hiddenActions").length());
		assertEquals(0, ada.getJSONObject("disabledActions").length());
		assertEquals("greet", built.getJSONArray("hiddenActions").getString(0));
		assertEquals("Done", built.getJSONObject("disabledActions").getString("issue"));
		assertTrue(UpdateRowMessageType.INSTANCE.getTypeFunction()
			.contains("renderRow(message.key, message.data, message)"));
	}

	@Test
	void messageIsSentOverARegisteredConnectionWithoutARequest() throws IOException
	{
		List<String> sent = new ArrayList<>();
		PageIdKey key = new PageIdKey(7);
		WebSocketSettings.Holder.get(tester.getApplication())
			.getConnectionRegistry()
			.setConnection(tester.getApplication(), "session", key, recordingConnection(sent));
		IWebSocketLightWeightMessage message = UpdateRowMessageType.newMessage("table1", "2",
			PEOPLE.get(1));

		assertTrue(message.send(tester.getApplication(), "session", key));
		assertFalse(message.send(tester.getApplication(), "another session", key));

		assertEquals(1, sent.size());
		assertEquals("2", new JSONObject(sent.get(0)).getString("key"));
	}

	@Test
	void headerContributingColumnRendersItsHeaderItems()
	{
		JsonBasedDynamicDataTable<Person, String> progress = new JsonBasedDynamicDataTable<>(
			"table", List.of(new ProgressBarColumn<>(Model.of("Progress"), "progress")),
			new PeopleProvider(), 10);
		tester.startPage(new TestPage(progress));

		tester.assertContains("antilia-progress-bar.*\\.css");
		tester.assertContains(Pattern.quote("value=\\\"{{progress}}\\\""));
		assertFalse(tester.getLastResponseAsString().contains("antilia-progress-bar-still"),
			"moving by default");
	}

	@Test
	void aProgressBarColumnCanDrawItsBarsStill()
	{
		ProgressBarColumn<Person> column = new ProgressBarColumn<>(Model.of("Progress"),
			"progress");
		assertFalse(column.isStill());
		JsonBasedDynamicDataTable<Person, String> progress = new JsonBasedDynamicDataTable<>(
			"table", List.of(column.setStill(true)), new PeopleProvider(), 10);
		tester.startPage(new TestPage(progress));

		assertTrue(column.isStill());
		assertEquals(ProgressBar.markup("{{progress}}", true), column.getTemplate());
		tester.assertContains(Pattern.quote("antilia-progress-bar antilia-progress-bar-still"));
	}

	@Test
	void messageTypeIsHandedToTheInstance()
	{
		table.addMessageType(new PriceMessageType());
		tester.startPage(tester.getLastRenderedPage());

		tester.assertContains(Pattern.quote(", \"price\": function (message) { }});"));
	}

	@Test
	void secondMessageTypeWithTheSameIdIsRejected()
	{
		table.addMessageType(new PriceMessageType());

		assertThrows(IllegalArgumentException.class,
			() -> table.addMessageType(new PriceMessageType()));
	}

	@Test
	void refreshViaWebSocketsPushesToTheConnectionOfThePage() throws IOException
	{
		List<String> sent = new ArrayList<>();
		tester.getSession().bind();
		WebSocketSettings.Holder.get(tester.getApplication())
			.getConnectionRegistry()
			.setConnection(tester.getApplication(), tester.getSession().getId(),
				new PageIdKey(table.getPage().getPageId()), recordingConnection(sent));

		assertTrue(table.refreshViaWebSockets());

		assertEquals(1, sent.size());
		JSONObject message = new JSONObject(sent.get(0));
		assertEquals(table.getMarkupId(), message.getString("tableId"));
		assertEquals("refresh", message.getString("typeId"));
	}

	@Test
	void refreshViaWebSocketsWithoutConnectionSendsNothing() throws IOException
	{
		tester.getSession().bind();

		assertFalse(table.refreshViaWebSockets());
	}

	@Test
	void aMessageIsWrittenByTheDefaultSerializerOfTheConnectionsApplication() throws IOException
	{
		JsonSerializers.setDefault(tester.getApplication(), value -> "{\"by\": \"default\"}");
		List<String> sent = new ArrayList<>();

		UpdateRowMessageType.newMessage("table1", "2", PEOPLE.get(1))
			.send(recordingConnection(sent));

		assertEquals(List.of("{\"by\": \"default\"}"), sent);
	}

	private static JSONObject send(IWebSocketLightWeightMessage message) throws IOException
	{
		List<String> sent = new ArrayList<>();
		message.send(recordingConnection(sent));
		assertEquals(1, sent.size());
		return new JSONObject(sent.get(0));
	}

	private static IWebSocketConnection recordingConnection(List<String> sent)
	{
		return (IWebSocketConnection)Proxy.newProxyInstance(
			DynamicDataTableTest.class.getClassLoader(),
			new Class<?>[] { IWebSocketConnection.class }, (proxy, method, args) -> {
				switch (method.getName())
				{
					case "isOpen" :
						return true;
					case "getApplication" :
						return Application.get();
					case "sendMessage" :
						sent.add((String)args[0]);
						return proxy;
					default :
						throw new UnsupportedOperationException(method.getName());
				}
			});
	}

	private String varName()
	{
		return "Wicket.DynamicDataTable.instances[\"" + table.getMarkupId() + "\"]";
	}

	private void executeAction(String action, String key)
	{
		tester.getRequest().getPostParameters().setParameterValue("action", action);
		tester.getRequest().getPostParameters().setParameterValue("key", key);
		tester.executeBehavior(table.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
	}

	private AbstractAjaxBehavior dataBehavior()
	{
		return table.getBehaviors(AbstractAjaxBehavior.class)
			.stream()
			.filter(behavior -> !(behavior instanceof AbstractDefaultAjaxBehavior))
			.findFirst()
			.orElseThrow();
	}

	public static class Person implements Serializable, IIdentifiable<String>
	{
		private static final long serialVersionUID = 1L;

		private final String id;

		private final String name;

		Person(String id, String name)
		{
			this.id = id;
			this.name = name;
		}

		@Override
		public String getId()
		{
			return id;
		}

		public String getName()
		{
			return name;
		}
	}

	private static class PeopleProvider
		implements
			IIdentifiableDynamicDataProvider<Person, String>
	{
		private static final long serialVersionUID = 1L;

		@Override
		public Iterator<Person> iterator(long first, long count)
		{
			return rows(first, count).iterator();
		}

		private List<Person> rows(long first, long count)
		{
			return PEOPLE.subList((int)first, (int)(first + count));
		}

		@Override
		public long size()
		{
			return PEOPLE.size();
		}

		@Override
		public Person findByKey(String key)
		{
			return PEOPLE.stream().filter(p -> p.getId().equals(key)).findFirst().orElse(null);
		}

		@Override
		public Class<String> getKeyType()
		{
			return String.class;
		}
	}

	private static class RecordingAction implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		private final String actionId;

		Person lastRow;

		RecordingAction(String actionId)
		{
			this.actionId = actionId;
		}

		@Override
		public String getActionId()
		{
			return actionId;
		}

		@Override
		public String getTemplate()
		{
			return "<a href=\"#\" data-dt-action=\"" + actionId + "\">" + actionId + "</a>";
		}

		@Override
		public void onAction(Person row, AjaxRequestTarget target)
		{
			lastRow = row;
		}
	}

	/**
	 * An action that applies to Ada only.
	 */
	private static class AdaOnlyAction extends RecordingAction
	{
		private static final long serialVersionUID = 1L;

		AdaOnlyAction(String actionId)
		{
			super(actionId);
		}

		@Override
		public boolean isVisible(Person row)
		{
			return "Ada".equals(row.getName());
		}
	}

	/**
	 * An action that can be used on Ada only, disabled on the others with a reason.
	 */
	private static class IssueAction extends RecordingAction
	{
		private static final long serialVersionUID = 1L;

		private final IModel<String> reason;

		IssueAction(String actionId, IModel<String> reason)
		{
			super(actionId);
			this.reason = reason;
		}

		@Override
		public boolean isEnabled(Person row)
		{
			return "Ada".equals(row.getName());
		}

		@Override
		public IModel<String> getDisabledReason(Person row)
		{
			return reason;
		}
	}

	private static class PriceMessageType implements IWebSocketMessageType
	{
		private static final long serialVersionUID = 1L;

		@Override
		public String getTypeId()
		{
			return "price";
		}

		@Override
		public String getTypeFunction()
		{
			return "function (message) { }";
		}
	}

	private static class TestTable extends JsonBasedDynamicDataTable<Person, String>
	{
		private static final long serialVersionUID = 1L;

		String notFoundAction;

		String notFoundKey;

		Person notFoundRow;

		TestTable(String id, List<IDynamicColumn<Person>> columns)
		{
			super(id, columns, new PeopleProvider(), 10);

			addActionContributor(new IAjaxActionColumnContributor<>()
			{
				private static final long serialVersionUID = 1L;

				@Override
				public String getActionId()
				{
					return "refresh";
				}

				@Override
				public String getTemplate()
				{
					return "";
				}

				@Override
				public void onAction(Person row, AjaxRequestTarget target)
				{
					refresh(target);
				}
			});
		}

		@Override
		protected void onNotFoundAction(AjaxRequestTarget target, String action, String key,
			Person row)
		{
			notFoundAction = action;
			notFoundKey = key;
			notFoundRow = row;
		}
	}

	private static class RemoveTableBehavior extends AbstractDefaultAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		@Override
		protected void respond(AjaxRequestTarget target)
		{
			((MarkupContainer)getComponent()).get("table").remove();
		}
	}

	public static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		TestPage(JsonBasedDynamicDataTable<Person, String> table)
		{
			add(table);
			add(new RemoveTableBehavior());
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream(
				"<html><head></head><body><table wicket:id=\"table\"></table></body></html>");
		}
	}
}
