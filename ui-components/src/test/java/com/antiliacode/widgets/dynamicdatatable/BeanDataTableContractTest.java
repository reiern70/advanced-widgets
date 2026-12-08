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

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.extensions.markup.html.repeater.data.grid.ICellPopulator;
import org.apache.wicket.extensions.markup.html.repeater.data.table.AbstractColumn;
import org.apache.wicket.extensions.markup.html.repeater.data.table.PropertyColumn;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.repeater.Item;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.string.Strings;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.BodyHeightUnits;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.OverlayPlacement;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.ToolbarPosition;
import com.antiliacode.widgets.table.IMovableColumn;
import com.antiliacode.widgets.table.MovableColumnsBehavior;

/** BeanBasedDynamicDataTable writes the data table contract's fixtures. */
class BeanDataTableContractTest extends WicketTestCase
{
	/** The states only a browser reaches, and the infinite scroll's (#245). */
	private static final Set<String> BROWSER = Set.of("refocused", "chooser-open", "infinite",
		"infinite-all", "no-script");

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		ContractFixtures.checkStates(tester, "data-table", BROWSER, pages(), Locale.ENGLISH);
	}

	private Map<String, Supplier<? extends WebPage>> pages()
	{
		Map<String, Supplier<? extends WebPage>> pages = new HashMap<>();
		pages.put("paged.html", () -> plain(new People(900, 0), table -> {
		}));
		pages.put("selected-some.html", () -> selected(plain(new People(900, 0), table -> {
		}), "2"));
		pages.put("selected-all.html", () -> selected(plain(new People(900, 0), table -> {
		}), "1", "2", "3"));
		pages.put("single.html", () -> plain(new People(900, 0),
			table -> table.setSelectionMode(SelectionMode.ONE)));
		pages.put("empty.html", () -> plain(new People(0, 0), table -> {
		}));
		pages.put("disabled.html", () -> plain(new People(900, 0).disable(7L, "Busy now"),
			table -> table.setCurrentPage(2)));
		pages.put("disabled-plain.html", () -> plain(new People(900, 10).disable(11L, null),
			table -> table.setCurrentPage(3)));
		pages.put("navigated.html", () -> sent(grid(900, Set.of(Part.TOOLBAR, Part.FOOTER),
			table -> {
			}), BaseDynamicDataTable.SELECT_ACTION, "1", BaseDynamicDataTable.SELECT_ACTION, "2"));
		pages.put("one-page.html", () -> grid(3, Set.of(Part.TOOLBAR, Part.FOOTER), table -> {
		}));
		pages.put("unpaged.html", () -> grid(3, Set.of(),
			table -> table.setSelectionMode(SelectionMode.NONE)));
		pages.put("page-selected.html", () -> sent(grid(900, Set.of(Part.TOOLBAR, Part.FOOTER),
			table -> {
			}), BaseDynamicDataTable.SELECT_PAGE_ACTION, null));
		pages.put("all-selected.html", () -> sent(grid(900, Set.of(Part.TOOLBAR, Part.FOOTER),
			table -> {
			}), BaseDynamicDataTable.SELECT_PAGE_ACTION, null,
			BaseDynamicDataTable.SELECT_ALL_ACTION, null));
		pages.put("overlaid.html", () -> sent(grid(900, Set.of(Part.TOOLBAR, Part.FOOTER),
			table -> {
			}), "greet", "1"));
		pages.put("overlaid-page.html", () -> sent(grid(900, Set.of(Part.TOOLBAR, Part.FOOTER),
			table -> table.setOverlayPlacement(OverlayPlacement.BODY)), "greet", "1"));
		pages.put("scrolled.html", () -> grid(900, Set.of(Part.TOOLBAR),
			table -> table.setBodyHeight(320, BodyHeightUnits.PIXELS)
				.add(new MovableColumnsBehavior())));
		pages.put("proportioned.html", () -> grid(3, Set.of(Part.FOOTER),
			table -> table.setColumnProportions(10, 40, 25, 25).setAdjustToParentWidth(true)));
		return pages;
	}

	/** @return the page of the table, those rows selected */
	private TablePage selected(TablePage page, String... keys)
	{
		tester.startPage(page);
		for (String key : keys)
		{
			TableClicks.send(tester, page.table, BaseDynamicDataTable.SELECT_ACTION, key, null);
		}
		return page;
	}

	/** @return the page of the table, the actions sent to it, each with its key */
	private TablePage sent(TablePage page, String... actions)
	{
		tester.startPage(page);
		for (int i = 0; i < actions.length; i += 2)
		{
			TableClicks.send(tester, page.table, actions[i], actions[i + 1], null);
		}
		return page;
	}

	/** The parts of a grid. */
	private enum Part
	{
		/** A filter, rows per page and actions. */
		TOOLBAR,

		/** A footer. */
		FOOTER
	}

	/** @return the page of a table of 3 rows a page with those parts of AW's grids */
	private static TablePage grid(int size, Set<Part> parts, Consumer<PeopleTable> settings)
	{
		People people = new People(size, 0);
		List<AbstractColumn<Person, String>> columns = new ArrayList<>();
		columns.add(new BeanSelectionColumn<>());
		columns.add(new GridColumn("Name", "name"));
		columns.add(parts.contains(Part.FOOTER) ? new CountColumn(people)
			: new GridColumn("Number", null));
		columns.add(new BeanActionsColumn<>(Model.of("Greet"), List.of(new GreetRow())));
		PeopleTable table = new PeopleTable(columns, people, true)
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
						String filter = "<label>Filter " +
							"<input type=\"search\" value=\"\" name=\"filter\"></label>";
						return parts.contains(Part.TOOLBAR)
							? new Label(id, filter).setEscapeModelStrings(false)
							: super.newPrefix(id);
					}
				};
			}
		};
		table.setPageLinkCount(3);
		if (parts.contains(Part.TOOLBAR))
		{
			table.setItemsPerPageOptions(3L, 10L);
			table.addToolbarAction(new AddPerson());
			table.addToolbarAction(new SelectionCountToolbarAction<>());
			table.addToolbarAction(new ColumnChooserToolbarAction<>());
		}
		settings.accept(table);
		return new TablePage(table);
	}

	/** A column of a grid: the names, sortable, or the numbers. */
	private static class GridColumn extends AbstractColumn<Person, String>
		implements
			IHideableColumn,
			IMovableColumn
	{
		private static final long serialVersionUID = 1L;

		GridColumn(String title, String sort)
		{
			super(Model.of(title), sort);
		}

		@Override
		public void populateItem(Item<ICellPopulator<Person>> item, String id,
			IModel<Person> row)
		{
			item.add(new Label(id, () -> getSortProperty() != null ? row.getObject().getName()
				: row.getObject().getId()));
		}
	}

	/** The numbers, the count of the people in the footer. */
	private static class CountColumn extends GridColumn implements IFooterColumn<Person>
	{
		private static final long serialVersionUID = 1L;

		private final People people;

		CountColumn(People people)
		{
			super("Number", null);
			this.people = people;
		}

		@Override
		public Component newFooter(String id)
		{
			return new Label(id, people::size);
		}
	}

	/** Asks in the overlay whether to greet a person. */
	private static class GreetRow extends IconBasedRowAction<Person>
	{
		private static final long serialVersionUID = 1L;

		GreetRow()
		{
			super("greet", IconBasedRowAction.Icon.ADD, Model.of("Greet"));
		}

		@Override
		protected void onRowAction(Person row, AjaxRequestTarget target)
		{
			getTable().showOverlay(new Label(BaseDynamicDataTable.OVERLAY_CONTENT_ID,
				"Greet " + row.getName() + "?"), target);
		}
	}

	/** Adds a person. */
	private static class AddPerson extends IconBasedToolbarAction<Person, Long>
	{
		private static final long serialVersionUID = 1L;

		AddPerson()
		{
			super(IconBasedRowAction.Icon.ADD, Model.of("New person"));
		}

		@Override
		protected void onClick(BaseDynamicDataTable<Person, Long, ?> table,
			AjaxRequestTarget target)
		{
		}
	}

	/** @return a table of 3 rows a page, without a grid's parts */
	private static TablePage plain(People people, Consumer<PeopleTable> settings)
	{
		List<AbstractColumn<Person, String>> columns = new ArrayList<>();
		columns.add(new BeanSelectionColumn<>());
		columns.add(new NameColumn());
		columns.add(new NumberColumn(people));
		columns.add(new GreetColumn(people));
		PeopleTable table = new PeopleTable(columns, people, false);
		table.setPageLinkCount(0).setNavigatorShownAlways(true);
		settings.accept(table);
		return new TablePage(table);
	}

	/** A person: its name and number follow its key. */
	static class Person implements Serializable, IIdentifiable<Long>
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
			return String.format(Locale.ROOT, "Person %03d", id * 37);
		}
	}

	/** The people, one key left out if any; greeting some of them is disabled. */
	static class People extends SortableDynamicDataProvider<Person, Long, String>
		implements
			IIdentifiableDynamicDataProvider<Person, Long>
	{
		private static final long serialVersionUID = 1L;

		private final List<Person> people = new ArrayList<>();

		private final Map<Long, String> disabled = new HashMap<>();

		People(int size, long missing)
		{
			super(Long.class);
			for (long id = 1; people.size() < size; id++)
			{
				if (id != missing)
				{
					people.add(new Person(id));
				}
			}
		}

		People disable(long key, String reason)
		{
			disabled.put(key, reason);
			return this;
		}

		@Override
		public Iterator<Person> iterator(long first, long count)
		{
			List<Person> sorted = new ArrayList<>(people);
			if (getSort() != null)
			{
				Comparator<Person> byName = Comparator.comparing(Person::getName);
				sorted.sort(getSort().isAscending() ? byName : byName.reversed());
			}
			return sorted.subList((int)first, (int)Math.min(first + count, sorted.size()))
				.iterator();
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

	/** The names, sortable. */
	private static class NameColumn extends PropertyColumn<Person, String>
	{
		private static final long serialVersionUID = 1L;

		NameColumn()
		{
			super(Model.of("Name"), "name", "name");
		}

		@Override
		public String getCssClass()
		{
			return "name";
		}
	}

	/** The numbers, the count of the people in the footer. */
	private static class NumberColumn extends AbstractColumn<Person, String>
		implements
			IFooterColumn<Person>
	{
		private static final long serialVersionUID = 1L;

		private final People people;

		NumberColumn(People people)
		{
			super(Model.of("Number"));
			this.people = people;
		}

		@Override
		public void populateItem(Item<ICellPopulator<Person>> item, String id,
			IModel<Person> row)
		{
			item.add(new Label(id, () -> row.getObject().getId()));
		}

		@Override
		public Component newFooter(String id)
		{
			return new Label(id, people::size);
		}

		@Override
		public String getCssClass()
		{
			return "number";
		}
	}

	/** The greetings, a button a row. */
	private static class GreetColumn extends AbstractColumn<Person, String>
		implements
			IRowActionColumn<Person>
	{
		private static final long serialVersionUID = 1L;

		private final Greet greet;

		GreetColumn(People people)
		{
			super(Model.of("Greet"));
			greet = new Greet(people);
		}

		@Override
		public void populateItem(Item<ICellPopulator<Person>> item, String id,
			IModel<Person> row)
		{
			item.add(new Label(id, () -> "<button type=\"button\" data-dt-action=\"greet\" " +
				"title=\"Say &quot;hello&quot; &amp; wave\">Greet " +
				Strings.escapeMarkup(row.getObject().getName()) + "</button>")
				.setEscapeModelStrings(false));
		}

		@Override
		public List<? extends IAjaxActionColumnContributor<Person>> getActionContributors()
		{
			return List.of(greet);
		}
	}

	/** Greets a person, but those the people disable. */
	private static class Greet implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		private final People people;

		Greet(People people)
		{
			this.people = people;
		}

		@Override
		public String getTemplate()
		{
			return "";
		}

		@Override
		public String getActionId()
		{
			return "greet";
		}

		@Override
		public boolean isEnabled(Person row)
		{
			return people.disabled.containsKey(row.getId()) == false;
		}

		@Override
		public IModel<String> getDisabledReason(Person row)
		{
			String reason = people.disabled.get(row.getId());
			return reason != null ? Model.of(reason) : null;
		}

		@Override
		public void onAction(Person row, AjaxRequestTarget target)
		{
		}
	}

	/** A table of the people, 3 a page. */
	static class PeopleTable extends BeanBasedDynamicDataTable<Person, Long, String>
	{
		private static final long serialVersionUID = 1L;

		private final boolean selectionBar;

		PeopleTable(List<? extends AbstractColumn<Person, String>> columns, People people,
			boolean selectionBar)
		{
			super("people", columns, people, 3);
			this.selectionBar = selectionBar;
		}

		@Override
		protected AbstractDynamicToolbar newSelectionToolbar(String id, ToolbarPosition position)
		{
			return new DynamicSelectionToolbar(id, this)
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onConfigure()
				{
					super.onConfigure();
					setVisible(isVisible() && selectionBar);
				}
			};
		}
	}

	/** A page of a table. */
	static class TablePage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		final PeopleTable table;

		TablePage(PeopleTable table)
		{
			super("<table wicket:id=\"people\"></table>");
			this.table = table;
			add(table);
		}
	}
}
