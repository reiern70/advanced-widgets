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
import java.util.List;

import org.apache.wicket.Component;
import org.apache.wicket.core.request.handler.IPartialPageRequestHandler;
import org.apache.wicket.extensions.markup.html.repeater.data.table.AbstractColumn;
import org.apache.wicket.extensions.markup.html.repeater.data.table.IColumn;
import org.apache.wicket.extensions.markup.html.repeater.data.table.IStyledColumn;
import org.apache.wicket.extensions.markup.html.repeater.data.table.export.IExportableColumn;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.lang.Args;


/**
 * A dynamic data table whose rows are rendered on the server, by Wicket components, the way a
 * {@link org.apache.wicket.extensions.markup.html.repeater.data.table.DataTable} renders them. It
 * looks and behaves like a {@link JsonBasedDynamicDataTable}: the toolbars, paging, sorting,
 * selection, overlay, body height and the resizing, moving and hiding of columns are those of
 * {@link BaseDynamicDataTable}.
 * <p>
 * The columns are Wicket's {@link IColumn}s: each cell is populated by
 * {@link IColumn#populateItem(org.apache.wicket.markup.repeater.Item, String, IModel)} with the
 * row's {@link IDynamicDataProvider#model(Object) model}, the header is
 * {@link IColumn#getHeader(String)}, a column is sortable by its
 * {@link IColumn#getSortProperty() sort property}, styled by {@link IStyledColumn#getCssClass()}
 * and exported to CSV and Excel if it is an {@link IExportableColumn}, an
 * {@link IExportFormatColumn} giving its cells a number format in Excel. A column the user must
 * not resize is marked {@link IFixedWidthColumn};
 * {@link com.antiliacode.widgets.table.IMovableColumn} and
 * {@link IHideableColumn} mark the columns the user can move and hide, and an
 * {@link IFooterColumn} has a value, such as a total, in the footer row under the rows.
 * {@link BeanSelectionColumn}, {@link BeanRowNumberColumn}
 * and {@link BeanActionsColumn} are the counterparts of {@link SelectionColumn},
 * {@link RowNumberColumn} and a {@link CompoundDynamicColumn} of row actions.
 * <p>
 * Changing the page, sorting or {@link #refresh(IPartialPageRequestHandler) refreshing} renders
 * the rows again via Ajax, and the footer, not the whole table.
 * <p>
 * The server writes the whole table in the markup of the data table of {@code @antilia/rendered},
 * whose module sends the actions of its links, buttons and checkboxes to the table.
 *
 * @param <T>
 *            the type of the rows
 * @param <K>
 *            the type of the keys of the rows
 * @param <S>
 *            the type of the sort properties
 * @since 11.0.0
 */
public class BeanBasedDynamicDataTable<T, K extends Serializable, S>
	extends
		BaseDynamicDataTable<T, K, IColumn<T, S>>
{
	private static final long serialVersionUID = 1L;

	private int pageLinkCount = 10;

	private boolean navigatorShownAlways;

	/**
	 * @param id
	 *            component id
	 * @param columns
	 *            the columns, in display order, all of them shown
	 * @param provider
	 *            supplies the rows and resolves them back from their keys
	 * @param rowsPerPage
	 *            the number of rows shown on a page
	 */
	@SuppressWarnings("unchecked")
	public BeanBasedDynamicDataTable(String id, List<? extends IColumn<T, S>> columns,
		IDynamicDataProvider<T, K> provider, long rowsPerPage)
	{
		super(id, columns, provider, rowsPerPage);
		for (IColumn<T, S> column : getColumns())
		{
			if (column instanceof IRowActionColumn<?> actions)
			{
				for (IAjaxActionColumnContributor<?> contributor : actions.getActionContributors())
				{
					addActionContributor((IAjaxActionColumnContributor<T>)contributor);
				}
			}
		}
	}

	@Override
	protected Component newRowsBody(String id)
	{
		return new BeanRowsBody<>(id, this).setOutputMarkupId(true);
	}

	/**
	 * Renders the rows again and has the browser lay them out.
	 */
	@Override
	protected void refreshRows(IPartialPageRequestHandler target)
	{
		target.add(getRowsBody());
	}

	@Override
	public final boolean isRenderedOnServer()
	{
		return true;
	}

	/** @return how many pages around the current one the navigation links to, 10 by default */
	public int getPageLinkCount()
	{
		return pageLinkCount;
	}

	/** Sets how many pages around the current one the navigation links to, 0 for none. */
	public BeanBasedDynamicDataTable<T, K, S> setPageLinkCount(int pageLinkCount)
	{
		this.pageLinkCount = Args.withinRange(0, Integer.MAX_VALUE, pageLinkCount,
			"pageLinkCount");
		return this;
	}

	/** @return whether the navigation shows for one page or none too, false by default */
	public boolean isNavigatorShownAlways()
	{
		return navigatorShownAlways;
	}

	/** Sets whether the navigation shows for one page or none too. */
	public BeanBasedDynamicDataTable<T, K, S> setNavigatorShownAlways(boolean navigatorShownAlways)
	{
		this.navigatorShownAlways = navigatorShownAlways;
		return this;
	}

	/**
	 * @return {@code null}: the columns are known by their index
	 */
	@Override
	protected String getDeclaredColumnId(IColumn<T, S> column)
	{
		return null;
	}

	@Override
	protected Component newHeader(String id, IColumn<T, S> column)
	{
		return column.getHeader(id);
	}

	/**
	 * @return whether the column is an {@link IFooterColumn}
	 */
	@Override
	protected boolean hasFooter(IColumn<T, S> column)
	{
		return column instanceof IFooterColumn;
	}

	/**
	 * @return the {@link IFooterColumn#newFooter(String) footer} of an {@link IFooterColumn}
	 */
	@Override
	protected Component newFooter(String id, IColumn<T, S> column)
	{
		return column instanceof IFooterColumn<?> footer ? footer.newFooter(id) : null;
	}

	/**
	 * @return the display model of an {@link IExportableColumn} or an {@link AbstractColumn},
	 *         else an empty text
	 */
	@Override
	protected IModel<String> getColumnTitle(IColumn<T, S> column)
	{
		if (column instanceof IExportableColumn<T, S> exportable)
		{
			return exportable.getDisplayModel();
		}
		if (column instanceof AbstractColumn<T, S> abstractColumn)
		{
			return abstractColumn.getDisplayModel();
		}
		return Model.of("");
	}

	@Override
	protected String getColumnCssClass(IColumn<T, S> column)
	{
		return column instanceof IStyledColumn<T, S> styled ? styled.getCssClass() : null;
	}

	/**
	 * @return whether the column is not an {@link IFixedWidthColumn}
	 */
	@Override
	protected boolean isColumnResizable(IColumn<T, S> column)
	{
		return column instanceof IFixedWidthColumn == false;
	}

	@Override
	protected Object getSortProperty(IColumn<T, S> column)
	{
		return column.isSortable() ? column.getSortProperty() : null;
	}

	@Override
	protected boolean isColumnExportable(IColumn<T, S> column)
	{
		return column instanceof IExportableColumn;
	}

	/**
	 * @return the {@link IExportFormatColumn#getExportFormat() export format} of an
	 *         {@link IExportFormatColumn}, {@code null} for the other columns
	 */
	@Override
	protected String getColumnExportFormat(IColumn<T, S> column)
	{
		return column instanceof IExportFormatColumn formatted ? formatted.getExportFormat()
			: null;
	}

	/**
	 * @return the {@link IFooterColumn#getFooterExportValue() footer export value} of each
	 *         {@link IFooterColumn}, {@code null} for the other columns
	 */
	@Override
	protected List<Object> getFooterExportValues(List<IColumn<T, S>> columns)
	{
		List<Object> values = new ArrayList<>();
		for (IColumn<T, S> column : columns)
		{
			values.add(column instanceof IFooterColumn<?> footer ? footer.getFooterExportValue()
				: null);
		}
		return values;
	}

	@Override
	protected Object getColumnExportValue(IColumn<T, S> column, T row)
	{
		IModel<?> value = ((IExportableColumn<T, S>)column).getDataModel(
			getProvider().model(row));
		try
		{
			return value != null ? value.getObject() : null;
		}
		finally
		{
			if (value != null)
			{
				value.detach();
			}
		}
	}
}
