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

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.markup.html.TransparentWebMarkupContainer;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.list.Loop;
import org.apache.wicket.markup.html.list.LoopItem;
import org.apache.wicket.markup.html.panel.Panel;

import com.antiliacode.widgets.theme.LookBehavior;
import com.antiliacode.widgets.theme.LookPart;

abstract class RowsBody extends Panel
{
	private static final long serialVersionUID = 1L;

	private final BaseDynamicDataTable<?, ?, ?> table;

	RowsBody(String id, BaseDynamicDataTable<?, ?, ?> table)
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
	}

	private boolean isSplit()
	{
		return table.getBodyHeight() > 0;
	}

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
}
