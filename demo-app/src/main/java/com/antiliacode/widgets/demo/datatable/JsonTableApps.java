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
package com.antiliacode.widgets.demo.datatable;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.wicket.Component;
import org.apache.wicket.model.IComponentAssignedModel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.resource.loader.ClassStringResourceLoader;

import com.antiliacode.widgets.demo.frameworks.ChoicesResource;
import com.antiliacode.widgets.demo.frameworks.FrameworkTabs;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.BodyHeightUnits;
import com.antiliacode.widgets.dynamicdatatable.IDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.ISortableDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.JacksonJsonSerializer;
import com.antiliacode.widgets.dynamicdatatable.JsonBasedDynamicDataTable;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * The configuration of the React and Svelte apps of the JSON grid, {@code jsonTable} in the bundles
 * built from {@code frontend/demo}, made from a Wicket grid of users: the
 * {@link DynamicDataTablePage} gives it to its React and Svelte tabs, the desktop demo to the React
 * and Svelte grids in its windows.
 */
public final class JsonTableApps
{
	/** The number of users in the local list of the apps' grids. */
	private static final int LOCAL_USERS = 200;

	private JsonTableApps()
	{
	}

	/**
	 * @param component
	 *            the component the texts are read for, the page mostly, in the language of its
	 *            session
	 * @param table
	 *            the Wicket grid whose columns the apps' grids show
	 * @return the columns of the table but its selection column, which the apps' tables have of
	 *         their own, with their templates; the texts of the table and of the JSON grid demo
	 *         in the language of the session; the URLs of the users and of the countries; the
	 *         local list of users and the sizes of the grid
	 */
	public static JSONObject config(Component component, JsonBasedDynamicDataTable<User, Long> table)
	{
		JSONArray columns = new JSONArray(JacksonJsonSerializer.INSTANCE.toJson(columns(table)));
		return new JSONObject()
			.put("texts", texts(component))
			.put("columns", columns)
			.put("usersUrl", FrameworkTabs.urlOf(component, UsersRowsResource.REFERENCE))
			.put("localUsers", localUsers())
			.put("choicesUrl", FrameworkTabs.urlOf(component, ChoicesResource.REFERENCE))
			.put("rowsPerPage", UsersTablePanel.ROWS_PER_PAGE)
			.put("pageSizes", new JSONArray(List.of(25, 50, 100, 500)))
			.put("bodyHeight", new JSONObject()
				.put("value", DynamicTableOptionsPanel.defaultHeight(BodyHeightUnits.PIXELS))
				.put("unit", "px"))
			.put("pushMillis", 3000);
	}

	/**
	 * A column of the apps' grids, {@code DataTableColumnDef} in the browser. What a column does not
	 * have is left out of its JSON.
	 *
	 * @param id
	 *            its id
	 * @param header
	 *            its header, in the language of the session
	 * @param template
	 *            the template of its cells
	 * @param cssClass
	 *            the CSS class of its cells, {@code null} for none
	 * @param sort
	 *            the property it sorts by, {@code null} for none
	 * @param movable
	 *            whether the user moves it
	 * @param resizable
	 *            whether the user resizes it
	 * @param hideable
	 *            whether the user hides and shows it
	 * @param visible
	 *            whether it is shown at first
	 */
	@JsonInclude(JsonInclude.Include.NON_NULL)
	public record Column(String id, String header, String template, String cssClass, String sort,
		boolean movable, boolean resizable, boolean hideable, boolean visible, Integer minWidth)
	{
		/**
		 * @param width
		 *            the narrowest the column gets in a narrow table, in pixels, {@code null} for
		 *            as narrow as it takes
		 * @return this column with the width
		 */
		public Column withMinWidth(Integer width)
		{
			return new Column(id, header, template, cssClass, sort, movable, resizable, hideable,
				visible, width);
		}
	}

	/**
	 * @param table
	 *            the Wicket grid whose columns the apps' grids show
	 * @return the columns of the table but its selection column, which the apps' tables have of
	 *         their own
	 */
	public static List<Column> columns(JsonBasedDynamicDataTable<User, Long> table)
	{
		List<Column> columns = new ArrayList<>();
		for (IDynamicColumn<User> column : table.getColumns())
		{
			if ("selection".equals(column.getId()))
			{
				continue;
			}
			columns.add(new Column(
				column.getId() != null ? column.getId() : "column" + columns.size(),
				header(table, column), column.getTemplate(table), column.getCssClass(),
				column instanceof ISortableDynamicColumn<?, ?> sortable && sortable.isSortable()
					? String.valueOf(sortable.getSortProperty()) : null,
				table.isMovable(column), column.isResizable(), table.isHideable(column),
				table.isColumnVisible(column), null));
		}
		return columns;
	}

	/**
	 * @return the first {@value #LOCAL_USERS} users by first name, the local list of the apps'
	 *         grids, as JSON rows {@code [{key, number, data}]} as the users resource sends them
	 */
	private static JSONArray localUsers()
	{
		UsersProvider provider = new UsersProvider();
		List<Map<String, Object>> rows = new ArrayList<>();
		long number = 1;
		for (Iterator<? extends User> it = provider.iterator(0, LOCAL_USERS); it.hasNext();)
		{
			User user = it.next();
			Map<String, Object> row = new LinkedHashMap<>();
			row.put("key", provider.formatKey(user.getId()));
			row.put("number", number++);
			row.put("data", user);
			rows.add(row);
		}
		return new JSONArray(JacksonJsonSerializer.INSTANCE.toJson(rows));
	}

	/**
	 * @return the header of a column, read as the header component reads it, in the bundles of the
	 *         table and of the panel and page it is in
	 */
	private static String header(Component component, IDynamicColumn<User> column)
	{
		IModel<String> header = column.getHeader();
		if (header instanceof IComponentAssignedModel<String> assigned)
		{
			header = assigned.wrapOnAssignment(component);
		}
		String text = header.getObject();
		return text != null ? text : "";
	}

	/**
	 * @param component
	 *            the component the texts are read for
	 * @return the texts of the apps' grids, of the form of a user and, under {@code table}, of the
	 *         table, in the language of the session
	 */
	public static JSONObject texts(Component component)
	{
		JSONObject texts = new JSONObject();
		for (String key : new String[] { "filter.placeholder", "newUser", "editUser", "delete",
			"delete.confirm", "deleted", "saved", "failed", "added" })
		{
			texts.put(key, string(component, UsersTablePanel.class, key));
		}
		texts.put("filterLabel", string(component, UsersTablePanel.class, "filter"));
		texts.put("required", component.getString("Required",
			Model.ofMap(Map.of("label", "{0}"))));
		for (String key : new String[] { "firstName", "lastName", "country", "city", "address" })
		{
			texts.put(key, string(component, UserFieldsPanel.class, "field." + key));
		}
		for (String key : new String[] { "save", "cancel" })
		{
			texts.put(key, string(component, UserEditPanel.class, key));
		}
		// what a new user's country shows until one is chosen, as in Wicket's drop-down
		texts.put("chooseOne", component.getString("null"));
		for (String key : new String[] { "infiniteScroll", "infiniteScroll.off",
			"infiniteScroll.on", "rowsSource", "rowsSource.local", "rowsSource.RESOURCE",
			"selection", "selection.NONE", "selection.ONE", "selection.MANY", "selectionCount",
			"selectionCount.shown", "selectionCount.hidden", "clearSelectionOnNavigation",
			"clearSelectionOnNavigation.off", "clearSelectionOnNavigation.on", "navigation",
			"navigation.TOP", "navigation.BOTTOM", "navigation.BOTH", "resize", "resize.NONE",
			"resize.STRETCH" })
		{
			texts.put(key, string(component, DynamicTableOptionsPanel.class, key));
		}
		JSONObject table = new JSONObject()
			.put("showing", component.getString("NavigatorLabel", Model.ofMap(Map.of("from",
				"{0}", "to", "{1}", "of", "{2}"))))
			.put("first", component.getString("PagingNavigator.first"))
			.put("previous", component.getString("PagingNavigator.previous"))
			.put("next", component.getString("PagingNavigator.next"))
			.put("last", component.getString("PagingNavigator.last"))
			.put("page", component.getString("PagingNavigation.page",
				Model.ofMap(Map.of("page", "{0}"))))
			.put("rowsPerPage", component.getString("DynamicDataTable.rowsPerPage"))
			.put("columns", component.getString("DynamicDataTable.chooseColumns"))
			.put("apply", component.getString("DynamicDataTable.applyColumns"))
			.put("selectPage", component.getString("DynamicDataTable.selectPage"))
			.put("selectRow", component.getString("DynamicDataTable.selectRow"))
			.put("moveColumn", component.getString("MovableColumnsBehavior.moveColumn"))
			.put("resizeColumn", component.getString("ResizableColumnsBehavior.resizeColumn"))
			.put("selectedCount", component.getString("DynamicDataTable.selectedCount",
				Model.ofMap(Map.of("count", "{0}"))))
			.put("clearSelection", component.getString("DynamicDataTable.clearSelection"));
		return FrameworkTabs.withDropdownTexts(component, texts).put("table", table);
	}

	/**
	 * @return a text of the bundles of a class and its superclasses, in the language of the
	 *         component's session; else as the component finds it
	 */
	private static String string(Component component, Class<?> scope, String key)
	{
		String text = new ClassStringResourceLoader(scope).loadStringResource(scope, key,
			component.getLocale(), component.getStyle(), component.getVariation());
		return text != null ? text : component.getString(key);
	}
}
