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

import java.util.Map;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.list.Loop;
import org.apache.wicket.markup.html.list.LoopItem;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;

import com.antiliacode.widgets.theme.LookBehavior;
import com.antiliacode.widgets.theme.LookPart;

/** The links to the pages of a table rendered on the server. */
class PageLinks extends Panel
{
	private static final long serialVersionUID = 1L;

	private static final int PAGES = 10;

	private final BaseDynamicDataTable<?, ?, ?> table;

	PageLinks(String id, BaseDynamicDataTable<?, ?, ?> table)
	{
		super(id);
		this.table = table;

		add(link("first", BaseDynamicDataTable.FIRST_PAGE_ACTION, "PagingNavigator.first",
			"Go to first page", true));
		add(link("previous", BaseDynamicDataTable.PREVIOUS_PAGE_ACTION,
			"PagingNavigator.previous", "Go to previous page", true));
		add(new Loop("pages", this::countLinked)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void populateItem(LoopItem item)
			{
				long page = firstLinked() + item.getIndex();
				ActionLink link = new ActionLink("page", table,
					Model.of(BaseDynamicDataTable.PAGE_ACTION + ":" + page), true)
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected void onConfigure()
					{
						super.onConfigure();
						setEnabled(page != table.getCurrentPage());
					}
				};
				link.add(AttributeModifier.replace("title", getString("PagingNavigation.page",
					Model.ofMap(Map.of("page", page + 1)), "Go to page ${page}")));
				link.add(AttributeModifier.replace("aria-current",
					() -> page == table.getCurrentPage() ? "page" : null));
				link.add(new Label("number", page + 1));
				link.add(new LookBehavior(LookPart.TABLE_PAGE_LINK));
				item.add(link);
				item.add(new LookBehavior(LookPart.TABLE_PAGE));
			}
		});
		add(link("next", BaseDynamicDataTable.NEXT_PAGE_ACTION, "PagingNavigator.next",
			"Go to next page", false));
		add(link("last", BaseDynamicDataTable.LAST_PAGE_ACTION, "PagingNavigator.last",
			"Go to last page", false));
	}

	private ActionLink link(String id, String action, String title, String defaultTitle,
		boolean back)
	{
		ActionLink link = new ActionLink(id, table, Model.of(action), true)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setEnabled(back ? table.getCurrentPage() > 0
					: table.getCurrentPage() < table.getPageCount() - 1);
			}
		};
		link.add(AttributeModifier.replace("title", new IModel<String>()
		{
			private static final long serialVersionUID = 1L;

			@Override
			public String getObject()
			{
				return getString(title, null, defaultTitle);
			}
		}));
		link.add(new LookBehavior(LookPart.TABLE_PAGE_LINK));
		return link;
	}

	private int countLinked()
	{
		int count = table instanceof BeanBasedDynamicDataTable<?, ?, ?> bean
			? bean.getPageLinkCount() : PAGES;
		return (int)Math.min(count, table.getPageCount());
	}

	private long firstLinked()
	{
		long count = countLinked();
		return Math.max(0, Math.min(table.getCurrentPage() - count / 2,
			table.getPageCount() - count));
	}
}
