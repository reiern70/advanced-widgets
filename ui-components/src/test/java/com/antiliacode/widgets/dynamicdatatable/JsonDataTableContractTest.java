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
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.dynamicdatatable.BeanDataTableContractTest.People;
import com.antiliacode.widgets.dynamicdatatable.BeanDataTableContractTest.Person;

class JsonDataTableContractTest extends WicketTestCase
{
	@Test
	void writesTheStatesOfRowsAsJsonAsTheirFixtures()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		Map<String, Supplier<? extends WebPage>> pages = new HashMap<>();
		pages.put("json-paged.html", () -> {
			TablePage page = new TablePage(new Counted(900).hide(3L).disable(1L, "Busy now"));
			tester.startPage(page);
			TableClicks.send(tester, page.table, BaseDynamicDataTable.SELECT_ACTION, "2", null);
			return page;
		});
		pages.put("json-empty.html", () -> new TablePage(new Counted(0)));
		pages.put("json-filled.html", ContactsPage::new);
		ContractFixtures.checkWrittenStates(tester, "data-table",
			List.of("json-paged", "json-empty", "json-filled"), pages, Locale.ENGLISH);
	}

	/** A row whose values fill a class, links and the clipboard's text. */
	public record Contact(Long id, String name, String email, String phone, String status, String page)
		implements
			IIdentifiable<Long>, Serializable
	{
		@Override
		public Long getId()
		{
			return id;
		}

		public String getName()
		{
			return name;
		}

		public String getEmail()
		{
			return email;
		}

		public String getPhone()
		{
			return phone;
		}

		public String getStatus()
		{
			return status;
		}

		public String getPage()
		{
			return page;
		}
	}

	static class ContactsPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		ContactsPage()
		{
			super("<table wicket:id=\"people\"></table>");
			List<Contact> contacts = List.of(
				new Contact(1L, "Ana", "ana@example.com", "555-0101", "vip", "/people/1"),
				new Contact(2L, "Ben", "ben@example.com", "555-0102 & 3", "new member", "javascript:alert(1)"),
				new Contact(3L, "Cy", "cy@example.com", "", "", "https://elsewhere.example/3"));
			List<IDynamicColumn<Contact>> columns = new ArrayList<>();
			columns.add(new DynamicColumn<Contact>(Model.of("Name"), "{{name}}").setCssClass("name"));
			columns.add(new DynamicColumn<>(Model.of("Contact"), "<a class=\"mail\" href=\"mailto:{{email}}\">" +
				"{{email}}</a> <a class=\"status {{status}}\" href=\"{{page}}\">Page</a> <span data-antilia-copy=" +
				"\"{{phone}}\">{{phone}}<template><span " +
				"class=\"antilia-clipboard-copied\" aria-hidden=\"true\"></span></template></span>"));
			add(new JsonBasedDynamicDataTable<>("people", columns,
				new ListDynamicDataProvider<>(Long.class, Model.ofList(contacts)), 3));
		}
	}

	static class Counted extends People implements IFooterDataProvider
	{
		private static final long serialVersionUID = 1L;

		final Set<Long> hidden = new HashSet<>();

		final Map<Long, String> disabled = new HashMap<>();

		Counted(int size)
		{
			super(size, 0);
		}

		Counted hide(long key)
		{
			hidden.add(key);
			return this;
		}

		@Override
		Counted disable(long key, String reason)
		{
			disabled.put(key, reason);
			return this;
		}

		@Override
		public Object footer()
		{
			return Map.of("count", size());
		}
	}

	static class Greet implements IAjaxActionColumnContributor<Person>
	{
		private static final long serialVersionUID = 1L;

		private final Counted people;

		Greet(Counted people)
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
		public boolean isVisible(Person row)
		{
			return people.hidden.contains(row.getId()) == false;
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

	static class PeopleTable extends JsonBasedDynamicDataTable<Person, Long>
	{
		private static final long serialVersionUID = 1L;

		PeopleTable(Counted people)
		{
			this(people, columns());
		}

		PeopleTable(Counted people, List<IDynamicColumn<Person>> columns)
		{
			super("people", columns, people, 3);
			addActionContributor(new Greet(people));
			setPageLinkCount(0).setNavigatorShownAlways(true);
		}

		static List<IDynamicColumn<Person>> columns()
		{
			List<IDynamicColumn<Person>> columns = new ArrayList<>();
			columns.add(new SelectionColumn<>());
			columns.add(new SortableDynamicColumn<>(new DynamicColumn<Person>(Model.of("Name"),
				"<span title=\"{{name}}, row {{@number}}\">{{name}}</span>").setCssClass("name"),
				"name"));
			columns.add(new RowNumberColumn<Person>(Model.of("Number")).setCssClass("number")
				.setFooterTemplate("{{count}}"));
			columns.add(new DynamicColumn<>(Model.of("Greet"), "<button type=\"button\" " +
				"data-dt-action=\"greet\" title=\"Say &quot;hello&quot; &amp; wave\">Greet {{name}}</button>"));
			return columns;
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
					setVisible(false);
				}
			};
		}
	}

	static class TablePage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		final PeopleTable table;

		TablePage(Counted people)
		{
			this(new PeopleTable(people));
		}

		TablePage(PeopleTable table)
		{
			super("<table wicket:id=\"people\"></table>");
			this.table = table;
			add(table);
		}
	}
}
