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

import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Date;
import java.util.List;
import java.util.Objects;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.behavior.AttributeAppender;
import org.apache.wicket.extensions.ajax.AjaxDownloadBehavior.Location;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.model.StringResourceModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.validation.ValidationError;

import com.antiliacode.widgets.crud.CrudPanel;
import com.antiliacode.widgets.crud.ICrudProvider;
import com.antiliacode.widgets.dynamicdatatable.AbstractDynamicToolbar;
import com.antiliacode.widgets.dynamicdatatable.AjaxDownloadActionColumnContributor;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.BodyHeightUnits;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.OverlayPlacement;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable.ToolbarPosition;
import com.antiliacode.widgets.dynamicdatatable.ColumnChooserToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.CsvExportToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.DynamicNavigationToolbar;
import com.antiliacode.widgets.dynamicdatatable.IAjaxActionColumnContributor;
import com.antiliacode.widgets.dynamicdatatable.IDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IconBasedRowAction;
import com.antiliacode.widgets.dynamicdatatable.IconBasedToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.SelectionCountToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.XlsxExportToolbarAction;
import com.antiliacode.widgets.icon.FontAwesomeIcon;
import com.antiliacode.widgets.icon.IIcon;
import com.antiliacode.widgets.icon.SvgIcon;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.table.MovableColumnsBehavior;
import com.antiliacode.widgets.table.ResizableColumnsBehavior;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * The table of the users the dynamic table examples share, on any page: a thousand users with the
 * same settings, the same toolbar and row actions and the same form, a {@link CrudPanel} of
 * {@link UsersProvider}. Its columns move by drag and drop and resize. A subclass decides how the
 * rows are rendered: in the browser from JSON, {@link JsonUsersTablePanel}, or on the server by
 * Wicket components, {@link BeanUsersTablePanel}. The form and the confirmation of a deletion
 * show in the {@link IUsersTableHost#getDialog() dialog of the page}, or in the table's overlay;
 * the messages in the notifications of the page.
 */
public abstract class UsersTablePanel extends CrudPanel<User, Long>
{
	private static final long serialVersionUID = 1L;

	/** The number of rows a page shows at first. */
	public static final int ROWS_PER_PAGE = 25;

	private static final Duration SLOW_ACTION = Duration.ofSeconds(2);

	private final IUsersTableHost host;

	private final ResizableColumnsBehavior resizableColumns =
		new ResizableColumnsBehavior(ResizableColumnsBehavior.Mode.STRETCH);

	private final SelectionCountToolbarAction<User, Long> selectionCount =
		new SelectionCountToolbarAction<>()
		{
			private static final long serialVersionUID = 1L;

			@Override
			public IIcon getClearIcon()
			{
				return icons().pick(IconBasedRowAction.Icon.DELETE, SvgIcon.TRASH_CAN,
					FontAwesomeIcon.TRASH_CAN);
			}
		};

	/**
	 * @param id
	 *            component id
	 * @param host
	 *            the page the table is on
	 */
	protected UsersTablePanel(String id, IUsersTableHost host)
	{
		super(id, new UsersProvider());
		this.host = host;

		BaseDynamicDataTable<User, Long, ?> table = getTable();
		table.setNavigationPosition(ToolbarPosition.TOP);
		table.setItemsPerPageOptions(25L, 50L, 100L, 500L);
		table.setAdjustToParentWidth(true);
		table.add(resizableColumns);
		table.add(new MovableColumnsBehavior());
		table.setBodyHeight(DynamicTableOptionsPanel.defaultHeight(BodyHeightUnits.PIXELS),
			BodyHeightUnits.PIXELS);
		table.setOverlayPlacement(OverlayPlacement.BODY);
		table.addToolbarAction(new SlowAction());
		table.addToolbarAction(new ColumnChooserToolbarAction<>());
		// all the users exported end with the footer's line, how many they are and their age
		table.addToolbarAction(new CsvExportToolbarAction<User, Long>()
			.setFileName("users.csv")
			.setExportFooter(true));
		// and to Excel, with the same rules: numbers, dates and the footer in a sheet
		table.addToolbarAction(new XlsxExportToolbarAction<User, Long>()
			.setFileName("users.xlsx")
			.setExportFooter(true));
		table.addToolbarAction(selectionCount);
		// searching, paging, selecting and choosing columns lose nothing when a window of a
		// desktop holding the table closes: only the form of a user does, see newFields
		table.add(AttributeModifier.replace("data-modified", "false"));
		// the demo keeps a bounded number of users
		addValidator(user -> {
			if (user.getValue().getId() == null && DatabaseLocator.getOwnDatabase().isFull())
			{
				user.error(new ValidationError().addKey("usersFull")
					.setVariable("max", UsersDatabase.MAX_USERS));
			}
		});
	}

	/**
	 * Creates the table of the users with its columns, among them one with
	 * {@link #newRowActions()}. The panel adds the settings, toolbar actions and behaviors the
	 * examples share.
	 *
	 * @param id
	 *            the id of the table
	 * @param provider
	 *            the users
	 * @return the table
	 */
	protected abstract BaseDynamicDataTable<User, Long, ?> newTable(String id,
		UsersProvider provider);

	@Override
	protected final BaseDynamicDataTable<User, Long, ?> newTable(String id,
		ICrudProvider<User, Long> provider, List<IDynamicColumn<User>> columns)
	{
		return newTable(id, (UsersProvider)provider);
	}

	/**
	 * @return the proportions of the columns of the table the settings offer, one per column
	 */
	public abstract double[] getColumnProportions();


	/**
	 * @return the users
	 */
	@Override
	public UsersProvider getProvider()
	{
		return (UsersProvider)super.getProvider();
	}

	/**
	 * @return the behavior resizing the columns, which the settings add to the table or take away
	 */
	public ResizableColumnsBehavior getResizableColumns()
	{
		return resizableColumns;
	}

	/**
	 * @return the action counting the selected users in the navigation
	 */
	public SelectionCountToolbarAction<User, Long> getSelectionCount()
	{
		return selectionCount;
	}

	private ActionIcons icons()
	{
		return host.getIcons();
	}

	/**
	 * @param key
	 *            the resource key of a text of the footer, such as {@code footer.users}
	 * @param value
	 *            the value of its {@code {0}}
	 * @return the text, as the footer shows it, for the footer line of the CSV export;
	 *         {@code null} without a value
	 */
	protected final String footerText(String key, Object value)
	{
		return value != null ? new StringResourceModel(key, this).setParameters(value)
			.getObject() : null;
	}

	/**
	 * @return the row actions: edit, delete and download as a jCard
	 */
	@Override
	public List<IAjaxActionColumnContributor<User>> newRowActions()
	{
		List<IAjaxActionColumnContributor<User>> actions = new ArrayList<>(super.newRowActions());
		actions.add(new JCardDownload());
		return actions;
	}

	/**
	 * @return a navigation of the table with a filter by name in front of it, in the top
	 *         navigation unless there is only a bottom one
	 */
	protected final AbstractDynamicToolbar newNavigationToolbar(
		BaseDynamicDataTable<User, Long, ?> table, String id, ToolbarPosition position)
	{
		return new DynamicNavigationToolbar<>(id, table, position)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPrefix(String id)
			{
				// the rows veiled while the filter's request runs, the toolbar and its field not
				return new UserFilterPanel(id, new PropertyModel<>(getProvider(), "filter"))
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected void onConfigure()
					{
						super.onConfigure();
						setVisible(isFilterShownAt(getPosition()));
					}

					@Override
					protected void onFilter(AjaxRequestTarget target)
					{
						table.setCurrentPage(0);
						table.refresh(target);
					}
				}.veil(table.getRowsBody());
			}
		};
	}

	@Override
	protected Component newFields(String id, IModel<User> user)
	{
		// what the user typed in it is lost when a window of a desktop holding the table
		// closes, which asks first
		return new UserFieldsPanel(id, user)
			.add(AttributeModifier.replace("data-modified", "auto"))
			.add(AttributeAppender.append("class", "user-edit"));
	}

	@Override
	protected User newRecord()
	{
		return new User();
	}

	@Override
	protected String describe(User user)
	{
		return user.getFirstName() + " " + user.getLastName();
	}

	@Override
	protected IIcon getIcon(IconBasedRowAction.Icon icon)
	{
		return switch (icon)
		{
			case ADD -> icons().pick(icon, SvgIcon.USER_PLUS, FontAwesomeIcon.USER_PLUS);
			case EDIT -> icons().pick(icon, SvgIcon.PEN, FontAwesomeIcon.PEN);
			case DELETE -> icons().pick(icon, SvgIcon.TRASH_CAN, FontAwesomeIcon.TRASH_CAN);
			default -> icon;
		};
	}

	@Override
	protected Modal getDialog()
	{
		return host.getDialog();
	}

	@Override
	protected void onEdit(User user, AjaxRequestTarget target)
	{
		host.select(user, target);
	}

	@Override
	protected void onSaved(Long id, User user, AjaxRequestTarget target)
	{
		host.select(getProvider().findByKey(id), target);
	}

	@Override
	protected void onDeleted(Long id, AjaxRequestTarget target)
	{
		User selected = host.getSelected();
		if (selected != null && Objects.equals(selected.getId(), id))
		{
			host.select(null, target);
		}
	}

	/**
	 * @return the day the user was born, or {@code null} if it is not known
	 */
	static LocalDate bornOn(User user)
	{
		Date born = user.getBornDate();
		return born != null ? born.toInstant().atZone(ZoneId.systemDefault()).toLocalDate() : null;
	}

	/**
	 * @return whether the filter is shown in the navigation at the position: in the top one,
	 *         unless there is only a bottom one
	 */
	private boolean isFilterShownAt(ToolbarPosition position)
	{
		return position == ToolbarPosition.TOP
			? getTable().getNavigationPosition() != ToolbarPosition.BOTTOM
			: getTable().getNavigationPosition() == ToolbarPosition.BOTTOM;
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(CssHeaderItem.forReference(new CssResourceReference(
			DynamicTableExamplePage.class, "DynamicTableExamplePage.css")));
		response.render(FontAwesomeResourceReference.styleSheet());
	}

	/**
	 * Takes a while on the server, so that the veil over the table shows its spinner.
	 */
	private class SlowAction extends IconBasedToolbarAction<User, Long>
	{
		private static final long serialVersionUID = 1L;

		private static final IIcon HOURGLASS = () -> "<svg aria-hidden=\"true\" " +
			"focusable=\"false\" viewBox=\"0 0 24 24\" width=\"18\" height=\"18\" " +
			"fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" " +
			"stroke-linecap=\"round\" stroke-linejoin=\"round\"><path d=\"M6 3h12 M6 21h12 " +
			"M7 3c0 5 10 6 10 9s-10 4-10 9 M17 3c0 5-10 6-10 9s10 4 10 9\"/></svg>";

		SlowAction()
		{
			super(HOURGLASS, new ResourceModel("slowAction"));
		}

		@Override
		public IIcon getIcon()
		{
			return icons().pick(HOURGLASS, SvgIcon.HOURGLASS_HALF, FontAwesomeIcon.HOURGLASS_HALF);
		}

		@Override
		protected void onClick(BaseDynamicDataTable<User, Long, ?> table,
			AjaxRequestTarget target)
		{
			try
			{
				Thread.sleep(SLOW_ACTION.toMillis());
			}
			catch (InterruptedException e)
			{
				Thread.currentThread().interrupt();
			}
			info(getString("slowAction.done"));
		}
	}


	/**
	 * Downloads the user as a jCard (RFC 7095), the JSON form of a vCard, which address books
	 * and user libraries read.
	 */
	private class JCardDownload extends AjaxDownloadActionColumnContributor<User>
	{
		private static final long serialVersionUID = 1L;

		JCardDownload()
		{
			super("download", new ResourceModel("download"));
			setIcon(IconBasedRowAction.Icon.DOWNLOAD);
			setLocation(Location.SameWindow);
		}

		@Override
		public IIcon getIcon()
		{
			return icons().pick(IconBasedRowAction.Icon.DOWNLOAD, SvgIcon.DOWNLOAD,
				FontAwesomeIcon.DOWNLOAD);
		}

		@Override
		protected String getFileName(User user)
		{
			return "user-" + user.getId() + ".json";
		}

		@Override
		protected String getContentType()
		{
			return "application/vcard+json";
		}

		@Override
		protected String getContent(User user)
		{
			return toJCard(user).toString(2);
		}
	}

	/**
	 * @return the user as a jCard: version, formatted and structured name, birthday, phones
	 *         and address
	 */
	static JSONArray toJCard(User user)
	{
		JSONArray properties = new JSONArray();
		properties.put(property("version", new JSONObject(), "text", "4.0"));
		properties.put(property("fn", new JSONObject(), "text",
			user.getFirstName() + " " + user.getLastName()));
		properties.put(property("n", new JSONObject(), "text",
			new JSONArray(List.of(user.getLastName(), user.getFirstName(), "", "", ""))));
		LocalDate born = bornOn(user);
		if (born != null)
		{
			properties.put(property("bday", new JSONObject(), "date", born.toString()));
		}
		if (user.getHomePhone() != null)
		{
			properties.put(property("tel", new JSONObject().put("type", new JSONArray(
				List.of("home", "voice"))), "uri", "tel:" + user.getHomePhone()));
		}
		if (user.getCellPhone() != null)
		{
			properties.put(property("tel", new JSONObject().put("type", new JSONArray(
				List.of("cell", "voice"))), "uri", "tel:" + user.getCellPhone()));
		}
		properties.put(property("adr", new JSONObject(), "text",
			new JSONArray(List.of("", "", Objects.toString(user.getAddress(), ""),
				Objects.toString(user.getCity(), ""), "", "",
				Objects.toString(user.getCountryName(), "")))));
		return new JSONArray().put("vcard").put(properties);
	}

	private static JSONArray property(String name, JSONObject parameters, String type,
		Object value)
	{
		return new JSONArray().put(name).put(parameters).put(type).put(value);
	}
}
