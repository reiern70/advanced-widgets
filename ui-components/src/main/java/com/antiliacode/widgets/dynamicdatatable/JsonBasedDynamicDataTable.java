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

import java.io.IOException;
import java.io.Serializable;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.behavior.AbstractAjaxBehavior;
import org.apache.wicket.core.request.handler.IPartialPageRequestHandler;
import org.apache.wicket.extensions.markup.html.repeater.data.sort.ISortState;
import org.apache.wicket.extensions.markup.html.repeater.util.SingleSortState;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.MarkupStream;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.Url;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.request.handler.TextRequestHandler;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.ScriptJson;
import com.antiliacode.widgets.table.IMovableColumn;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;
import com.github.openjson.JSONTokener;

/**
 * A dynamic data table whose body is rendered in the browser from JSON, instead of by Wicket
 * components.
 * <p>
 * Wicket renders the {@code <table>}, its header and the rows of the first load from the
 * columns' templates; further rows come as JSON, either pulled from the table's own endpoint (on
 * {@link #refresh(IPartialPageRequestHandler)} and, optionally, {@link #setPollInterval(Duration)
 * periodically}) or pushed by the application, for example over a web socket with an
 * {@link IWebSocketLightWeightMessage}, and the browser fills a row template with them. A table
 * with another {@link #setTemplateEngine template engine}, a raw {@code {{{path}}}} or a message
 * type of its own has its rows rendered in the browser by the engine instead. Links in the cells
 * are plain markup, not components, whose {@code data-dt-action} attributes the table dispatches;
 * see {@link BaseDynamicDataTable}.
 * <p>
 * Action contributors are registered from the {@link CompoundDynamicColumn}s the table is given,
 * and with {@link #addActionContributor(IAjaxActionColumnContributor)} for contributors used in
 * other columns.
 * <p>
 * The endpoint serves the rows of the current page. When a reload finds that the number of rows or
 * the current page has changed, the browser has the toolbars re-rendered. Rows pushed by the
 * application are shown as they are.
 * <p>
 * By default the endpoint is the page itself, an Ajax behavior of the table
 * ({@link RowsSource#PAGE}). With {@link #setRowsSource(RowsSource) RowsSource.RESOURCE} the
 * browser fetches the rows from a {@link JsonRowsResource} the application mounted and gave the
 * table with {@link #setRowsResource(ResourceReference)}: a stateless request that does not touch
 * the page, with the paging, the sort and the parameters of
 * {@link #addRowsParameters(PageParameters)} in its URL. Paging, sorting and selecting still go
 * through the page; scrolling infinitely loads the further rows from the page.
 * <p>
 * With an {@link ISortableDynamicDataProvider}, the header of every {@link ISortableDynamicColumn}
 * sorts the rows. A {@link SortableDynamicColumn} is hideable and movable if the column it wraps
 * is.
 * <p>
 * The columns with a {@link IDynamicColumn#getFooterTemplate() footer template} have a value in
 * the footer row under the rows, such as a total: the browser fills their templates with the
 * table's {@link #getFooterData() footer data}, which comes with the rows, from the provider if it
 * is an {@link IFooterDataProvider}.
 * <p>
 * The column templates are written into the page as markup and have to be authored by the
 * developer; see {@link IDynamicColumn}. Every property the {@link #setJsonSerializer serializer}
 * produces for a row is sent to the browser.
 *
 * @param <T>
 *            the type of the rows
 * @param <K>
 *            the type of the keys of the rows
 * @since 11.0.0
 */
public class JsonBasedDynamicDataTable<T, K extends Serializable>
	extends
		BaseDynamicDataTable<T, K, IDynamicColumn<T>>
{
	private static final long serialVersionUID = 1L;

	/** The parameter asking the data endpoint for the next page of rows, scrolling infinitely. */
	private static final String MORE_PARAMETER = "more";

	static final String ROWS_CALL = "antilia-table-rows";

	private static final String TOP_CALL = "/antilia/call/antilia-table-top";

	private static final long POLL_LEAST = 1000;

	private static final long POLL_MOST = 9_999_999;

	/**
	 * Where the browser fetches the rows of the table from.
	 */
	public enum RowsSource
	{
		/** An Ajax behavior of the table, on the page: the default. */
		PAGE,

		/** A mounted {@link JsonRowsResource}, see {@link #setRowsResource(ResourceReference)}. */
		RESOURCE
	}

	private final Map<String, IWebSocketMessageType> messageTypes = new LinkedHashMap<>();

	private RowsSource rowsSource = RowsSource.PAGE;

	private ResourceReference rowsResource;

	private final DataBehavior dataBehavior;

	private ITemplateEngine templateEngine = BuiltInTemplateEngine.INSTANCE;

	private IJsonSerializer jsonSerializer;

	private Duration pollInterval;

	private boolean pushEnabled;

	private Boolean rendered;

	private long renderedItemCount = -1;

	private long renderedFirst = -1;

	private transient Object footerJson;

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
	public JsonBasedDynamicDataTable(String id, List<? extends IDynamicColumn<T>> columns,
		IDynamicDataProvider<T, K> provider, long rowsPerPage)
	{
		super(id, columns, provider, rowsPerPage);

		for (IDynamicColumn<T> column : getColumns())
		{
			IDynamicColumn<T> unwrapped = unwrap(column);
			if (unwrapped instanceof IRowActionColumn<?> actions)
			{
				for (IAjaxActionColumnContributor<?> contributor : actions.getActionContributors())
				{
					addActionContributor((IAjaxActionColumnContributor<T>)contributor);
				}
			}
			if (unwrapped instanceof CompoundDynamicColumn<T> compound)
			{
				for (IDynamicColumnContributor<T> contributor : compound.getContributors())
				{
					if (contributor instanceof IAjaxActionColumnContributor<T> actionContributor)
					{
						addActionContributor(actionContributor);
					}
				}
			}
		}

		addMessageType(UpdateRowsMessageType.INSTANCE);
		addMessageType(RefreshMessageType.INSTANCE);
		addMessageType(UpdateRowMessageType.INSTANCE);

		add(dataBehavior = new DataBehavior());
	}

	/**
	 * @return where the browser fetches the rows from, {@link RowsSource#PAGE} by default
	 */
	public RowsSource getRowsSource()
	{
		return rowsSource;
	}

	/**
	 * @param rowsSource
	 *            where the browser fetches the rows from; {@link RowsSource#RESOURCE} needs
	 *            {@link #setRowsResource(ResourceReference) a resource}
	 * @return {@code this}
	 */
	public JsonBasedDynamicDataTable<T, K> setRowsSource(RowsSource rowsSource)
	{
		this.rowsSource = Args.notNull(rowsSource, "rowsSource");
		return this;
	}

	/**
	 * @return the mounted {@link JsonRowsResource} serving the rows with
	 *         {@link RowsSource#RESOURCE}, {@code null} if none was given
	 */
	public ResourceReference getRowsResource()
	{
		return rowsResource;
	}

	/**
	 * @param rowsResource
	 *            the mounted {@link JsonRowsResource} serving the rows with
	 *            {@link RowsSource#RESOURCE}
	 * @return {@code this}
	 */
	public JsonBasedDynamicDataTable<T, K> setRowsResource(ResourceReference rowsResource)
	{
		this.rowsResource = rowsResource;
		return this;
	}

	/**
	 * Adds the parameters the {@link JsonRowsResource} needs besides the paging and the sort, for
	 * example a filter, to the URL the browser fetches the rows from with
	 * {@link RowsSource#RESOURCE}. Adds nothing by default.
	 *
	 * @param parameters
	 *            the parameters of the URL
	 */
	protected void addRowsParameters(PageParameters parameters)
	{
	}

	/**
	 * @return whether the browser fetches the rows from the {@link #getRowsResource() resource}
	 */
	private boolean isFromResource()
	{
		if (rowsSource != RowsSource.RESOURCE)
		{
			return false;
		}
		if (rowsResource == null)
		{
			throw new IllegalStateException(
				"A table whose rows come from a resource needs setRowsResource(...): " + this);
		}
		return true;
	}

	/**
	 * @return the URL of the {@link #getRowsResource() resource} serving the rows of the current
	 *         page, sorted as the table is
	 */
	private String rowsResourceUrl()
	{
		return rowsResourceUrl(true);
	}

	private String rowsResourceUrl(boolean paged)
	{
		PageParameters parameters = new PageParameters();
		if (paged)
		{
			parameters.set(JsonRowsResource.FIRST, getCurrentPage() * getItemsPerPage());
			parameters.set(JsonRowsResource.COUNT, getItemsPerPage());
		}
		ISortState<Object> state = getSortState();
		if (state instanceof SingleSortState<Object> single && single.getSort() != null)
		{
			parameters.set(JsonRowsResource.SORT, single.getSort().getProperty());
			parameters.set(JsonRowsResource.ASCENDING, single.getSort().isAscending());
		}
		addRowsParameters(parameters);
		Url url = getRequestCycle().mapUrlFor(rowsResource, parameters);
		// a full URL, as the page and an Ajax response would resolve a relative one differently
		return getRequestCycle().getUrlRenderer().renderFullUrl(url);
	}

	/**
	 * @return the selected rows of the current page, which a {@link JsonRowsResource} does not
	 *         know, by their formatted keys
	 */
	private JSONArray selectedKeysOfPage()
	{
		JSONArray keys = new JSONArray();
		for (K key : getCurrentPageKeys())
		{
			if (isSelected(key))
			{
				keys.put(getProvider().formatKey(key));
			}
		}
		return keys;
	}

	private static <T> IDynamicColumn<T> unwrap(IDynamicColumn<T> column)
	{
		return column instanceof SortableDynamicColumn<T, ?> sortable ? sortable.getColumn()
			: column;
	}

	/**
	 * Registers the browser-side function handling the messages of a type pushed to this table.
	 * {@link UpdateRowsMessageType}, {@link UpdateRowMessageType} and {@link RefreshMessageType}
	 * are registered already.
	 *
	 * @param messageType
	 *            the message type
	 * @return {@code this}
	 * @throws IllegalArgumentException
	 *             if another message type is registered with the same id
	 * @deprecated the table's rows are then rendered in the browser by the template engine
	 */
	@Deprecated
	public JsonBasedDynamicDataTable<T, K> addMessageType(IWebSocketMessageType messageType)
	{
		Args.notNull(messageType, "messageType");
		String typeId = Args.notEmpty(messageType.getTypeId(), "typeId");
		IWebSocketMessageType registered = messageTypes.putIfAbsent(typeId, messageType);
		rendered = null;
		if (registered != null && registered != messageType)
		{
			throw new IllegalArgumentException(
				"Another message type is already registered as '" + typeId + "'");
		}
		return this;
	}

	@Override
	protected Component newRowsBody(String id)
	{
		return isRenderedOnServer() ? new JsonRowsBody(id, this) : new WebMarkupContainer(id);
	}

	@Override
	public boolean isRenderedOnServer()
	{
		if (rendered == null)
		{
			rendered = templateEngine == BuiltInTemplateEngine.INSTANCE &&
				messageTypes.values().stream().allMatch(type -> type == UpdateRowsMessageType.INSTANCE ||
					type == RefreshMessageType.INSTANCE || type == UpdateRowMessageType.INSTANCE) &&
				getColumns().stream().allMatch(this::isConverted);
		}
		return rendered;
	}

	private boolean isConverted(IDynamicColumn<T> column)
	{
		String footer = column.getFooterTemplate(this);
		return RowTemplate.cell(null, column.getTemplate(this)) != null &&
			(footer == null || RowTemplate.cell(null, footer) != null);
	}

	@Override
	boolean takesRowsAsJson()
	{
		return true;
	}

	String rowsMarkup()
	{
		List<RowTemplate.Element> cells = new ArrayList<>();
		for (IDynamicColumn<T> column : getVisibleColumns())
		{
			cells.add(RowTemplate.cell(column.getCssClass(), column.getTemplate(this)));
		}
		if (hasFiller())
		{
			cells.add(RowTemplate.filler(Looks.of(this).getPartClasses(LookPart.TABLE_FILLER)));
		}
		RowTemplate template = RowTemplate.of(cells);
		renderedItemCount = getItemCount();
		renderedFirst = getCurrentPage() * getItemsPerPage();
		StringBuilder written = new StringBuilder("<template class=\"ant-data-table-row-template\"");
		attribute(written, "data-dt-rows", rowsUrl());
		attribute(written, "data-dt-first", String.valueOf(renderedFirst));
		attribute(written, "data-dt-count",
			String.valueOf(Math.min(JsonRowsResource.MAX_COUNT, getItemsPerPage())));
		attribute(written, "data-dt-item-count", String.valueOf(renderedItemCount));
		attribute(written, "data-dt-recount", RECOUNT_ACTION);
		if (pollInterval != null)
		{
			attribute(written, "data-dt-poll", String.valueOf(
				Math.max(POLL_LEAST, Math.min(POLL_MOST, pollInterval.toMillis()))));
		}
		written.append('>').append(template.template()).append("</template>");
		JSONArray entries = new JSONArray(
			getJsonSerializer().toJson(toRowEntries(getCurrentPageRowList(), getFirstRowNumber())));
		String selected = Looks.of(this).getCssClass(LookPart.TABLE_ROW_SELECTED);
		List<String> classes = Arrays.asList(
			(Strings.isEmpty(selected) ? "selected" : selected.trim()).split("\\s+"));
		for (int index = 0; index < entries.length(); index++)
		{
			template.writeRow(written, entries.getJSONObject(index), index, classes);
		}
		if (isInfiniteScroll() && getShownRowCount() < getItemCount())
		{
			written.append("<tr class=\"ant-data-table-more\"><td colspan=\"").append(getCellCount())
				.append("\"><a data-dt-action=\"").append(MORE_ACTION).append("\">")
				.append(Strings.escapeMarkup(getString("DynamicDataTable.more", null, "Show more")))
				.append("</a></td></tr>");
		}
		onRowsSent(getCurrentPageKeys());
		return written.toString();
	}

	private static void attribute(StringBuilder written, String name, String value)
	{
		written.append(' ').append(name).append("=\"").append(Strings.escapeMarkup(value)).append('"');
	}

	private String rowsUrl()
	{
		return rowsSource == RowsSource.RESOURCE && isInfiniteScroll() == false
			? rowsResourceUrl(false) : dataBehavior.getCallbackUrl().toString();
	}

	@Override
	void recount(AjaxRequestTarget target)
	{
		forgetRows();
		refreshToolbars(target);
		refreshFooter(target);
		if (getItemCount() != renderedItemCount ||
			getCurrentPage() * getItemsPerPage() != renderedFirst)
		{
			refreshRows(target);
		}
	}

	@Override
	String getFooterField(IDynamicColumn<T> column)
	{
		RowTemplate.Element cell = isRenderedOnServer()
			? RowTemplate.cell(null, column.getFooterTemplate(this)) : null;
		return cell != null ? RowTemplate.field(cell) : null;
	}

	@Override
	protected Component newFooter(String id, IDynamicColumn<T> column)
	{
		if (isRenderedOnServer() == false)
		{
			return null;
		}
		return new WebMarkupContainer(id)
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onComponentTagBody(MarkupStream markupStream, ComponentTag openTag)
			{
				RowTemplate.Element cell = RowTemplate.cell(null, column.getFooterTemplate(JsonBasedDynamicDataTable.this));
				replaceComponentTagBody(markupStream, openTag,
					cell != null ? RowTemplate.content(RowTemplate.fillFooter(cell, footerJson())) : "");
			}
		};
	}

	private Object footerJson()
	{
		if (footerJson == null)
		{
			footerJson = new JSONTokener(getJsonSerializer().toJson(getFooterData())).nextValue();
		}
		return footerJson;
	}

	@Override
	protected void onDetach()
	{
		footerJson = null;
		super.onDetach();
	}

	@Override
	protected void refreshRows(IPartialPageRequestHandler target)
	{
		if (isRenderedOnServer())
		{
			target.add(getRowsBody());
			if (takeScrollToTop())
			{
				target.appendJavaScript("Wicket.Event.publish(" + ScriptJson.quote(TOP_CALL) + ", " +
					ScriptJson.of(new JSONObject().put("id", getMarkupId())) + ");");
			}
			return;
		}
		if (isFromResource())
		{
			target.appendJavaScript("if (" + getVarName() + ") { " + getVarName() + ".reload(" +
				ScriptJson.of(resourceState()) + "); }");
			onRowsSent(getCurrentPageKeys());
			return;
		}
		target.appendJavaScript("if (" + getVarName() + ") { " + getVarName() + ".update(" +
			ScriptJson.escape(currentPageJson()) + "); }");
	}

	/**
	 * @return what the browser needs to fetch the rows of the current page from the resource:
	 *         its URL, the selected rows and whether to scroll back to the first row
	 */
	private JSONObject resourceState()
	{
		JSONObject state = new JSONObject();
		state.put("dataUrl", rowsResourceUrl());
		state.put("selectedKeys", selectedKeysOfPage());
		if (takeScrollToTop())
		{
			state.put("top", true);
		}
		return state;
	}

	/**
	 * @return whether the user can hide the column: whether it, or the column a
	 *         {@link SortableDynamicColumn} wraps, implements {@link IHideableColumn}
	 */
	@Override
	public boolean isHideable(IDynamicColumn<T> column)
	{
		return unwrap(column) instanceof IHideableColumn;
	}

	/**
	 * @return whether the user can move the column: whether it, or the column a
	 *         {@link SortableDynamicColumn} wraps, implements {@link IMovableColumn}
	 */
	@Override
	public boolean isMovable(IDynamicColumn<T> column)
	{
		return unwrap(column) instanceof IMovableColumn;
	}

	@Override
	protected String getDeclaredColumnId(IDynamicColumn<T> column)
	{
		return column.getId();
	}

	@Override
	protected Component newHeader(String id, IDynamicColumn<T> column)
	{
		return column.newHeader(id);
	}

	@Override
	protected IModel<String> getColumnTitle(IDynamicColumn<T> column)
	{
		return column.getHeader();
	}

	@Override
	protected String getColumnCssClass(IDynamicColumn<T> column)
	{
		return column.getCssClass();
	}

	/**
	 * @return whether the column has a {@link IDynamicColumn#getFooterTemplate(JsonBasedDynamicDataTable)
	 *         footer template}
	 */
	@Override
	protected boolean hasFooter(IDynamicColumn<T> column)
	{
		return column.getFooterTemplate(this) != null;
	}

	/**
	 * Does nothing: the browser fills the footer with the {@link #getFooterData() footer data}
	 * that comes with the rows.
	 */
	@Override
	protected void refreshFooter(IPartialPageRequestHandler target)
	{
		if (isRenderedOnServer())
		{
			super.refreshFooter(target);
		}
	}

	/**
	 * Returns the data the browser fills the {@link IDynamicColumn#getFooterTemplate() footer
	 * templates} of the columns with, sent along with the rows as the
	 * {@link #setJsonSerializer(IJsonSerializer) serializer} writes it, as long as the table
	 * {@link #hasFooter() has a footer}. By default the {@link IFooterDataProvider#footer() footer}
	 * of the provider, if it is an {@link IFooterDataProvider}, else {@code null}.
	 *
	 * @return the data of the footer, for example a map or a bean of the totals; {@code null} to
	 *         fill the footer templates with nothing
	 * @since 11.0.0
	 */
	public Object getFooterData()
	{
		return getProvider() instanceof IFooterDataProvider footer ? footer.footer() : null;
	}

	/**
	 * Adds the {@link #getFooterData() footer data} to rows sent to the browser, if the table has
	 * a footer.
	 */
	private void putFooter(Map<String, Object> data)
	{
		if (hasFooter())
		{
			data.put("footer", getFooterData());
		}
	}

	@Override
	protected boolean isColumnResizable(IDynamicColumn<T> column)
	{
		return column.isResizable();
	}

	@Override
	protected Object getSortProperty(IDynamicColumn<T> column)
	{
		return column instanceof ISortableDynamicColumn<?, ?> sortable && sortable.isSortable()
			? sortable.getSortProperty() : null;
	}

	@Override
	protected boolean isColumnExportable(IDynamicColumn<T> column)
	{
		return column.isExportable();
	}

	@Override
	protected Object getColumnExportValue(IDynamicColumn<T> column, T row)
	{
		return column.getExportValue(row);
	}

	/**
	 * @return the column's {@link IDynamicColumn#getExportFormat() export format}
	 */
	@Override
	protected String getColumnExportFormat(IDynamicColumn<T> column)
	{
		return column.getExportFormat();
	}

	/**
	 * @return the {@link IDynamicColumn#getFooterExportValue(Object) footer export value} of each
	 *         column with a footer, from the {@link #getFooterData() footer data}, asked for once;
	 *         {@code null} for the other columns
	 */
	@Override
	protected List<Object> getFooterExportValues(List<IDynamicColumn<T>> columns)
	{
		Object footer = getFooterData();
		List<Object> values = new ArrayList<>();
		for (IDynamicColumn<T> column : columns)
		{
			values.add(hasFooter(column) ? column.getFooterExportValue(footer) : null);
		}
		return values;
	}

	/**
	 * @return the rows of the current page as the browser reads them, with the paging state, and
	 *         calls {@link #onRowsSent(List)}
	 */
	private String currentPageJson()
	{
		return currentPageJson(Long.MAX_VALUE);
	}

	private String currentPageJson(long most)
	{
		List<T> rows = getCurrentPageRowList();
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("rows", toRowEntries(rows.subList(0, (int)Math.min(rows.size(), most)),
			getFirstRowNumber()));
		data.put("itemCount", getItemCount());
		data.put("currentPage", getCurrentPage());
		if (takeScrollToTop())
		{
			data.put("top", true);
		}
		putFooter(data);
		String json = getJsonSerializer().toJson(data);
		onRowsSent(getCurrentPageKeys());
		return json;
	}

	/**
	 * Scrolling infinitely, adds the next page of rows to those shown and calls
	 * {@link #onRowsSent(List)} with all of them.
	 *
	 * @return the added rows as the browser reads them, with the number of rows
	 */
	private String moreRowsJson()
	{
		long first = getShownRowCount() + 1;
		List<T> rows = loadMoreRows();
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("rows", toRowEntries(rows, first));
		data.put("itemCount", getItemCount());
		data.put("currentPage", getCurrentPage());
		putFooter(data);
		String json = getJsonSerializer().toJson(data);
		if (rows.isEmpty() == false)
		{
			onRowsSent(getCurrentPageKeys());
		}
		return json;
	}

	private String rowsFromJson(long first)
	{
		List<T> rows = loadRowsFrom(first);
		Map<String, Object> data = new LinkedHashMap<>();
		data.put("rows", toRowEntries(rows, first + 1));
		data.put("itemCount", getItemCount());
		data.put("currentPage", getCurrentPage());
		putFooter(data);
		String json = getJsonSerializer().toJson(data);
		if (rows.isEmpty() == false)
		{
			onRowsSent(getCurrentPageKeys());
		}
		return json;
	}

	/**
	 * Called after the rows of the current page were sent to the browser, which shows them from
	 * now on, for example to push updates only for these rows. Does nothing by default.
	 *
	 * @param keys
	 *            the keys of the rows sent, in display order
	 */
	protected void onRowsSent(List<K> keys)
	{
	}

	/**
	 * Makes the browser fetch the rows of the current page again by pushing a
	 * {@link #newRefreshMessage() refresh message} over the page's web socket connection. The
	 * table has to {@link #setPushEnabled(boolean) accept pushes}.
	 *
	 * @return {@code false} if the page has no open web socket connection, {@code true} if the
	 *         message was sent
	 * @throws IOException
	 *             if the message cannot be sent
	 * @see IWebSocketLightWeightMessage#send(org.apache.wicket.Component)
	 */
	public boolean refreshViaWebSockets() throws IOException
	{
		return newRefreshMessage().send(this);
	}

	/**
	 * Builds a message of the {@link UpdateRowsMessageType update rows} type, replacing the rows of
	 * this table with the given ones. The rows are shown as they are, regardless of the current
	 * page.
	 *
	 * @param rows
	 *            the rows to show
	 * @return the message
	 */
	public IWebSocketLightWeightMessage newUpdateRowsMessage(List<T> rows)
	{
		List<Map<String, Object>> entries = toRowEntries(rows, getFirstRowNumber());
		if (isRenderedOnServer())
		{
			Map<String, Object> answer = new LinkedHashMap<>();
			answer.put("rows", entries);
			answer.put("itemCount", getItemCount());
			return new RowsCall(getMarkupId(), UpdateRowsMessageType.TYPE_ID, "answer", answer);
		}
		return new UpdateRowsMessage(getMarkupId(), entries);
	}

	/**
	 * Builds a message of the {@code refresh} type, making this table fetch the rows of its
	 * current page again.
	 *
	 * @return the message
	 */
	public IWebSocketLightWeightMessage newRefreshMessage()
	{
		return isRenderedOnServer()
			? new RowsCall(getMarkupId(), RefreshMessageType.TYPE_ID, null, null)
			: new RefreshMessage(getMarkupId());
	}

	/**
	 * Builds a message of the {@link UpdateRowMessageType update row} type, repainting one row of
	 * this table, if the browser shows it, from the given row.
	 *
	 * @param row
	 *            the row in its current state
	 * @return the message
	 * @see UpdateRowMessageType#newMessage(String, String, Object, List, Map)
	 */
	public IWebSocketLightWeightMessage newUpdateRowMessage(T row)
	{
		if (isRenderedOnServer())
		{
			Map<String, Object> entry = new LinkedHashMap<>();
			entry.put("key", getRowKey(row));
			entry.put("data", row);
			List<String> hiddenActions = getHiddenActions(row);
			if (hiddenActions.isEmpty() == false)
			{
				entry.put("hiddenActions", hiddenActions);
			}
			Map<String, String> disabledActions = getDisabledActions(row);
			if (disabledActions.isEmpty() == false)
			{
				entry.put("disabledActions", disabledActions);
			}
			return new RowsCall(getMarkupId(), UpdateRowMessageType.TYPE_ID, "row", entry);
		}
		return UpdateRowMessageType.newMessage(getMarkupId(), getRowKey(row), row,
			getHiddenActions(row), getDisabledActions(row));
	}

	/**
	 * @param templateEngine
	 *            the engine evaluating the column templates in the browser
	 * @return {@code this}
	 * @deprecated the table's rows are then rendered in the browser by the engine
	 */
	@Deprecated
	public JsonBasedDynamicDataTable<T, K> setTemplateEngine(ITemplateEngine templateEngine)
	{
		this.templateEngine = Args.notNull(templateEngine, "templateEngine");
		rendered = null;
		return this;
	}

	/**
	 * @param jsonSerializer
	 *            the serializer turning rows into JSON, instead of the application's default,
	 *            {@link JsonSerializers#getDefault()}
	 * @return {@code this}
	 */
	public JsonBasedDynamicDataTable<T, K> setJsonSerializer(IJsonSerializer jsonSerializer)
	{
		this.jsonSerializer = Args.notNull(jsonSerializer, "jsonSerializer");
		return this;
	}

	/**
	 * @param pollInterval
	 *            how often the browser fetches the rows again, or {@code null} not to poll
	 * @return {@code this}
	 */
	public JsonBasedDynamicDataTable<T, K> setPollInterval(Duration pollInterval)
	{
		this.pollInterval = pollInterval;
		return this;
	}

	/**
	 * @param pushEnabled
	 *            whether the table picks up the {@link IWebSocketLightWeightMessage}s addressed to
	 *            it that arrive over Wicket's web socket connection
	 * @return {@code this}
	 */
	public JsonBasedDynamicDataTable<T, K> setPushEnabled(boolean pushEnabled)
	{
		this.pushEnabled = pushEnabled;
		return this;
	}

	/**
	 * Makes the table scroll infinitely: instead of a page at a time, it shows its rows in one list
	 * that grows by the next page of rows, {@link #getItemsPerPage() rows per page} of them, each
	 * time the user scrolls to its end, while there are more. The table blocks itself with its
	 * {@link #newVeilBehavior() veil} while it loads them. The paging links and the choice of the
	 * rows per page are left out of the navigation; the label tells how many of the rows are shown.
	 * Sorting, or filtering by {@link #setCurrentPage(long) setting the current page}, starts over
	 * from the first page of rows, scrolled to the top, while
	 * {@link #refresh(IPartialPageRequestHandler) refreshing} the table fetches all the rows shown
	 * again. Selecting the page selects every row shown.
	 * <p>
	 * The rows load as the user scrolls the {@link #setBodyHeight(int, BodyHeightUnits) body}, or,
	 * if it has no height, the page, to the last row. The table shows its first page of rows again
	 * after the setting changes; render it again for the change to show.
	 *
	 * @param infiniteScroll
	 *            whether the table scrolls infinitely, {@code false} by default
	 * @return {@code this}
	 * @since 11.0.0
	 */
	public JsonBasedDynamicDataTable<T, K> setInfiniteScroll(boolean infiniteScroll)
	{
		setInfiniteScrollEnabled(infiniteScroll);
		return this;
	}

	/**
	 * @return the serializer turning rows into JSON: the one
	 *         {@link #setJsonSerializer(IJsonSerializer) set}, or else the application's default,
	 *         {@link JsonSerializers#getDefault()}
	 */
	public IJsonSerializer getJsonSerializer()
	{
		return jsonSerializer != null ? jsonSerializer : JsonSerializers.getDefault();
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		if (isRenderedOnServer() == false)
		{
			templateEngine.renderHead(response);
		}
	}

	@Override
	protected void configure(JSONObject config)
	{
		super.configure(config);
		JSONArray columnConfigs = new JSONArray();
		for (IDynamicColumn<T> column : getVisibleColumns())
		{
			JSONObject columnConfig = new JSONObject();
			columnConfig.put("template", column.getTemplate(this));
			columnConfig.put("cssClass", column.getCssClass());
			String footerTemplate = column.getFooterTemplate(this);
			if (footerTemplate != null)
			{
				columnConfig.put("footerTemplate", footerTemplate);
			}
			columnConfigs.put(columnConfig);
		}
		if (isFromResource())
		{
			config.put("dataUrl", rowsResourceUrl());
			config.put("selectedKeys", selectedKeysOfPage());
			// scrolling infinitely, the further rows come from the page, which counts them
			config.put("moreUrl", dataBehavior.getCallbackUrl().toString());
			onRowsSent(getCurrentPageKeys());
		}
		else
		{
			config.put("dataUrl", dataBehavior.getCallbackUrl().toString());
		}
		config.put("engine", templateEngine.getName());
		config.put("columns", columnConfigs);
		config.put("push", pushEnabled);
		config.put("infinite", isInfiniteScroll());
		if (pollInterval != null)
		{
			config.put("pollMillis", pollInterval.toMillis());
		}
	}

	/**
	 * @return the handlers of the pushed messages and, in an Ajax request, the rows of the current
	 *         page
	 */
	@Override
	protected String getScriptArguments()
	{
		boolean partial = getRequestCycle().find(IPartialPageRequestHandler.class).isPresent() &&
			!isFromResource();
		return ", " + buildMessageHandlers() +
			(partial ? ", " + ScriptJson.escape(currentPageJson()) : "");
	}

	private String buildMessageHandlers()
	{
		StringJoiner handlers = new StringJoiner(", ", "{", "}");
		for (IWebSocketMessageType messageType : messageTypes.values())
		{
			handlers.add(ScriptJson.quote(messageType.getTypeId()) + ": " +
				messageType.getTypeFunction());
		}
		return handlers.toString();
	}

	private List<Map<String, Object>> toRowEntries(List<T> rows, long firstNumber)
	{
		List<Map<String, Object>> entries = new ArrayList<>(rows.size());
		long number = firstNumber;
		for (T row : rows)
		{
			K key = getProvider().keyOf(row);
			Map<String, Object> entry = new LinkedHashMap<>();
			entry.put("key", getProvider().formatKey(key));
			entry.put("number", number++);
			entry.put("selected", isSelected(key));
			entry.put("data", row);
			List<String> hiddenActions = getHiddenActions(row);
			if (hiddenActions.isEmpty() == false)
			{
				entry.put("hiddenActions", hiddenActions);
			}
			Map<String, String> disabledActions = getDisabledActions(row);
			if (disabledActions.isEmpty() == false)
			{
				entry.put("disabledActions", disabledActions);
			}
			entries.add(entry);
		}
		return entries;
	}

	abstract static class TableMessage implements IWebSocketLightWeightMessage
	{
		private final String tableId;

		private final String typeId;

		TableMessage(String tableId, String typeId)
		{
			this.tableId = tableId;
			this.typeId = typeId;
		}

		@Override
		public String getTableId()
		{
			return tableId;
		}

		@Override
		public String getTypeId()
		{
			return typeId;
		}
	}

	static final class RowsCall extends TableMessage
	{
		private final Map<String, Object> args = new LinkedHashMap<>();

		RowsCall(String tableId, String typeId, String name, Object value)
		{
			super(tableId, typeId);
			args.put("id", tableId);
			if (name != null)
			{
				args.put(name, value);
			}
		}

		public String getCall()
		{
			return ROWS_CALL;
		}

		public Map<String, Object> getArgs()
		{
			return args;
		}
	}

	private static class RefreshMessage extends TableMessage
	{
		RefreshMessage(String tableId)
		{
			super(tableId, RefreshMessageType.TYPE_ID);
		}
	}

	private static class UpdateRowsMessage extends TableMessage
	{
		private final List<Map<String, Object>> rows;

		UpdateRowsMessage(String tableId, List<Map<String, Object>> rows)
		{
			super(tableId, UpdateRowsMessageType.TYPE_ID);
			this.rows = rows;
		}

		public List<Map<String, Object>> getRows()
		{
			return rows;
		}
	}

	static class UpdateRowMessage extends TableMessage
	{
		private final String key;

		private final Object data;

		private final List<String> hiddenActions;

		private final Map<String, String> disabledActions;

		UpdateRowMessage(String tableId, String key, Object data, List<String> hiddenActions,
			Map<String, String> disabledActions)
		{
			super(tableId, UpdateRowMessageType.TYPE_ID);
			this.key = key;
			this.data = data;
			this.hiddenActions = hiddenActions;
			this.disabledActions = disabledActions;
		}

		public List<String> getHiddenActions()
		{
			return hiddenActions;
		}

		public Map<String, String> getDisabledActions()
		{
			return disabledActions;
		}

		public String getKey()
		{
			return key;
		}

		public Object getData()
		{
			return data;
		}
	}

	private class DataBehavior extends AbstractAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		@Override
		public void onRequest()
		{
			IRequestParameters parameters = getComponent().getRequest().getRequestParameters();
			String json;
			if (isRenderedOnServer())
			{
				long first = parameters.getParameterValue(JsonRowsResource.FIRST).toLong(0);
				long count = parameters.getParameterValue(JsonRowsResource.COUNT)
					.toLong(JsonRowsResource.MAX_COUNT);
				json = isInfiniteScroll() && first > 0 ? rowsFromJson(first)
					: currentPageJson(Math.max(1, Math.min(JsonRowsResource.MAX_COUNT, count)));
			}
			else
			{
				json = parameters.getParameterValue(MORE_PARAMETER).toBoolean(false)
					? moreRowsJson() : currentPageJson();
			}
			getComponent().getRequestCycle().scheduleRequestHandlerAfterCurrent(
				new TextRequestHandler("application/json", "UTF-8", json));
		}
	}
}
