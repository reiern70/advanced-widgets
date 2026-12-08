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
import java.util.Iterator;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.Component;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.extensions.markup.html.repeater.data.grid.ICellPopulator;
import org.apache.wicket.extensions.markup.html.repeater.data.table.IColumn;
import org.apache.wicket.markup.html.TransparentWebMarkupContainer;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.list.Loop;
import org.apache.wicket.markup.html.list.LoopItem;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.markup.repeater.Item;
import org.apache.wicket.markup.repeater.RefreshingView;
import org.apache.wicket.markup.repeater.RepeatingView;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.request.Response;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.response.StringResponse;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.theme.LookBehavior;
import com.antiliacode.widgets.theme.LookPart;

/**
 * The rows of a {@link BeanBasedDynamicDataTable}, in its {@code <tbody>}: one {@code <tr>} per row
 * of the current page and one {@code <td>} per shown column, populated by the column. With a
 * {@link BaseDynamicDataTable#setBodyHeight body height}, the rows are in a table of their own, in
 * a body of that height, in a row spanning the table. The elements of a row carrying an action
 * that is not {@link IAjaxActionColumnContributor#isEnabled(Object) enabled} on it are written
 * disabled, with the reason, if any.
 */
class BeanRowsBody<T, K extends Serializable, S> extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The start tags of elements, their attributes in group 2. */
	private static final Pattern START_TAG = Pattern.compile(
		"<([a-zA-Z][a-zA-Z0-9-]*)" +
			"((?:\\s+[^\\s=/>]+(?:\\s*=\\s*(?:\"[^\"]*\"|'[^']*'|[^\\s\"'>]+))?)*)(\\s*/?)>");

	/** An attribute of a start tag: its name, then its value in one of groups 2 to 4. */
	private static final Pattern ATTRIBUTE = Pattern
		.compile("([^\\s=/>]+)(?:\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+)))?");

	private final BeanBasedDynamicDataTable<T, K, S> table;

	BeanRowsBody(String id, BeanBasedDynamicDataTable<T, K, S> table)
	{
		super(id);
		this.table = table;

		// the parts of the body of a height are transparent: the rows stay children of the body
		add(new Split("frame", LookPart.TABLE_BODY_ROW));
		add(new Split("cell", LookPart.TABLE_BODY_CELL).add(AttributeModifier.replace("colspan",
			() -> String.valueOf(table.getCellCount()))));
		add(new Split("scroller", LookPart.TABLE_BODY).add(AttributeModifier.replace(
			"data-dt-body-height",
			() -> table.getBodyHeight() + table.getBodyHeightUnits().getCssUnit())));
		add(new Split("rowsTable", LookPart.TABLE, LookPart.TABLE_ROWS));
		WebMarkupContainer columns = new WebMarkupContainer("columns")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(isSplit());
			}
		};
		columns.add(new Loop("column", table::getCellCount)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void populateItem(LoopItem item)
			{
			}
		});
		add(columns);
		add(new Split("rowsBody"));

		add(new RefreshingView<T>("rows")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Iterator<IModel<T>> getItemModels()
			{
				return table.getCurrentPageRowList()
					.stream()
					.map(row -> table.getProvider().model(row))
					.iterator();
			}

			@Override
			protected void populateItem(Item<T> item)
			{
				populateRow(item);
			}
		});
	}

	/** @return whether the rows are in a body of a height */
	private boolean isSplit()
	{
		return table.getBodyHeight() > 0;
	}

	private void populateRow(Item<T> item)
	{
		T row = item.getModelObject();
		K key = table.getProvider().keyOf(row);
		String formatted = table.getProvider().formatKey(key);
		long number = table.getFirstRowNumber() + item.getIndex();
		item.add(AttributeModifier.replace("id", table.getMarkupId() + "-row-" + formatted));
		item.add(AttributeModifier.replace("data-key", formatted));
		item.add(AttributeModifier.replace("data-number", number));
		Map<String, String> disabledActions = table.getDisabledActions(row);
		if (disabledActions.isEmpty() == false)
		{
			item.add(new DisabledActions(disabledActions));
		}
		item.add(new LookBehavior(
			item.getIndex() % 2 == 0 ? LookPart.TABLE_ROW_EVEN : LookPart.TABLE_ROW_ODD,
			table.isSelected(key) ? LookPart.TABLE_ROW_SELECTED : null));

		RepeatingView cells = new RepeatingView("cells");
		item.add(cells);
		int index = 0;
		for (IColumn<T, S> column : table.getVisibleColumns())
		{
			Item<ICellPopulator<T>> cell = new Item<>(cells.newChildId(), index++,
				Model.of(column));
			String cssClass = table.getColumnCssClass(column);
			if (cssClass != null)
			{
				cell.add(AttributeModifier.replace("class", cssClass));
			}
			cells.add(cell);
			column.populateItem(cell, "cell", item.getModel());
		}
		item.add(new WebMarkupContainer("filler").setVisible(table.hasFiller())
			.add(new LookBehavior(LookPart.TABLE_FILLER)));
	}

	/** @return the row's markup, the elements of the disabled actions marked disabled */
	static String disable(CharSequence markup, Map<String, String> disabled)
	{
		Matcher tag = START_TAG.matcher(markup);
		StringBuilder written = new StringBuilder();
		while (tag.find())
		{
			String action = null;
			Matcher attribute = ATTRIBUTE.matcher(tag.group(2));
			while (attribute.find())
			{
				if ("data-dt-action".equals(attribute.group(1)))
				{
					action = unescape(value(attribute));
				}
			}
			String reason = action != null ? disabled.get(action) : null;
			tag.appendReplacement(written,
				Matcher.quoteReplacement(reason != null ? disabledTag(tag, reason) : tag.group()));
		}
		tag.appendTail(written);
		return written.toString();
	}

	/** @return the start tag disabled */
	private static String disabledTag(Matcher tag, String reason)
	{
		StringBuilder attributes = new StringBuilder();
		boolean classed = false;
		Matcher attribute = ATTRIBUTE.matcher(tag.group(2));
		while (attribute.find())
		{
			String name = attribute.group(1);
			boolean described = name.equals("title") || name.equals("aria-description");
			if (name.equals("aria-disabled") || (reason.isEmpty() == false && described))
			{
				continue;
			}
			if (name.equals("class"))
			{
				classed = true;
				attributes.append(" class=\"")
					.append(Strings.escapeMarkup(
						unescape(value(attribute)).trim() + " " +
							BaseDynamicDataTable.DISABLED_ACTION_CSS_CLASS))
					.append('"');
				continue;
			}
			attributes.append(' ').append(attribute.group());
		}
		if (classed == false)
		{
			attributes.append(" class=\"").append(BaseDynamicDataTable.DISABLED_ACTION_CSS_CLASS)
				.append('"');
		}
		attributes.append(" aria-disabled=\"true\"");
		if (reason.isEmpty() == false)
		{
			CharSequence escaped = Strings.escapeMarkup(reason);
			attributes.append(" title=\"").append(escaped).append("\" aria-description=\"")
				.append(escaped).append('"');
		}
		return "<" + tag.group(1) + attributes + tag.group(3) + ">";
	}

	/** @return the value of an attribute, as written */
	private static String value(Matcher attribute)
	{
		for (int group = 2; group <= 4; group++)
		{
			if (attribute.group(group) != null)
			{
				return attribute.group(group);
			}
		}
		return "";
	}

	/** @return the text of an attribute's value, its character references read */
	private static String unescape(String value)
	{
		return Strings.unescapeMarkup(value).toString();
	}

	/** A part of the body of a height, which a body without leaves out, keeping its content. */
	private class Split extends TransparentWebMarkupContainer
	{
		private static final long serialVersionUID = 1L;

		Split(String id, LookPart... parts)
		{
			super(id);
			if (parts.length > 0)
			{
				add(new LookBehavior(parts));
			}
		}

		@Override
		protected void onConfigure()
		{
			super.onConfigure();
			setRenderBodyOnly(isSplit() == false);
		}
	}

	/** Marks the elements of a row's disabled actions disabled. */
	private static class DisabledActions extends Behavior
	{
		private static final long serialVersionUID = 1L;

		private final Map<String, String> disabled;

		private transient Response original;

		DisabledActions(Map<String, String> disabled)
		{
			this.disabled = disabled;
		}

		@Override
		public void beforeRender(Component component)
		{
			RequestCycle cycle = component.getRequestCycle();
			original = cycle.getResponse();
			cycle.setResponse(new StringResponse());
		}

		@Override
		public void afterRender(Component component)
		{
			RequestCycle cycle = component.getRequestCycle();
			CharSequence markup = ((StringResponse)cycle.getResponse()).getBuffer();
			cycle.setResponse(original);
			original = null;
			cycle.getResponse().write(disable(markup, disabled));
		}
	}
}
