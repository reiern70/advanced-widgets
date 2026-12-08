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
package com.antiliacode.widgets.demo.tabs;

import java.io.Serializable;
import java.time.Month;
import java.time.format.TextStyle;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.form.AjaxFormComponentUpdatingBehavior;
import org.apache.wicket.ajax.form.OnChangeAjaxBehavior;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.form.CheckBox;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.form.IChoiceRenderer;
import org.apache.wicket.markup.html.form.TextArea;
import org.apache.wicket.markup.html.list.ListItem;
import org.apache.wicket.markup.html.list.ListView;
import org.apache.wicket.markup.html.panel.Fragment;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.resource.CssResourceReference;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.demo.DemoCases;
import com.antiliacode.widgets.demo.DemoPage;
import com.antiliacode.widgets.demo.frameworks.FrameworkTabs;
import com.antiliacode.widgets.dropdown.Dropdown;
import com.antiliacode.widgets.icon.IIcon;
import com.antiliacode.widgets.icon.SvgIcon;
import com.antiliacode.widgets.modal.IModalButtonFactory;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.popover.Popover;
import com.antiliacode.widgets.popover.PopoverPlacement;
import com.antiliacode.widgets.popover.PopoverVariant;
import com.antiliacode.widgets.tabs.LazyTab;
import com.antiliacode.widgets.tabs.Tab;
import com.antiliacode.widgets.tabs.TabAction;
import com.antiliacode.widgets.tabs.TabbedPanel;
import com.antiliacode.widgets.tabs.TabsOverflowMenuBehavior;
import com.antiliacode.widgets.tabs.TabsOrientation;
import com.antiliacode.widgets.tabs.TabsDesign;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * {@link TabbedPanel}: documents in closable tabs, after a welcome tab that is not. The server
 * hears each change of a document, by the Ajax behavior of its text area, and marks its tab as
 * having changes not saved, which Save takes away again; closing a tab with changes asks first, and
 * the server hears of the tab closed. Each document has an action, before the button closing it,
 * showing what the server knows of it in a popover pointing at the action, and a button opens a new
 * document via Ajax, leaving the others as they are in the browser. A second tabs' orientation and
 * design a check box and a drop-down switch, and the server hears of the tab the user selects; the
 * title of their alerts counts the new ones, rendered again alone via Ajax, and a button adds a
 * section after the first one. Tabs closed on the server ask it before they close: the letter
 * closes at once unless it has changes, which the server asks about in a dialog of its own, and the
 * export refuses to close while it runs; the notes ask a question of their own in the browser.
 * Lazy tabs create their panels when they are first selected, one
 * keeping it and one creating it anew each time, numbered as the server creates them. The months,
 * more tabs than fit, have the menu of all tabs. A
 * gallery shows the designs made for tabs along the top and those made for tabs down the side. The
 * React and Svelte tabs show the same in those frameworks.
 */
@SuppressWarnings("deprecation")
public class TabbedPanelPage extends DemoPage
{
	private static final long serialVersionUID = 1L;

	/** The documents the page starts with: their names and their texts. */
	static final List<Document> DOCUMENTS = List.of(new Document("notes.txt",
		"Buy milk\nCall the bank\nBook the flights"), new Document("todo.txt",
		"- Write the tabs demo\n- Test it in three frameworks"));

	/** The sections of the settings, the keys of their titles and texts. */
	static final List<String> SECTIONS = List.of("profile", "alerts", "privacy");

	/** The section a button adds to the settings, after the first one. */
	static final String ADDED_SECTION = "security";

	/** The section whose title counts the new alerts. */
	static final String ALERTS = "alerts";

	/** The tabs of the lazy panels: rendered with the page, created once, created each time. */
	static final String SUMMARY = "summary";

	static final String REPORT = "report";

	static final String LIVE = "live";

	/** The tabs closed on the server, the letter and the export, and the one asking first. */
	static final String LETTER = "letter";

	static final String EXPORT = "export";

	static final String NOTES = "notes";

	/** The designs the gallery shows along the top, and the tabs it shows them with. */
	static final List<TabsDesign> TOP_DESIGNS = List.of(TabsDesign.SEGMENTED, TabsDesign.FOLDER,
		TabsDesign.LIFTED);

	static final Map<String, IIcon> TOP_TABS = icons("overview", SvgIcon.EYE, "specs",
		SvgIcon.RULER, "reviews", SvgIcon.STAR);

	/** The designs the gallery shows down the side, the tabs it shows them with and the one selected. */
	static final List<TabsDesign> SIDE_DESIGNS = List.of(TabsDesign.SIDEBAR, TabsDesign.STEPS,
		TabsDesign.CARDS);

	static final Map<String, IIcon> SIDE_TABS = icons("account", SvgIcon.USER, "shipping",
		SvgIcon.TRUCK, "payment", SvgIcon.CREDIT_CARD, "review", SvgIcon.CLIPBOARD_CHECK);

	static final String SIDE_SELECTED = "payment";

	/** The icons of the demo. */
	static final IIcon WELCOME_ICON = SvgIcon.BOOK;

	static final IIcon DOCUMENT_ICON = SvgIcon.FILE_LINES;

	static final IIcon INFO_ICON = SvgIcon.CIRCLE_INFO;

	static final IIcon MONTH_ICON = SvgIcon.CALENDAR_DAYS;

	private final TabbedPanel documents;

	private final Label status;

	private final TabbedPanel settings;

	private final TabbedPanel drafts;

	private final Label closing;

	private final Modal closingDialog;

	private String closingMessage;

	/** Whether the export runs, which keeps its tab from closing. */
	private boolean exporting;

	private String message;

	private int untitled;

	private boolean vertical = true;

	private TabsDesign design = TabsDesign.PILLS;

	/** The alerts not seen yet, which the title of the alerts counts. */
	private int alerts;

	/** The panels the lazy tabs created. */
	private int panels;

	/**
	 * Constructor.
	 */
	public TabbedPanelPage()
	{
		WebMarkupContainer themed = newThemedContainer("themed");
		add(themed);

		DemoCases cases = new DemoCases("cases", this);
		themed.add(cases);
		Fragment documentsCase = cases.addCase("documentsTitle", "documentsCase");
		Fragment settingsCase = cases.addCase("settingsTitle", "settingsCase");
		Fragment lazyCase = cases.addCase("lazyTitle", "lazyCase");
		Fragment monthsCase = cases.addCase("monthsTitle", "monthsCase");
		Fragment galleryCase = cases.addCase("galleryTitle", "galleryCase");

		status = new Label("status", () -> message != null ? message : getString("start"));
		status.setOutputMarkupId(true);
		documentsCase.add(status);

		documents = new TabbedPanel("documents")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onClosed(AjaxRequestTarget target, Tab tab)
			{
				say(target, "closed", ((DocumentTab)tab).document.getName());
			}
		};
		documents.setLabel(new ResourceModel("documents"));
		documents.addTab(new Tab("welcome", new ResourceModel("welcome"))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				Fragment panel = new Fragment(id, "welcomePanel", TabbedPanelPage.this);
				// rendered in the panel, the dialog is shown above the row of tabs all the same
				Modal dialog = new Modal("panelDialog");
				panel.add(dialog);
				panel.add(new AjaxLink<Void>("openPanelDialog")
				{
					private static final long serialVersionUID = 1L;

					@Override
					public void onClick(AjaxRequestTarget target)
					{
						dialog.open(new ResourceModel("panelDialogTitle"),
							new Label(Modal.BODY_ID, new ResourceModel("panelDialogBody")), target,
							IModalButtonFactory.close(new ResourceModel("panelDialogClose")));
					}
				}.add(new ButtonBehavior(ButtonBehavior.Variant.SECONDARY,
					ButtonBehavior.Size.SMALL)));
				return panel;
			}
		}.setIcon(WELCOME_ICON));
		DOCUMENTS.forEach(document -> documents.addTab(new DocumentTab(document.copy())));
		documentsCase.add(documents);

		documentsCase.add(new AjaxLink<Void>("newDocument")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				Document document = new Document(getString("untitled").replace("{0}",
					String.valueOf(++untitled)), "");
				DocumentTab tab = new DocumentTab(document);
				documents.addTab(tab, target).select(tab, target);
				say(target, "opened", document.getName());
			}
		}.add(new ButtonBehavior(ButtonBehavior.Variant.SECONDARY, ButtonBehavior.Size.SMALL)));

		Label selected = new Label("selected", this::describeSelected);
		selected.setOutputMarkupId(true);
		settingsCase.add(selected);

		settings = new TabbedPanel("settings")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setOrientation(vertical ? TabsOrientation.VERTICAL : TabsOrientation.HORIZONTAL);
				setDesign(design);
			}

			@Override
			protected void onSelected(AjaxRequestTarget target, Tab tab)
			{
				target.add(selected);
				if (ALERTS.equals(tab.getName()) && alerts > 0)
				{
					// seen: the title no longer counts them
					alerts = 0;
					updateTab(tab, target);
				}
			}
		};
		settings.setLabel(new ResourceModel("settings")).setSendToServer(true)
			.setOutputMarkupId(true);
		SECTIONS.forEach(section -> settings.addTab(newSection(section)));
		settingsCase.add(settings);

		settingsCase.add(new AjaxLink<Void>("newAlert")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				alerts++;
				// the title of the tab alone, the panels stay as they are
				settings.updateTab(settings.getTab(ALERTS), target);
			}
		}.add(new ButtonBehavior(ButtonBehavior.Variant.SECONDARY, ButtonBehavior.Size.SMALL)));
		settingsCase.add(new AjaxLink<Void>("addSection")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(settings.getTab(ADDED_SECTION) == null);
			}

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				// after the first section, rendering it alone
				Tab added = newSection(ADDED_SECTION);
				settings.addTab(added, 1, target).select(added, target);
				target.add(this, selected);
			}
		}.setOutputMarkupPlaceholderTag(true)
			.add(new ButtonBehavior(ButtonBehavior.Variant.SECONDARY, ButtonBehavior.Size.SMALL)));

		Form<Void> form = new Form<>("form");
		settingsCase.add(form);
		form.add(new CheckBox("vertical", new PropertyModel<>(this, "vertical"))
			.add(rerender(settings)));
		form.add(new Dropdown<>("design", new PropertyModel<>(this, "design"),
			Arrays.asList(TabsDesign.values()), new IChoiceRenderer<>()
			{
				private static final long serialVersionUID = 1L;

				@Override
				public Object getDisplayValue(TabsDesign design)
				{
					return getString("design." + design.name());
				}

				@Override
				public String getIdValue(TabsDesign design, int index)
				{
					return design.name();
				}
			}).setRequired(true).add(rerender(settings)));

		Label created = new Label("created", () -> getString("created")
			.replace("{0}", String.valueOf(panels)));
		created.setOutputMarkupId(true);
		lazyCase.add(created);
		TabbedPanel reports = new TabbedPanel("reports");
		reports.setLabel(new ResourceModel("reports"));
		reports.addTab(new Tab(SUMMARY, new ResourceModel(SUMMARY))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return new Label(id, new ResourceModel(SUMMARY + ".text"));
			}
		});
		reports.addTab(newReport(REPORT, created));
		reports.addTab(newReport(LIVE, created).setCaching(false));
		lazyCase.add(reports);

		closing = new Label("closing", () -> closingMessage != null ? closingMessage :
			getString("closingStart"));
		closing.setOutputMarkupId(true);
		documentsCase.add(closing);
		closingDialog = new Modal("closingDialog");
		documentsCase.add(closingDialog);
		drafts = new TabbedPanel("drafts")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected boolean onClosing(AjaxRequestTarget target, Tab tab, boolean modified)
			{
				String title = getString(tab.getName());
				if (EXPORT.equals(tab.getName()) && exporting)
				{
					sayClosing(target, "exportRunning", title);
					return false;
				}
				if (modified)
				{
					// a dialog of the page's own, the tab kept until the user chooses
					closingDialog.open(Model.of(getString("TabbedPanel.closeModifiedTitle")
						.replace("{0}", title)), new Label(Modal.BODY_ID, getString("letterChanges")
							.replace("{0}", title)), target,
						IModalButtonFactory.close(new ResourceModel("TabbedPanel.keep")),
						IModalButtonFactory.primary(new ResourceModel("TabbedPanel.discard"), t -> {
							closingDialog.close(t);
							closeTab(tab, t);
						}));
					return false;
				}
				return true;
			}

			@Override
			protected void onClosed(AjaxRequestTarget target, Tab tab)
			{
				sayClosing(target, "closed", getString(tab.getName()));
			}
		};
		drafts.setLabel(new ResourceModel("drafts"));
		drafts.addTab(new Tab(LETTER, new ResourceModel(LETTER))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				Fragment panel = new Fragment(id, "letterPanel", TabbedPanelPage.this);
				Form<Void> form = new Form<>("form");
				panel.add(form);
				form.add(new TextArea<>("text", Model.of(getString(LETTER + ".text")))
					.setLabel(new ResourceModel(LETTER)));
				return panel;
			}
		}.setClosable(true).setCloseOnServer(true));
		drafts.addTab(new Tab(EXPORT, new ResourceModel(EXPORT))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				Fragment panel = new Fragment(id, "exportPanel", TabbedPanelPage.this);
				Label state = new Label("state", () -> getString(exporting ? "exportBusy" :
					"exportIdle"));
				state.setOutputMarkupId(true);
				panel.add(state);
				panel.add(new AjaxLink<Void>("toggle")
				{
					private static final long serialVersionUID = 1L;

					@Override
					public void onClick(AjaxRequestTarget target)
					{
						exporting = !exporting;
						target.add(this, state);
					}
				}.setBody(() -> getString(exporting ? "stopExport" : "startExport"))
					.setOutputMarkupId(true)
					.add(new ButtonBehavior(ButtonBehavior.Variant.SECONDARY,
						ButtonBehavior.Size.SMALL)));
				return panel;
			}
		}.setClosable(true).setCloseOnServer(true));
		drafts.addTab(new Tab(NOTES, new ResourceModel(NOTES))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return new Label(id, new ResourceModel(NOTES + ".text"));
			}
		}.setClosable(true).setConfirmClose(new ResourceModel("notesQuestion")));
		documentsCase.add(drafts);

		TabbedPanel months = new TabbedPanel("months");
		months.setLabel(new ResourceModel("months"));
		for (Month month : Month.values())
		{
			months.addTab(new Tab(month.name().toLowerCase(Locale.ROOT), () -> monthName(month))
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected Component newPanel(String id)
				{
					return new Label(id, () -> getString("month.text").replace("{0}",
						monthName(month)));
				}
			}.setIcon(MONTH_ICON));
		}
		// the menu of all tabs, while they do not fit
		months.add(new TabsOverflowMenuBehavior());
		monthsCase.add(months);

		galleryCase.add(gallery("topDesigns", TOP_DESIGNS, TabsOrientation.HORIZONTAL, TOP_TABS,
			null));
		galleryCase.add(gallery("sideDesigns", SIDE_DESIGNS, TabsOrientation.VERTICAL, SIDE_TABS,
			SIDE_SELECTED));
	}

	/**
	 * @return the name of a month in the language of the page, capitalized
	 */
	String monthName(Month month)
	{
		Locale locale = getLocale();
		String name = month.getDisplayName(TextStyle.FULL_STANDALONE, locale);
		return name.substring(0, 1).toUpperCase(locale) + name.substring(1);
	}

	/**
	 * @return a lazy tab, its panel numbered as the server creates it, telling the page so
	 */
	private LazyTab newReport(String name, Component created)
	{
		return new LazyTab(name, new ResourceModel(name))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				panels++;
				RequestCycle.get().find(AjaxRequestTarget.class).ifPresent(target ->
					target.add(created));
				return new Label(id, getString(name + ".text").replace("{0}",
					String.valueOf(panels)));
			}
		};
	}

	/**
	 * @return the tab of a section of the settings; the title of the alerts counts the new ones
	 */
	private Tab newSection(String section)
	{
		IModel<String> title = ALERTS.equals(section) ? () -> alerts == 0 ? getString(ALERTS) :
			getString("alertsCount").replace("{0}", String.valueOf(alerts)) :
			new ResourceModel(section);
		return new Tab(section, title)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return new Label(id, new ResourceModel(section + ".text"));
			}
		};
	}

	/**
	 * @return the tabs of the gallery in some designs, each under its name
	 */
	private ListView<TabsDesign> gallery(String id, List<TabsDesign> designs,
		TabsOrientation orientation, Map<String, IIcon> tabs, String selected)
	{
		return new ListView<>(id, designs)
		{
			private static final long serialVersionUID = 1L;

			{
				// the tabs keep the tab the user selected when the page renders again
				setReuseItems(true);
			}

			@Override
			protected void populateItem(ListItem<TabsDesign> item)
			{
				TabsDesign shown = item.getModelObject();
				item.add(new Label("name", getString("design." + shown.name())));
				TabbedPanel example = new TabbedPanel("tabs", Model.of(selected));
				example.setDesign(shown).setOrientation(orientation)
					.setLabel(Model.of(getString("design." + shown.name())));
				tabs.forEach((name, icon) -> example.addTab(new Tab(name, new ResourceModel(name))
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected Component newPanel(String panelId)
					{
						return new Label(panelId, new ResourceModel(name + ".text"));
					}
				}.setIcon(icon)));
				item.add(example);
			}
		};
	}

	private static Map<String, IIcon> icons(Object... namesAndIcons)
	{
		Map<String, IIcon> icons = new LinkedHashMap<>();
		for (int i = 0; i < namesAndIcons.length; i += 2)
		{
			icons.put((String)namesAndIcons[i], (IIcon)namesAndIcons[i + 1]);
		}
		return Collections.unmodifiableMap(icons);
	}

	private static AjaxFormComponentUpdatingBehavior rerender(Component component)
	{
		return new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				target.add(component);
			}
		};
	}

	/**
	 * @return the tab of the settings selected, in words
	 */
	private String describeSelected()
	{
		return getString("selected").replace("{0}", getString(settings.getSelectedTab().getName()));
	}

	/**
	 * Says what happened below the documents.
	 */
	private void say(AjaxRequestTarget target, String key, String name)
	{
		message = getString(key).replace("{0}", name);
		target.add(status);
	}

	/**
	 * Says what became of a tab closed on the server, or asking first.
	 */
	private void sayClosing(AjaxRequestTarget target, String key, String name)
	{
		closingMessage = getString(key).replace("{0}", name);
		target.add(closing);
	}

	/**
	 * @return what the server knows of a document, in words
	 */
	String describe(Document document)
	{
		String text = document.getText();
		long lines = text.isEmpty() ? 0 : text.lines().count();
		return getString("info").replace("{0}", document.getName())
			.replace("{1}", String.valueOf(lines))
			.replace("{2}", String.valueOf(text.length()))
			.replace("{3}", getString(document.isModified() ? "unsaved" : "allSaved"));
	}

	/**
	 * @return the documents, in the order of their tabs
	 */
	public List<Document> getDocuments()
	{
		return documents.getTabs().stream().filter(DocumentTab.class::isInstance)
			.map(tab -> ((DocumentTab)tab).document).toList();
	}

	@Override
	protected String getFrameworkDemo()
	{
		return "tabs";
	}

	/**
	 * @return the texts, the documents, the sections and the icons as the page has them
	 */
	@Override
	protected JSONObject getFrameworkConfig()
	{
		JSONObject texts = FrameworkTabs.texts(this, "cases", "documentsTitle", "documents",
			"welcome", "welcomeText", "newDocument", "save", "about", "info", "unsaved", "allSaved",
			"untitled", "closed", "saved", "opened", "start", "settingsTitle", "settings", "vertical",
			"design", "selected", "galleryTitle", "alongTheTop", "downTheSide", "newAlert",
			"alertsCount", "addSection", "lazyTitle", "reports", "created", SUMMARY, SUMMARY + ".text",
			"closingTitle", "drafts", "closingStart", LETTER, LETTER + ".text", EXPORT, NOTES,
			NOTES + ".text", "notesQuestion", "letterChanges", "exportRunning", "exportIdle",
			"exportBusy", "startExport", "stopExport",
			REPORT, REPORT + ".text", LIVE, LIVE + ".text", "monthsTitle", "months", "month.text");
		for (TabsDesign each : TabsDesign.values())
		{
			texts.put("design." + each.name(), getString("design." + each.name()));
		}
		List<String> names = new ArrayList<>(SECTIONS);
		names.add(ADDED_SECTION);
		names.addAll(TOP_TABS.keySet());
		names.addAll(SIDE_TABS.keySet());
		for (String name : names)
		{
			texts.put(name, getString(name)).put(name + ".text", getString(name + ".text"));
		}
		JSONObject tabs = new JSONObject();
		for (String name : new String[] { "close", "modified", "closeModifiedTitle", "closeModified",
			"discard", "keep" })
		{
			tabs.put(name, getString("TabbedPanel." + name));
		}
		JSONArray documentsConfig = new JSONArray();
		DOCUMENTS.forEach(document -> documentsConfig.put(new JSONObject()
			.put("name", document.getName()).put("text", document.getText())));
		return new JSONObject()
			.put("texts", FrameworkTabs.withDropdownTexts(this, texts))
			.put("tabs", tabs)
			.put("documents", documentsConfig)
			.put("sections", new JSONArray(SECTIONS))
			.put("addedSection", ADDED_SECTION)
			.put("icons", new JSONObject()
				.put("welcome", WELCOME_ICON.getMarkup())
				.put("document", DOCUMENT_ICON.getMarkup())
				.put("info", INFO_ICON.getMarkup())
				.put("month", MONTH_ICON.getMarkup()))
			.put("months", new JSONArray(Arrays.stream(Month.values()).map(this::monthName)
				.toList()))
			.put("overflowLabel", getString("TabsOverflowMenuBehavior.label"))
			.put("vertical", vertical)
			.put("design", design.cssName())
			.put("designs", new JSONArray(Arrays.stream(TabsDesign.values()).map(TabsDesign::cssName)
				.toList()))
			.put("gallery", new JSONObject()
				.put("top", gallery(TOP_DESIGNS, TOP_TABS, null))
				.put("side", gallery(SIDE_DESIGNS, SIDE_TABS, SIDE_SELECTED)));
	}

	/**
	 * @return a part of the gallery as the apps take it: its designs, its tabs with their icons and
	 *         the tab selected
	 */
	private static JSONObject gallery(List<TabsDesign> designs, Map<String, IIcon> tabs,
		String selected)
	{
		JSONArray tabsConfig = new JSONArray();
		tabs.forEach((name, icon) -> tabsConfig.put(new JSONObject().put("name", name)
			.put("icon", icon.getMarkup())));
		JSONObject config = new JSONObject()
			.put("designs", new JSONArray(designs.stream().map(TabsDesign::cssName).toList()))
			.put("tabs", tabsConfig);
		if (selected != null)
		{
			config.put("selected", selected);
		}
		return config;
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		TabbedPanel.renderHeadItems(response);
		Popover.renderHeadItems(response);
		response.render(CssHeaderItem.forReference(
			new CssResourceReference(TabbedPanelPage.class, "TabbedPanelPage.css")));
	}

	/**
	 * @return whether the second tabs are down the side
	 */
	public boolean isVertical()
	{
		return vertical;
	}

	/**
	 * @param vertical
	 *            whether the second tabs are down the side
	 */
	public void setVertical(boolean vertical)
	{
		this.vertical = vertical;
	}

	/**
	 * @return the design of the second tabs
	 */
	public TabsDesign getDesign()
	{
		return design;
	}

	/**
	 * @param design
	 *            the design of the second tabs
	 */
	public void setDesign(TabsDesign design)
	{
		this.design = design;
	}

	/**
	 * The tab of a document: its text in a text area whose changes the server hears, marking the
	 * tab, and a button saving it; an action shows what the server knows of it.
	 */
	private class DocumentTab extends Tab
	{
		private static final long serialVersionUID = 1L;

		final Document document;

		DocumentTab(Document document)
		{
			super(Model.of(document.getName()));
			this.document = document;
			setIcon(DOCUMENT_ICON);
			setClosable(true);
			// the server tells, as it hears the changes
			setModified(false);
			addAction(new TabAction(INFO_ICON, new ResourceModel("about"))
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onClick(AjaxRequestTarget target, Tab tab, Component button)
				{
					// what the server knows, above the tab, pointing at the button
					new Popover(describe(document)).setTitle(document.getName())
						.setPlacement(PopoverPlacement.TOP_CENTER)
						.setVariant(document.isModified() ? PopoverVariant.WARNING :
							PopoverVariant.DEFAULT)
						.show(target, button);
				}
			});
		}

		@Override
		protected Component newPanel(String id)
		{
			Fragment panel = new Fragment(id, "documentPanel", TabbedPanelPage.this);
			Form<Void> form = new Form<>("form");
			panel.add(form);
			TextArea<String> text = new TextArea<>("text", new PropertyModel<>(document, "text"));
			text.setLabel(Model.of(document.getName()));
			text.add(new OnChangeAjaxBehavior()
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onUpdate(AjaxRequestTarget target)
				{
					if (!Boolean.valueOf(document.isModified()).equals(DocumentTab.this.getModified()))
					{
						documents.setModified(DocumentTab.this, document.isModified(), target);
					}
				}
			});
			form.add(text);
			form.add(new AjaxButton("save")
			{
				private static final long serialVersionUID = 1L;

				@Override
				protected void onSubmit(AjaxRequestTarget target)
				{
					document.save();
					documents.setModified(DocumentTab.this, false, target);
					say(target, "saved", document.getName());
				}
			}.add(new ButtonBehavior(ButtonBehavior.Variant.PRIMARY, ButtonBehavior.Size.SMALL)));
			return panel;
		}
	}

	/**
	 * A document: its name, its text and the text it was saved with.
	 */
	public static class Document implements Serializable
	{
		private static final long serialVersionUID = 1L;

		private final String name;

		private String text;

		private String saved;

		/**
		 * @param name
		 *            the name of the document
		 * @param text
		 *            its text, saved
		 */
		public Document(String name, String text)
		{
			this.name = name;
			this.text = text;
			this.saved = text;
		}

		/**
		 * @return a document of the same name and text, for a page of its own
		 */
		Document copy()
		{
			return new Document(name, text);
		}

		public String getName()
		{
			return name;
		}

		public String getText()
		{
			return text;
		}

		/**
		 * @param text
		 *            the text as the user changed it, {@code null} for none
		 */
		public void setText(String text)
		{
			this.text = text == null ? "" : text.replace("\r\n", "\n");
		}

		/**
		 * @return whether the text has changes not saved
		 */
		public boolean isModified()
		{
			return !text.equals(saved);
		}

		/**
		 * Saves the text.
		 */
		public void save()
		{
			saved = text;
		}
	}
}
