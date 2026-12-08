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
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.extensions.ajax.veil.LocalVeilBehavior;
import org.apache.wicket.extensions.markup.html.repeater.data.sort.SortOrder;
import org.apache.wicket.extensions.markup.html.repeater.data.table.IColumn;
import com.antiliacode.widgets.table.IMovableColumn;
import org.apache.wicket.extensions.markup.html.repeater.data.table.PropertyColumn;
import org.apache.wicket.extensions.markup.html.repeater.util.SortParam;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.ToolbarPosition;
import com.antiliacode.widgets.filter.FilterBehavior;
import com.antiliacode.widgets.table.ResizableColumnsBehavior;

class BeanBasedDynamicDataTableTest extends WicketTestCase
{
	private PeopleProvider provider;

	private TestTable table;

	private void start(int people)
	{
		provider = new PeopleProvider(people);
		table = new TestTable(provider);
		tester.startPage(new TablePage(table));
	}

	@Test
	void rendersTheRowsOfThePageOnTheServer()
	{
		start(5);

		String page = tester.getLastResponseAsString();
		TagTester first = TagTester.createTagByAttribute(page, "data-key", "1");
		assertEquals("tr", first.getName());
		assertEquals(table.getMarkupId() + "-row-1", first.getAttribute("id"));
		assertEquals("1", first.getAttribute("data-number"));
		assertEquals("even", first.getAttribute("class"));
		assertEquals("odd", TagTester.createTagByAttribute(page, "data-key", "2")
			.getAttribute("class"));
		assertNull(TagTester.createTagByAttribute(page, "data-key", "3"), "one page of 2 rows");
		assertTrue(page.contains("Person &lt;1&gt;"), "cells are escaped: " + page);
		TagTester written = TagTester.createTagByAttribute(page, "id", table.getMarkupId());
		assertEquals("", written.getAttribute("data-antilia-table"));
		assertTrue(written.getAttribute("data-antilia-on-action").startsWith("./page?"), page);
		assertTrue(page.contains("antilia-data-table.js"), page);
		assertFalse(page.contains("Wicket.DynamicDataTable"), "no script writes it: " + page);
	}

	@Test
	void theRowsAreInTheBodyOfTheMarkup()
	{
		start(5);

		TagTester body = tester.getTagByWicketId("body");
		assertEquals("tbody", body.getName());
		assertEquals(table.getRowsBody().getMarkupId(), body.getAttribute("id"));
	}

	@Test
	void theRowsHaveALocalVeilOfTheirOwnWhichAFilterInAToolbarRaises()
	{
		provider = new PeopleProvider(5);
		table = new TestTable(provider)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected AbstractDynamicToolbar newNavigationToolbar(String id,
				ToolbarPosition position)
			{
				return new DynamicNavigationToolbar<>(id, this, position)
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected Component newPrefix(String id)
					{
						return new FilterPanel(id, getTable().getRowsBody());
					}
				};
			}
		};
		tester.startPage(new TablePage(table));

		String page = tester.getLastResponseAsString();
		String rows = table.getRowsBody().getMarkupId();
		// the rows' veil, nearest to a row's actions, inside the table's, which its toolbars have
		assertEquals(1, table.getRowsBody().getBehaviors(LocalVeilBehavior.class).size());
		assertTrue(page.contains("Wicket.Veil.local(\"" + rows + "\""), page);
		assertTrue(page.contains("Wicket.Veil.local(\"" + table.getMarkupId() + "\""), page);
		// raised by the filter in a toolbar while its request runs, the table holding the field
		assertTrue(page.contains("Wicket.Veil.show(\"" + rows + "\");"), page);
		assertTrue(page.contains("Wicket.Veil.hide(\"" + rows + "\");"), page);

		// a table whose rows are veiled with it
		table = new TestTable(provider)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Behavior newRowsVeilBehavior()
			{
				return null;
			}
		};
		tester.startPage(new TablePage(table));
		assertTrue(table.getRowsBody().getBehaviors(LocalVeilBehavior.class).isEmpty());
		assertFalse(tester.getLastResponseAsString().contains("Wicket.Veil.local(\"" +
			table.getRowsBody().getMarkupId() + "\""));
	}

	@Test
	void rowNumbersAndCheckboxesFollowThePageAndTheSelection()
	{
		start(5);
		executeAction(BaseDynamicDataTable.SELECT_ACTION, "4");

		table.setCurrentPage(1);
		tester.startPage(tester.getLastRenderedPage());

		String page = tester.getLastResponseAsString();
		assertTrue(page.contains("<input type=\"checkbox\" class=\"ant-data-table-select\" " +
			"data-dt-action=\"_antilia-select\" data-dt-action-unchecked=\"_antilia-deselect\" " +
			"aria-label=\"Select row\" checked>"), page);
		TagTester fourth = TagTester.createTagByAttribute(page, "data-key", "4");
		assertEquals("odd selected", fourth.getAttribute("class"));
		assertTrue(page.contains("<wicket:container wicket:id=\"cell\">3</wicket:container>"),
			page);
		assertEquals("3", TagTester.createTagByAttribute(page, "data-key", "3")
			.getAttribute("data-number"));
	}

	@Test
	void pagingRendersTheRowsAgainNotTheTable()
	{
		start(5);

		executeAction(BaseDynamicDataTable.NEXT_PAGE_ACTION, null);

		tester.assertComponentOnAjaxResponse(table.getRowsBody());
		String response = tester.getLastResponseAsString();
		assertTrue(response.contains("data-key=\"3\""), response);
		assertTrue(response.contains("Showing 3 to 4 of 5"), "the navigation too: " + response);
		assertFalse(response.contains("<component id=\"" + table.getMarkupId() + "\""),
			response);
	}

	@Test
	void sortingByAPropertyColumnSortsTheProvider()
	{
		start(5);

		executeAction(BaseDynamicDataTable.SORT_ACTION + ":2", null);

		assertEquals(new SortParam<>("name", true), provider.getSort());
		executeAction(BaseDynamicDataTable.SORT_ACTION + ":2", null);
		assertEquals(SortOrder.DESCENDING,
			provider.getSortState().getPropertySortOrder("name"));
		assertTrue(tester.getLastResponseAsString().contains("data-key=\"5\""));
	}

	@Test
	void actionsOfTheActionsColumnGetTheRow()
	{
		start(5);

		String page = tester.getLastResponseAsString();
		assertTrue(page.contains("data-dt-action=\"greet\""), page);
		executeAction("greet", "2");

		assertEquals(List.of(2L), table.greet.greeted);
	}

	@Test
	void fixedWidthColumnsAreNotResizable()
	{
		provider = new PeopleProvider(5);
		table = new TestTable(provider);
		table.add(new ResizableColumnsBehavior());
		tester.startPage(new TablePage(table));

		String page = tester.getLastResponseAsString();
		assertEquals("false", TagTester.createTagsByAttribute(page, "wicket:id", "headers", false)
			.get(0).getAttribute("data-resizable"));
		assertNull(TagTester.createTagsByAttribute(page, "wicket:id", "headers", false).get(2)
			.getAttribute("data-resizable"));
	}

	@Test
	void theRowsPerPageAndTheSortAreKeptInTheStore()
	{
		startWithSessionStore();
		executeAction(BaseDynamicDataTable.SORT_ACTION + ":2", null);
		executeAction(BaseDynamicDataTable.ROWS_PER_PAGE_ACTION, null, "1");

		ColumnState state = SessionColumnStateStore.INSTANCE.load(table.getColumnStateKey());
		assertEquals(5L, state.getItemsPerPage());
		assertEquals("name", state.getSortProperty());
		assertTrue(state.isSortAscending());

		startWithSessionStore();

		assertEquals(5, table.getItemsPerPage());
		assertEquals(new SortParam<>("name", true), provider.getSort());
		assertTrue(tester.getLastResponseAsString().contains("data-key=\"5\""), "one page of 5");
	}

	private void startWithSessionStore()
	{
		provider = new PeopleProvider(5);
		table = new TestTable(provider);
		table.setItemsPerPageOptions(2L, 5L);
		table.setColumnStateStore(SessionColumnStateStore.INSTANCE);
		tester.startPage(new TablePage(table));
	}

	@Test
	void columnsCanBeMovedAndHiddenByIndex()
	{
		start(5);
		IColumn<Person, String> name = table.getColumns().get(2);

		table.moveColumn(name, 4);
		table.setColumnVisible(table.getColumns().get(2), false);
		tester.startPage(tester.getLastRenderedPage());

		assertEquals(List.of("0", "1", "3", "4", "2"), table.getColumnState().getOrder());
		assertEquals(Set.of("3"), table.getColumnState().getHidden());
		assertTrue(table.isMovable(name));
	}

	@Test
	void exportsTheTitleAndValueOfExportableColumns()
	{
		start(5);
		IColumn<Person, String> name = table.getColumns().get(2);

		assertTrue(table.isColumnExportable(name));
		assertEquals("Name", table.getColumnTitle(name).getObject());
		assertEquals("Person <3>", table.getColumnExportValue(name, provider.people.get(2)));
		assertFalse(table.isColumnExportable(table.getColumns().get(0)));
	}

	@Test
	void selectionModeNoneRendersNoSelectionColumn()
	{
		provider = new PeopleProvider(5);
		table = new TestTable(provider);
		table.setSelectionMode(SelectionMode.NONE);
		tester.startPage(new TablePage(table));

		String page = tester.getLastResponseAsString();
		assertFalse(page.contains("ant-data-table-select"), page);
		assertFalse(page.contains("ant-data-table-selection"), page);

		executeAction(BaseDynamicDataTable.SELECT_ACTION, "1");
		assertTrue(table.getSelection().isEmpty());
	}

	@Test
	void selectionModeOneRendersOneCheckedRowAndNoPageCheckbox()
	{
		provider = new PeopleProvider(5);
		table = new TestTable(provider);
		table.setSelectionMode(SelectionMode.ONE);
		tester.startPage(new TablePage(table));
		assertFalse(tester.getLastResponseAsString().contains("ant-data-table-select-page"));

		executeAction(BaseDynamicDataTable.SELECT_ACTION, "1");
		executeAction(BaseDynamicDataTable.SELECT_ACTION, "2");
		tester.startPage(tester.getLastRenderedPage());

		String page = tester.getLastResponseAsString();
		assertEquals("even", TagTester.createTagByAttribute(page, "data-key", "1")
			.getAttribute("class"));
		assertEquals("odd selected", TagTester.createTagByAttribute(page, "data-key", "2")
			.getAttribute("class"));
		assertEquals(1, page.split(" checked>", -1).length - 1, page);
	}

	@Test
	void actionsAreRenderedOnlyOnTheRowsTheyApplyTo()
	{
		start(5, List.of(new GreetAction(), new WaveAction()));

		String first = rowMarkup("1");
		String second = rowMarkup("2");
		assertEquals(1, count(first, "data-dt-action=\"greet\""), first);
		assertEquals(0, count(first, "data-dt-action=\"wave\""), first);
		assertEquals(1, count(second, "data-dt-action=\"greet\""), second);
		assertEquals(1, count(second, "data-dt-action=\"wave\""), second);
		assertTrue(second.indexOf("\"greet\"") < second.indexOf("\"wave\""),
			"in display order: " + second);
	}

	@Test
	void aRowNoActionAppliesToHasAnEmptyCell()
	{
		start(5, List.of(new WaveAction()));

		String first = rowMarkup("1");
		assertFalse(first.contains("data-dt-action=\"wave\""), first);
		assertTrue(first.contains("<wicket:container wicket:id=\"cell\"></wicket:container></td>"),
			first);
		assertTrue(rowMarkup("2").contains("data-dt-action=\"wave\""));
	}

	@Test
	void anActionIsNotRunOnARowItDoesNotApplyTo()
	{
		WaveAction wave = new WaveAction();
		start(5, List.of(new GreetAction(), wave));

		executeAction("wave", "1");

		assertTrue(wave.waved.isEmpty());
		assertEquals(List.of("wave 1 Person <1>"), table.notFound);

		executeAction("wave", "2");

		assertEquals(List.of(2L), wave.waved);
		assertEquals(1, table.notFound.size());
	}

	@Test
	void aRowWritesTheActionsDisabledOnItDisabled()
	{
		PayAction pay = new PayAction();
		start(5, List.of(new GreetAction(), pay));

		assertTrue(rowMarkup("1").contains("<button data-dt-action=\"pay\" class=\"" +
			BaseDynamicDataTable.DISABLED_ACTION_CSS_CLASS + "\" aria-disabled=\"true\" " +
			"title=\"Nothing to pay &lt;yet&gt;\" " +
			"aria-description=\"Nothing to pay &lt;yet&gt;\">"),
			"still rendered, disabled, the reason escaped: " + rowMarkup("1"));
		assertTrue(rowMarkup("1").contains("<button data-dt-action=\"greet\">"), rowMarkup("1"));
		assertTrue(rowMarkup("2").contains("<button data-dt-action=\"pay\">"), rowMarkup("2"));

		executeAction("pay", "1");
		executeAction("pay", "2");

		assertEquals(List.of(2L), pay.paid);
		assertEquals(List.of("pay 1 Person <1>"), table.notFound);
	}

	@Test
	void speaksFrenchInAFrenchSession()
	{
		tester.getSession().setLocale(Locale.FRENCH);
		start(5);
		table.setItemsPerPageOptions(2L, 5L);
		tester.startPage(tester.getLastRenderedPage());

		tester.assertContains("Affichage de 1 à 2 sur 5");
		tester.assertContains("Lignes par page");
		tester.assertContains("aria-label=\"Sélectionner la ligne\"");
		tester.assertContains("aria-label=\"Sélectionner toutes les lignes de cette page\"");
		tester.assertContains("title=\"Page suivante\"");
	}

	private void start(int people, List<? extends IAjaxActionColumnContributor<Person>> actions)
	{
		provider = new PeopleProvider(people);
		table = new TestTable(provider, actions, null);
		tester.startPage(new TablePage(table));
	}

	private String rowMarkup(String key)
	{
		return TagTester.createTagByAttribute(tester.getLastResponseAsString(), "data-key", key)
			.getValue();
	}

	private static int count(String text, String part)
	{
		return text.split(Pattern.quote(part), -1).length - 1;
	}

	private void executeAction(String action, String key)
	{
		executeAction(action, key, null);
	}

	private void executeAction(String action, String key, String value)
	{
		tester.getRequest().getPostParameters().setParameterValue("action", action);
		tester.getRequest().getPostParameters().setParameterValue("key", key);
		tester.getRequest().getPostParameters().setParameterValue("value", value);
		tester.executeBehavior(table.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
	}

	public static class Person implements Serializable, IIdentifiable<Long>
	{
		private static final long serialVersionUID = 1L;

		private final long id;

		Person(long id)
		{
			this.id = id;
		}

		@Override
		public Long getId()
		{
			return id;
		}

		public String getName()
		{
			return "Person <" + id + ">";
		}
	}

	private static class PeopleProvider extends SortableDynamicDataProvider<Person, Long, String>
		implements
			IIdentifiableDynamicDataProvider<Person, Long>
	{
		private static final long serialVersionUID = 1L;

		final List<Person> people = new ArrayList<>();

		PeopleProvider(int size)
		{
			super(Long.class);
			for (long id = 1; id <= size; id++)
			{
				people.add(new Person(id));
			}
		}

		@Override
		public Iterator<Person> iterator(long first, long count)
		{
			List<Person> sorted = new ArrayList<>(people);
			if (getSort() != null && getSort().isAscending() == false)
			{
				sorted.sort(Comparator.comparing(Person::getId).reversed());
			}
			return sorted.subList((int)first, (int)(first + count)).iterator();
		}

		@Override
		public long size()
		{
			return people.size();
		}

		@Override
		public Person findByKey(Long key)
		{
			return people.stream().filter(person -> person.getId().equals(key)).findFirst()
				.orElse(null);
		}
	}

	private static class MovableColumn extends PropertyColumn<Person, String>
		implements
			IMovableColumn,
			IHideableColumn
	{
		private static final long serialVersionUID = 1L;

		MovableColumn(String title, String property, String sort)
		{
			super(Model.of(title), sort, property);
		}
	}

	private static class GreetAction implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		final List<Long> greeted = new ArrayList<>();

		@Override
		public String getTemplate()
		{
			return "<button data-dt-action=\"greet\">Hi</button>";
		}

		@Override
		public String getActionId()
		{
			return "greet";
		}

		@Override
		public void onAction(Person row, AjaxRequestTarget target)
		{
			greeted.add(row.getId());
		}
	}

	/**
	 * Waves only at the people with an even id.
	 */
	private static class WaveAction implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		final List<Long> waved = new ArrayList<>();

		@Override
		public String getTemplate()
		{
			return "<button data-dt-action=\"wave\">Wave</button>";
		}

		@Override
		public String getActionId()
		{
			return "wave";
		}

		@Override
		public boolean isVisible(Person row)
		{
			return row.getId() % 2 == 0;
		}

		@Override
		public void onAction(Person row, AjaxRequestTarget target)
		{
			waved.add(row.getId());
		}
	}

	/**
	 * Pays only for the people with an even id, disabled on the others.
	 */
	private static class PayAction implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		final List<Long> paid = new ArrayList<>();

		@Override
		public String getTemplate()
		{
			return "<button data-dt-action=\"pay\">Pay</button>";
		}

		@Override
		public String getActionId()
		{
			return "pay";
		}

		@Override
		public boolean isEnabled(Person row)
		{
			return row.getId() % 2 == 0;
		}

		@Override
		public IModel<String> getDisabledReason(Person row)
		{
			return Model.of("Nothing to pay <yet>");
		}

		@Override
		public void onAction(Person row, AjaxRequestTarget target)
		{
			paid.add(row.getId());
		}
	}

	private static class TestTable extends BeanBasedDynamicDataTable<Person, Long, String>
	{
		private static final long serialVersionUID = 1L;

		final GreetAction greet;

		final List<String> notFound = new ArrayList<>();

		TestTable(PeopleProvider provider)
		{
			this(provider, new GreetAction());
		}

		private TestTable(PeopleProvider provider, GreetAction greet)
		{
			this(provider, List.of(greet), greet);
		}

		TestTable(PeopleProvider provider,
			List<? extends IAjaxActionColumnContributor<Person>> actions, GreetAction greet)
		{
			super("table", List.of(new BeanSelectionColumn<>(),
				new BeanRowNumberColumn<>(Model.of("#")),
				new MovableColumn("Name", "name", "name"),
				new MovableColumn("Id", "id", null),
				new BeanActionsColumn<>(Model.of("Actions"), actions)), provider, 2);
			this.greet = greet;
		}

		@Override
		protected void onNotFoundAction(AjaxRequestTarget target, String action, Long key,
			Person row)
		{
			notFound.add(action + " " + key + " " + (row != null ? row.getName() : null));
		}
	}

	/**
	 * A filter of the table, in front of its navigation, veiling what it is given.
	 */
	private static class FilterPanel extends Panel implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		FilterPanel(String id, Component veiled)
		{
			super(id);
			add(new TextField<>("filter", Model.of("")).add(FilterBehavior.onFilter(target -> {
			}).veil(veiled)));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream(
				"<wicket:panel><input wicket:id=\"filter\"></wicket:panel>");
		}
	}

	public static class TablePage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		TablePage(TestTable table)
		{
			add(table);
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
