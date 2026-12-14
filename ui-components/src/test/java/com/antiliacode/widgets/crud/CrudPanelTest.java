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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.Serializable;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.core.util.lang.WicketObjects;
import org.apache.wicket.extensions.markup.html.repeater.data.table.PropertyColumn;
import org.apache.wicket.feedback.FeedbackMessage;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTestCase;
import org.apache.wicket.util.visit.IVisitor;
import org.apache.wicket.validation.ValidationError;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.BeanActionsColumn;
import com.antiliacode.widgets.dynamicdatatable.BeanBasedDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.DynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;
import com.antiliacode.widgets.dynamicdatatable.SortableDynamicDataProvider;
import com.antiliacode.widgets.filter.FilterBehavior;
import com.antiliacode.widgets.floating.FloatingPanel;
import com.antiliacode.widgets.modal.Modal;

/**
 * Two record types on one page, notes on a JSON table and tags on a bean table, each created,
 * edited and deleted at the version it was read at.
 */
class CrudPanelTest extends WicketTestCase
{
	private static final Store<Note> NOTES = new Store<>();

	private static final Store<Tag> TAGS = new Store<>();

	private CrudPage page;

	@BeforeEach
	void fill()
	{
		NOTES.clear();
		TAGS.clear();
		NOTES.insert(new Note(null, "milk"), Note::setId);
		NOTES.insert(new Note(null, "eggs"), Note::setId);
		TAGS.insert(new Tag(null, "home"), Tag::setId);
		page = tester.startPage(new CrudPage(false));
	}

	@Test
	void insertsANewRecord()
	{
		clickNew(page.notes);
		assertTrue(page.notes.getDialog().isOpen());
		save(page.notes, "bread");
		assertFalse(page.notes.getDialog().isOpen());
		assertEquals(List.of("milk", "eggs", "bread"), NOTES.texts(Note::getText));
		assertEquals(1, NOTES.rows.get(3L).version());
		assertMessage(FeedbackMessage.INFO, "Saved: #3.");
	}

	@Test
	void updatesARecordAtItsVersion()
	{
		send(page.notes, CrudPanel.EDIT, "1");
		assertEquals("milk", form(page.notes).getTextComponentValue("fields:text"));
		save(page.notes, "oat milk");
		assertFalse(page.notes.getDialog().isOpen());
		assertEquals("oat milk", NOTES.rows.get(1L).record().getText());
		assertEquals(2, NOTES.rows.get(1L).version());
		assertMessage(FeedbackMessage.INFO, "Saved: #1.");
	}

	@Test
	void refusesAStaleUpdate()
	{
		send(page.notes, CrudPanel.EDIT, "1");
		NOTES.rows.put(1L, new Versioned<>(new Note(1L, "soy milk"), 2));
		save(page.notes, "oat milk");
		assertTrue(page.notes.getDialog().isOpen());
		assertEquals("soy milk", NOTES.rows.get(1L).record().getText());
		assertMessage(FeedbackMessage.ERROR, "Someone changed or deleted this record since you " +
			"opened it, so it was not saved. Cancel, and open it again.");
	}

	@Test
	void refusesAnUpdateOfARecordDeletedSince()
	{
		send(page.notes, CrudPanel.EDIT, "1");
		NOTES.rows.remove(1L);
		save(page.notes, "oat milk");
		assertTrue(page.notes.getDialog().isOpen());
		assertFalse(NOTES.rows.containsKey(1L));
	}

	@Test
	void deletesARecordOnceAsked()
	{
		send(page.notes, CrudPanel.DELETE, "2");
		assertTrue(page.notes.getDialog().isOpen());
		tester.assertContains("Delete #2\\? This cannot be undone.");
		assertTrue(NOTES.rows.containsKey(2L));
		click(page.notes, "delete");
		assertFalse(page.notes.getDialog().isOpen());
		assertEquals(List.of("milk"), NOTES.texts(Note::getText));
		assertMessage(FeedbackMessage.INFO, "Deleted: #2.");
	}

	@Test
	void cancelsADelete()
	{
		send(page.notes, CrudPanel.DELETE, "2");
		click(page.notes, "cancel");
		assertFalse(page.notes.getDialog().isOpen());
		assertTrue(NOTES.rows.containsKey(2L));
	}

	@Test
	void refusesAStaleDelete()
	{
		send(page.notes, CrudPanel.DELETE, "2");
		NOTES.rows.put(2L, new Versioned<>(new Note(2L, "brown eggs"), 2));
		click(page.notes, "delete");
		assertEquals("brown eggs", NOTES.rows.get(2L).record().getText());
		assertMessage(FeedbackMessage.WARNING, "Not deleted: #2 was changed since you opened it.");
	}

	@Test
	void refusesADeleteOfARecordGoneSince()
	{
		send(page.notes, CrudPanel.DELETE, "2");
		NOTES.rows.remove(2L);
		click(page.notes, "delete");
		assertMessage(FeedbackMessage.WARNING, "The record is no longer in the list.");
	}

	@Test
	void refusesIdsItDoesNotFind()
	{
		for (String key : List.of("9", "x", "", "1 OR 1=1"))
		{
			send(page.notes, CrudPanel.EDIT, key);
			assertFalse(page.notes.getDialog().isOpen(), key);
			send(page.notes, CrudPanel.DELETE, key);
			assertFalse(page.notes.getDialog().isOpen(), key);
		}
		assertEquals(List.of("milk", "eggs"), NOTES.texts(Note::getText));
		assertMessage(FeedbackMessage.WARNING, "The record is no longer in the list.");
	}

	@Test
	void refusesARecordItsValidatorsRefuse()
	{
		page.notes.addValidator(note -> {
			if (note.getValue().getText().contains("!"))
			{
				note.error(new ValidationError("No shouting."));
			}
		});
		clickNew(page.notes);
		save(page.notes, "milk!");
		assertTrue(page.notes.getDialog().isOpen());
		assertEquals(2, NOTES.rows.size());
		assertMessage(FeedbackMessage.ERROR, "No shouting.");
	}

	@Test
	void refusesAnInputItsFieldsRefuse()
	{
		clickNew(page.notes);
		save(page.notes, "");
		assertTrue(page.notes.getDialog().isOpen());
		assertEquals(2, NOTES.rows.size());
	}

	@Test
	void keepsTheRecordTypesOfAPageApart()
	{
		send(page.tags, CrudPanel.EDIT, "1");
		assertTrue(page.tags.getDialog().isOpen());
		assertFalse(page.notes.getDialog().isOpen());
		FormTester form = form(page.tags);
		form.setValue("fields:name", "work");
		submit(page.tags, form);
		assertEquals("work", TAGS.rows.get(1L).record().getName());
		assertEquals(List.of("milk", "eggs"), NOTES.texts(Note::getText));
		send(page.tags, CrudPanel.DELETE, "1");
		click(page.tags, "delete");
		assertTrue(TAGS.rows.isEmpty());
		assertEquals(2, NOTES.rows.size());
	}

	@Test
	void escapesTheNameOfTheRecord()
	{
		NOTES.rows.put(1L, new Versioned<>(new Note(1L, "<b>bold</b>"), 1));
		send(page.notes, CrudPanel.DELETE, "1");
		tester.assertContains("Delete &lt;b&gt;bold&lt;/b&gt;");
		tester.assertContainsNot("Delete <b>bold</b>");
	}

	@Test
	void editsInTheOverlayOfTheTableWithoutADialog()
	{
		page = tester.startPage(new CrudPage(true));
		send(page.notes, CrudPanel.EDIT, "1");
		assertTrue(page.notes.getTable().isOverlayShown());
		save(page.notes, "oat milk");
		assertFalse(page.notes.getTable().isOverlayShown());
		assertEquals("oat milk", NOTES.rows.get(1L).record().getText());
		send(page.notes, CrudPanel.DELETE, "1");
		assertTrue(page.notes.getTable().isOverlayShown());
		click(page.notes, "delete");
		assertFalse(NOTES.rows.containsKey(1L));
	}

	@Test
	void createsOnlyInItsDialogWithoutItsTable()
	{
		page.tags.setCreatesOnly(true);
		tester.startPage(page);
		tester.assertInvisible(page.tags.getTable().getPageRelativePath());
		page.tags.create(tester.getApplication().newAjaxRequestTarget(page));
		assertTrue(page.tags.getDialog().isOpen());
		tester.startPage(page);
		FormTester form = form(page.tags);
		form.setValue("fields:name", "work");
		submit(page.tags, form);
		assertFalse(page.tags.getDialog().isOpen());
		assertEquals(List.of("home", "work"), TAGS.texts(Tag::getName));
		tester.assertInvisible(page.tags.getTable().getPageRelativePath());
	}

	@Test
	void searchesTheRecords()
	{
		Component field = find(page.notes.getTable(), TextField.class, "text");
		tester.getRequest().getPostParameters().setParameterValue(
			((TextField<?>)field).getInputName(), "egg");
		tester.executeBehavior(field.getBehaviors(FilterBehavior.class).get(0));
		assertEquals("egg", page.notesProvider.search);
		assertEquals(1, page.notesProvider.size());
		tester.getRequest().getPostParameters().setParameterValue(
			((TextField<?>)field).getInputName(), "x".repeat(CrudPanel.SEARCH_MAX_LENGTH + 1));
		tester.executeBehavior(field.getBehaviors(FilterBehavior.class).get(0));
		assertEquals("egg", page.notesProvider.search);
	}

	private void assertMessage(int level, String text)
	{
		List<String> messages = new ArrayList<>();
		page.visitChildren(Component.class, (component, visit) -> component.getFeedbackMessages()
			.forEach(message -> {
				if (message.getLevel() == level)
				{
					messages.add(message.getMessage().toString());
				}
			}));
		page.getFeedbackMessages().forEach(message -> messages.add(message.getMessage().toString()));
		assertTrue(messages.contains(text), messages + " lacks " + text);
	}

	private void clickNew(CrudPanel<?, ?> panel)
	{
		Component link = panel.getTable().visitChildren(Component.class,
			(IVisitor<Component, Component>)(component, visit) -> {
				if ("button".equals(component.getId()) &&
					component.getParent().getClass().getSimpleName().equals("IconToolbarButton"))
				{
					visit.stop(component);
				}
			});
		assertNotNull(link);
		if (link instanceof AjaxLink)
		{
			tester.executeAjaxEvent(link, "click");
		}
		else
		{
			send(panel, BaseDynamicDataTable.TOOLBAR_ACTION + ":" + link.getMarkupId(), null);
		}
	}

	private void send(CrudPanel<?, ?> panel, String action, String key)
	{
		tester.getRequest().getPostParameters().setParameterValue("action", action);
		tester.getRequest().getPostParameters().setParameterValue("key", key);
		tester.executeBehavior(panel.getTable().getBehaviors(AbstractDefaultAjaxBehavior.class)
			.get(0));
	}

	private Form<?> editor(CrudPanel<?, ?> panel)
	{
		return (Form<?>)find(panel, Form.class, "form");
	}

	private FormTester form(CrudPanel<?, ?> panel)
	{
		return tester.newFormTester(editor(panel).getPageRelativePath(), false);
	}

	private void save(CrudPanel<?, ?> panel, String text)
	{
		FormTester form = form(panel);
		form.setValue("fields:text", text);
		submit(panel, form);
	}

	private void submit(CrudPanel<?, ?> panel, FormTester form)
	{
		tester.executeAjaxEvent(find(editor(panel), AjaxButton.class, "save"), "click");
	}

	private void click(CrudPanel<?, ?> panel, String id)
	{
		Component body = panel.getDialog() != null ? panel.getDialog()
			: find(panel.getTable(), FloatingPanel.class, BaseDynamicDataTable.OVERLAY_CONTENT_ID);
		tester.executeAjaxEvent(find((MarkupContainer)body, AjaxLink.class, id), "click");
	}

	private static Component find(MarkupContainer container, Class<?> type, String id)
	{
		Component found = container.visitChildren(Component.class,
			(IVisitor<Component, Component>)(component, visit) -> {
				if (type.isInstance(component) && id.equals(component.getId()))
				{
					visit.stop(component);
				}
			});
		assertNotNull(found, id);
		return found;
	}

	/** The rows of one record type, kept outside the page as a database keeps them. */
	static final class Store<T extends IIdentifiable<Long>> implements Serializable
	{
		private static final long serialVersionUID = 1L;

		final Map<Long, Versioned<T>> rows = new LinkedHashMap<>();

		private long next;

		void clear()
		{
			rows.clear();
			next = 0;
		}

		long insert(T record, java.util.function.BiConsumer<T, Long> assign)
		{
			long id = ++next;
			assign.accept(record, id);
			rows.put(id, new Versioned<>(record, 1));
			return id;
		}

		List<String> texts(java.util.function.Function<T, String> text)
		{
			return rows.values().stream().map(row -> text.apply(row.record())).toList();
		}
	}

	/** The records of a store, searched by a text of theirs. */
	abstract static class MemoryCrud<T extends IIdentifiable<Long> & Serializable>
		extends SortableDynamicDataProvider<T, Long, String>
		implements
			ICrudProvider<T, Long>
	{
		private static final long serialVersionUID = 1L;

		String search;

		MemoryCrud()
		{
			super(Long.class);
		}

		abstract Store<T> store();

		abstract String text(T record);

		abstract void assign(T record, Long id);

		private List<T> filtered()
		{
			return store().rows.values().stream().map(Versioned::record)
				.filter(record -> search == null || text(record).contains(search)).toList();
		}

		@Override
		public Iterator<? extends T> iterator(long first, long count)
		{
			List<T> rows = filtered();
			return rows.subList((int)Math.min(first, rows.size()),
				(int)Math.min(first + count, rows.size())).iterator();
		}

		@Override
		public long size()
		{
			return filtered().size();
		}

		@Override
		public Versioned<T> find(Long id)
		{
			Versioned<T> row = store().rows.get(id);
			return row == null ? null
				: new Versioned<>(WicketObjects.cloneObject(row.record()), row.version());
		}

		@Override
		public Saved<Long> save(T record, Long version)
		{
			T stored = WicketObjects.cloneObject(record);
			if (version == null)
			{
				return Saved.inserted(store().insert(stored, this::assign));
			}
			Versioned<T> row = store().rows.get(record.getId());
			if (row == null || row.version() != version)
			{
				return Saved.stale();
			}
			store().rows.put(record.getId(), new Versioned<>(stored, version + 1));
			return Saved.updated();
		}

		@Override
		public Written delete(Long id, long version)
		{
			Versioned<T> row = store().rows.get(id);
			if (row == null)
			{
				return Written.GONE;
			}
			if (row.version() != version)
			{
				return Written.CHANGED;
			}
			store().rows.remove(id);
			return Written.DONE;
		}
	}

	public static class Note implements IIdentifiable<Long>, Serializable
	{
		private static final long serialVersionUID = 1L;

		private Long id;

		private String text;

		Note(Long id, String text)
		{
			this.id = id;
			this.text = text;
		}

		@Override
		public Long getId()
		{
			return id;
		}

		void setId(Long id)
		{
			this.id = id;
		}

		public String getText()
		{
			return text;
		}

		public void setText(String text)
		{
			this.text = text;
		}
	}

	public static class Tag implements IIdentifiable<Long>, Serializable
	{
		private static final long serialVersionUID = 1L;

		private Long id;

		private String name;

		Tag(Long id, String name)
		{
			this.id = id;
			this.name = name;
		}

		@Override
		public Long getId()
		{
			return id;
		}

		void setId(Long id)
		{
			this.id = id;
		}

		public String getName()
		{
			return name;
		}

		public void setName(String name)
		{
			this.name = name;
		}
	}

	static class NotesProvider extends MemoryCrud<Note>
	{
		private static final long serialVersionUID = 1L;

		@Override
		Store<Note> store()
		{
			return NOTES;
		}

		@Override
		String text(Note note)
		{
			return note.getText();
		}

		@Override
		void assign(Note note, Long id)
		{
			note.setId(id);
		}
	}

	static class TagsProvider extends MemoryCrud<Tag>
	{
		private static final long serialVersionUID = 1L;

		@Override
		Store<Tag> store()
		{
			return TAGS;
		}

		@Override
		String text(Tag tag)
		{
			return tag.getName();
		}

		@Override
		void assign(Tag tag, Long id)
		{
			tag.setId(id);
		}
	}

	/** One text field of a record, required. */
	static class TextFields extends Panel implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		private final String property;

		TextFields(String id, IModel<?> record, String property)
		{
			super(id);
			this.property = property;
			add(new TextField<String>(property, new PropertyModel<>(record, property))
				.setRequired(true));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<wicket:panel><input type=\"text\" wicket:id=\"" +
				property + "\"/></wicket:panel>");
		}
	}

	public static class CrudPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		final NotesProvider notesProvider = new NotesProvider();

		final CrudPanel<Note, Long> notes;

		final CrudPanel<Tag, Long> tags;

		CrudPage(boolean overlay)
		{
			List<IDynamicColumn<Note>> columns = List.of(
				new DynamicColumn<>(Model.of("Text"), "{{text}}"));
			notes = new CrudPanel<>("notes", notesProvider, columns)
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected Component newFields(String id, IModel<Note> record)
				{
					return new TextFields(id, record, "text");
				}

				@Override
				protected Note newRecord()
				{
					return new Note(null, null);
				}

				@Override
				protected String describe(Note note)
				{
					return note.getText().startsWith("<") ? note.getText() : null;
				}

				@Override
				protected Modal getDialog()
				{
					return overlay ? null : super.getDialog();
				}
			};
			notes.setSearch(new PropertyModel<>(notesProvider, "search"));
			add(notes);
			tags = new CrudPanel<>("tags", new TagsProvider())
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected BaseDynamicDataTable<Tag, Long, ?> newTable(String id,
					ICrudProvider<Tag, Long> provider, List<IDynamicColumn<Tag>> columns)
				{
					return new BeanBasedDynamicDataTable<Tag, Long, String>(id,
						List.of(new PropertyColumn<>(Model.of("Name"), "name"),
							new BeanActionsColumn<>(Model.of("Actions"), newRowActions())),
						provider, 10)
					{
						private static final long serialVersionUID = 1L;

						@Override
						protected void onNotFoundAction(AjaxRequestTarget target, String action,
							Long key, Tag row)
						{
							onRowGone(target);
						}
					};
				}

				@Override
				protected Component newFields(String id, IModel<Tag> record)
				{
					return new TextFields(id, record, "name");
				}

				@Override
				protected Tag newRecord()
				{
					return new Tag(null, null);
				}
			};
			add(tags);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" +
				"<div wicket:id=\"notes\"></div><div wicket:id=\"tags\"></div></body></html>");
		}
	}
}
