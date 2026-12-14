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
package com.antiliacode.widgets.crud;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.core.util.lang.WicketObjects;
import org.apache.wicket.feedback.ContainerFeedbackMessageFilter;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.FeedbackPanel;
import org.apache.wicket.markup.html.panel.Fragment;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.interpolator.MapVariableInterpolator;
import org.apache.wicket.validation.IErrorMessageSource;
import org.apache.wicket.validation.IValidationError;
import org.apache.wicket.validation.IValidator;
import org.apache.wicket.validation.Validatable;
import org.apache.wicket.validation.validator.StringValidator;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.button.ButtonBehavior.Size;
import com.antiliacode.widgets.button.ButtonBehavior.Variant;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.CompoundDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IAjaxActionColumnContributor;
import com.antiliacode.widgets.dynamicdatatable.IDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IDynamicToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;
import com.antiliacode.widgets.dynamicdatatable.IconBasedRowAction;
import com.antiliacode.widgets.dynamicdatatable.IconBasedToolbarAction;
import com.antiliacode.widgets.dynamicdatatable.JsonBasedDynamicDataTable;
import com.antiliacode.widgets.filter.FilterBehavior;
import com.antiliacode.widgets.floating.FloatingPanel;
import com.antiliacode.widgets.icon.IIcon;
import com.antiliacode.widgets.modal.Modal;

/**
 * The records of one type listed, searched, sorted and paged in a data table, created, edited and
 * deleted: a toolbar action «New», the row actions «Edit» and «Delete», a dialog with the
 * application's form of a record, and a dialog that asks before deleting one.
 * <p>
 * The table is a {@link JsonBasedDynamicDataTable} of the columns given, or any data table
 * {@link #newTable(String, ICrudProvider, List)} makes, whose columns hold
 * {@link #newRowActions()}. The dialog edits a copy of the record ({@link #copy(IIdentifiable)}),
 * kept in the page with the version it was read at, through the fields
 * {@link #newFields(String, IModel)} makes; «Save» checks the form and the
 * {@link #addValidator(IValidator) validators}, and saves the copy at that version. A record
 * changed or deleted since keeps the dialog open and says so; a record gone before it is edited or
 * deleted is refused with a warning.
 * <p>
 * The browser names a row only by the provider's own string of its id; the panel reads the record
 * again from the provider before editing or deleting it, and keeps the id and the version on the
 * server: the dialogs never take them from the browser. The records must be serializable, as the
 * one edited is kept in the page.
 *
 * @param <T>
 *            the type of the records
 * @param <K>
 *            the type of their ids
 */
public abstract class CrudPanel<T extends IIdentifiable<K>, K extends Serializable> extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The style sheet of the panel. */
	public static final ResourceReference CSS = new CssResourceReference(CrudPanel.class,
		"antilia-crud.css");

	/** The action of the rows that edits a record. */
	public static final String EDIT = "edit";

	/** The action of the rows that deletes a record. */
	public static final String DELETE = "delete";

	/** How many rows the table shows by default. */
	public static final long ROWS_PER_PAGE = 25;

	/** How many characters the search takes at most. */
	public static final int SEARCH_MAX_LENGTH = 100;

	private final ICrudProvider<T, K> provider;

	private final Modal dialog;

	private final BaseDynamicDataTable<T, K, ?> table;

	private final List<IValidator<T>> validators = new ArrayList<>();

	private Modal.Size dialogSize;

	private boolean createsOnly;

	private T draft;

	private Long version;

	/**
	 * A panel whose table is built by {@link #newTable(String, ICrudProvider, List)}.
	 *
	 * @param id
	 *            the id
	 * @param provider
	 *            the records
	 */
	protected CrudPanel(String id, ICrudProvider<T, K> provider)
	{
		this(id, provider, List.of());
	}

	/**
	 * @param id
	 *            the id
	 * @param provider
	 *            the records
	 * @param columns
	 *            the columns of the table, before the one of the actions
	 */
	protected CrudPanel(String id, ICrudProvider<T, K> provider,
		List<? extends IDynamicColumn<T>> columns)
	{
		super(id);
		this.provider = Args.notNull(provider, "provider");
		setOutputMarkupId(true);
		dialog = new Modal("dialog");
		add(dialog);
		table = newTable("table", provider, List.copyOf(columns));
		table.addToolbarAction(new CreateAction());
		add(table);
	}

	/**
	 * Makes the table, which shows the records of the provider and holds {@link #newRowActions()}
	 * in a column. A table of another type calls {@link #onRowGone(AjaxRequestTarget)} from its
	 * {@link BaseDynamicDataTable#onNotFoundAction onNotFoundAction}.
	 *
	 * @param id
	 *            the id
	 * @param provider
	 *            the records
	 * @param columns
	 *            the columns given to the constructor
	 * @return a {@link JsonBasedDynamicDataTable} of the columns and of one with the actions
	 */
	protected BaseDynamicDataTable<T, K, ?> newTable(String id, ICrudProvider<T, K> provider,
		List<IDynamicColumn<T>> columns)
	{
		List<IDynamicColumn<T>> all = new ArrayList<>(columns);
		all.add(new CompoundDynamicColumn<>(new ResourceModel("CrudPanel.actions"),
			newRowActions()).setId("actions"));
		return new JsonBasedDynamicDataTable<>(id, all, provider, ROWS_PER_PAGE)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onNotFoundAction(AjaxRequestTarget target, String action, K key,
				T row)
			{
				onRowGone(target);
			}
		};
	}

	/**
	 * @return the actions «Edit» and «Delete», for a column of the table
	 */
	public List<IAjaxActionColumnContributor<T>> newRowActions()
	{
		return List.of(new EditAction(), new DeleteAction());
	}

	/**
	 * @param id
	 *            the id
	 * @param record
	 *            the record the dialog edits
	 * @return the fields of the form that edit the record
	 */
	protected abstract Component newFields(String id, IModel<T> record);

	/**
	 * @return a new record, without an id, for «New»
	 */
	protected abstract T newRecord();

	/**
	 * @param record
	 *            a record
	 * @return the copy of the record the dialog edits, by serialization by default
	 */
	@SuppressWarnings("unchecked")
	protected T copy(T record)
	{
		return (T)WicketObjects.cloneObject(record);
	}

	/**
	 * @param record
	 *            a record
	 * @return what names the record in the panel's texts, or {@code null} for its id
	 */
	protected String describe(T record)
	{
		return null;
	}

	/**
	 * @param icon
	 *            the icon of an action
	 * @return the icon to show for it
	 */
	protected IIcon getIcon(IconBasedRowAction.Icon icon)
	{
		return icon;
	}

	/**
	 * Called when the dialog opens to edit a record.
	 *
	 * @param record
	 *            the record as it is stored
	 * @param target
	 *            the Ajax request target
	 */
	protected void onEdit(T record, AjaxRequestTarget target)
	{
	}

	/**
	 * Called once a record was saved and the dialog closed.
	 *
	 * @param id
	 *            its id
	 * @param record
	 *            the record as the dialog saved it
	 * @param target
	 *            the Ajax request target
	 */
	protected void onSaved(K id, T record, AjaxRequestTarget target)
	{
	}

	/**
	 * Called once a record was deleted.
	 *
	 * @param id
	 *            its id
	 * @param target
	 *            the Ajax request target
	 */
	protected void onDeleted(K id, AjaxRequestTarget target)
	{
	}

	/**
	 * Checks a record when it is saved, after the fields of the form.
	 *
	 * @param validator
	 *            a validator of the whole record, whose errors are shown in the dialog
	 * @return {@code this}
	 */
	public CrudPanel<T, K> addValidator(IValidator<T> validator)
	{
		validators.add(Args.notNull(validator, "validator"));
		return this;
	}

	/**
	 * Shows a search among the actions of the table, which writes what the user types into the
	 * model, at most {@value #SEARCH_MAX_LENGTH} characters, and shows the first page again; the
	 * provider filters its records by it.
	 *
	 * @param search
	 *            the model of the search, such as a property of the provider
	 * @return {@code this}
	 */
	public CrudPanel<T, K> setSearch(IModel<String> search)
	{
		table.addToolbarAction(new SearchAction(Args.notNull(search, "search")));
		return this;
	}

	/**
	 * @param size
	 *            the size of the dialogs, {@code null} to leave it as it is
	 * @return {@code this}
	 */
	public CrudPanel<T, K> setDialogSize(Modal.Size size)
	{
		dialogSize = size;
		return this;
	}

	/**
	 * Shows the dialog alone, without the table: a panel that creates a record from anywhere on
	 * the page, over another panel's dialog, when {@link #create(AjaxRequestTarget)} is called.
	 *
	 * @param createsOnly
	 *            whether the panel only creates
	 * @return {@code this}
	 */
	public CrudPanel<T, K> setCreatesOnly(boolean createsOnly)
	{
		this.createsOnly = createsOnly;
		return this;
	}

	/**
	 * @return whether the panel shows its dialog alone
	 */
	public boolean isCreatesOnly()
	{
		return createsOnly;
	}

	@Override
	protected void onConfigure()
	{
		super.onConfigure();
		table.setVisible(!createsOnly);
	}

	/**
	 * @return the dialog that holds the form and the question before a delete; {@code null} to
	 *         show them in the table's overlay instead
	 */
	protected Modal getDialog()
	{
		return dialog;
	}

	/**
	 * @return the records
	 */
	public ICrudProvider<T, K> getProvider()
	{
		return provider;
	}

	/**
	 * @return the table
	 */
	public BaseDynamicDataTable<T, K, ?> getTable()
	{
		return table;
	}

	/**
	 * Opens the dialog with a new record.
	 *
	 * @param target
	 *            the Ajax request target
	 */
	public void create(AjaxRequestTarget target)
	{
		open(newRecord(), null, newTitle(), target);
	}

	/**
	 * @return the title of the dialog with a new record
	 */
	protected IModel<String> newTitle()
	{
		return new ResourceModel("CrudPanel.newTitle");
	}

	/**
	 * Opens the dialog with the record as it is stored now, at its version.
	 *
	 * @param record
	 *            a record of the table
	 * @param target
	 *            the Ajax request target
	 */
	public void edit(T record, AjaxRequestTarget target)
	{
		Versioned<T> found = provider.find(record);
		if (found == null)
		{
			onRowGone(target);
			return;
		}
		T stored = found.record();
		open(copy(stored), found.version(), Model.of(text("CrudPanel.editTitle",
			name(stored, stored.getId()))), target);
		onEdit(stored, target);
	}

	/**
	 * Asks before deleting the record as it is stored now, at its version.
	 *
	 * @param record
	 *            a record of the table
	 * @param target
	 *            the Ajax request target
	 */
	public void askToDelete(T record, AjaxRequestTarget target)
	{
		Versioned<T> found = provider.find(record);
		if (found == null)
		{
			onRowGone(target);
			return;
		}
		K id = found.record().getId();
		long read = found.version();
		String name = name(found.record(), id);
		show(new ResourceModel("CrudPanel.delete"), body -> {
			Fragment question = new Fragment(body, "question", this);
			question.add(new Label("text", text("CrudPanel.deleteQuestion", name)));
			question.add(new AjaxLink<Void>("cancel")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					closeWindow(target);
				}
			}.add(new ButtonBehavior(Variant.SECONDARY, Size.MEDIUM)));
			question.add(new AjaxLink<Void>("delete")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					delete(id, read, name, target);
				}
			}.add(new ButtonBehavior(Variant.DANGER, Size.MEDIUM)));
			return question;
		}, target);
	}

	/**
	 * Warns that a row is no longer in the list, as one deleted since it was shown, or one the
	 * browser named that the provider does not find, and shows the rows again.
	 *
	 * @param target
	 *            the Ajax request target
	 */
	public void onRowGone(AjaxRequestTarget target)
	{
		warn(getString("CrudPanel.gone"));
		table.refresh(target);
	}

	private void delete(K id, long read, String name, AjaxRequestTarget target)
	{
		Written written = provider.delete(id, read);
		closeWindow(target);
		switch (written)
		{
			case DONE -> {
				info(text("CrudPanel.deleted", name));
				onDeleted(id, target);
			}
			case CHANGED -> warn(text("CrudPanel.changed", name));
			case GONE -> warn(getString("CrudPanel.gone"));
		}
		table.refresh(target);
	}

	private void open(T record, Long read, IModel<String> title, AjaxRequestTarget target)
	{
		draft = record;
		version = read;
		show(title, Editor::new, target);
	}

	private void save(Form<?> form, AjaxRequestTarget target)
	{
		Validatable<T> validatable = new Validatable<>(draft);
		validators.forEach(validator -> validator.validate(validatable));
		if (!validatable.isValid())
		{
			IErrorMessageSource messages = (key, variables) -> {
				String message = getLocalizer().getStringIgnoreSettings(key, this, null, null);
				return message == null ? null
					: new MapVariableInterpolator(message, variables).toString();
			};
			for (IValidationError error : validatable.getErrors())
			{
				form.error(error.getErrorMessage(messages));
			}
			target.add(form);
			return;
		}
		T record = draft;
		Saved<K> saved = provider.save(record, version);
		if (saved instanceof Saved.Stale<K>)
		{
			form.error(getString("CrudPanel.stale"));
			target.add(form);
			return;
		}
		K id = saved instanceof Saved.Inserted<K> inserted ? inserted.id() : record.getId();
		closeWindow(target);
		info(text("CrudPanel.saved", name(record, id)));
		if (!createsOnly)
		{
			table.refresh(target);
		}
		onSaved(id, record, target);
	}

	private void show(IModel<String> title, SerializableBody body, AjaxRequestTarget target)
	{
		Modal modal = getDialog();
		if (modal != null)
		{
			if (dialogSize != null)
			{
				modal.setSize(dialogSize);
			}
			modal.open(title, body.create(Modal.BODY_ID), target);
			return;
		}
		table.showOverlay(new FloatingPanel(BaseDynamicDataTable.OVERLAY_CONTENT_ID, title)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newBody(String id)
			{
				return body.create(id);
			}

			@Override
			protected void onClose(AjaxRequestTarget target)
			{
				closeWindow(target);
			}
		}, target);
	}

	private void closeWindow(AjaxRequestTarget target)
	{
		draft = null;
		version = null;
		Modal modal = getDialog();
		if (modal != null)
		{
			modal.close(target);
		}
		else
		{
			table.closeOverlay(target);
		}
	}

	private String name(T record, K id)
	{
		String described = describe(record);
		return described != null ? described : "#" + provider.formatKey(id);
	}

	private String text(String key, String record)
	{
		return getString(key, Model.ofMap(Map.of("record", record)));
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(CssHeaderItem.forReference(CSS));
	}

	@FunctionalInterface
	private interface SerializableBody extends Serializable
	{
		Component create(String id);
	}

	/**
	 * The record the dialog edits.
	 */
	private class DraftModel implements IModel<T>
	{
		private static final long serialVersionUID = 1L;

		@Override
		public T getObject()
		{
			return draft;
		}

		@Override
		public void setObject(T object)
		{
			draft = object;
		}
	}

	/**
	 * The form of the dialog: its messages, the application's fields, Cancel and Save.
	 */
	private class Editor extends Fragment
	{
		private static final long serialVersionUID = 1L;

		Editor(String id)
		{
			super(id, "editor", CrudPanel.this);
			Form<Void> form = new Form<>("form");
			form.setOutputMarkupId(true);
			// a form rendered again with errors asks before the overlay closes on Escape
			form.add(AttributeModifier.replace("data-dt-changed",
				() -> form.hasError() ? "true" : null));
			add(form);
			form.add(new FeedbackPanel("feedback", new ContainerFeedbackMessageFilter(form)));
			form.add(newFields("fields", new DraftModel()));
			form.add(new AjaxLink<Void>("cancel")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
					closeWindow(target);
				}
			}.add(new ButtonBehavior(Variant.SECONDARY, Size.MEDIUM)));
			form.add(new AjaxButton("save")
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onSubmit(AjaxRequestTarget target)
				{
					save(form, target);
				}

				@Override
				protected void onError(AjaxRequestTarget target)
				{
					target.add(form);
				}
			}.add(new ButtonBehavior(Variant.PRIMARY, Size.MEDIUM)));
		}
	}

	private class CreateAction extends IconBasedToolbarAction<T, K>
	{
		private static final long serialVersionUID = 1L;

		CreateAction()
		{
			super(IconBasedRowAction.Icon.ADD, new ResourceModel("CrudPanel.new"));
		}

		@Override
		public IIcon getIcon()
		{
			return CrudPanel.this.getIcon(IconBasedRowAction.Icon.ADD);
		}

		@Override
		protected void onClick(BaseDynamicDataTable<T, K, ?> table, AjaxRequestTarget target)
		{
			create(target);
		}
	}

	private class EditAction extends IconBasedRowAction<T>
	{
		private static final long serialVersionUID = 1L;

		EditAction()
		{
			super(EDIT, Icon.EDIT, new ResourceModel("CrudPanel.edit"));
		}

		@Override
		public IIcon getIcon()
		{
			return CrudPanel.this.getIcon(Icon.EDIT);
		}

		@Override
		protected void onRowAction(T row, AjaxRequestTarget target)
		{
			edit(row, target);
		}
	}

	private class DeleteAction extends IconBasedRowAction<T>
	{
		private static final long serialVersionUID = 1L;

		DeleteAction()
		{
			super(DELETE, Icon.DELETE, new ResourceModel("CrudPanel.delete"));
		}

		@Override
		public IIcon getIcon()
		{
			return CrudPanel.this.getIcon(Icon.DELETE);
		}

		@Override
		protected void onRowAction(T row, AjaxRequestTarget target)
		{
			askToDelete(row, target);
		}
	}

	private class SearchAction implements IDynamicToolbarAction<T, K>
	{
		private static final long serialVersionUID = 1L;

		private final IModel<String> search;

		SearchAction(IModel<String> search)
		{
			this.search = search;
		}

		@Override
		public Component newComponent(String id, BaseDynamicDataTable<T, K, ?> table)
		{
			Fragment fragment = new Fragment(id, "search", CrudPanel.this);
			TextField<String> field = new TextField<>("text", search);
			field.add(StringValidator.maximumLength(SEARCH_MAX_LENGTH));
			field.add(FilterBehavior.onFilter(target -> {
				table.setCurrentPage(0);
				table.refresh(target);
			}).veil(table.getRowsBody()));
			return fragment.add(field);
		}
	}
}
