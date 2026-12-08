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
package com.antiliacode.widgets.tabs;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Iterator;
import java.util.List;

import org.apache.wicket.Application;
import org.apache.wicket.AttributeModifier;
import org.apache.wicket.Component;
import org.apache.wicket.IRequestListener;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxEventBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.panel.Fragment;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.markup.repeater.RepeatingView;
import org.apache.wicket.model.IComponentAssignedModel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.resource.CoreLibrariesContributor;
import org.apache.wicket.util.encoding.UrlEncoder;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.ScriptJson;
import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.menu.Menu;
import com.antiliacode.widgets.modal.IModalButtonFactory;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.modal.ModalButton;
import com.antiliacode.widgets.modal.ModalCloseButton;
import com.antiliacode.widgets.theme.LookBehavior;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;

/**
 * Tabs in the markup of {@code @antilia/rendered}'s tabs, run by its module through the Wicket adapter.
 *
 * @since 11.0.0
 */
public class TabbedPanel extends Panel implements IRequestListener
{
	private static final long serialVersionUID = 1L;

	/** The script of the tabs. */
	public static final ResourceReference JS = new JavaScriptResourceReference(TabbedPanel.class,
		"antilia-tabs.js");

	/** The style sheet of the tabs. */
	public static final ResourceReference CSS = TabsStyleBehavior.CSS;

	private static final String EVENT_PARAMETER = "event";

	private static final String TAB_PARAMETER = "tab";

	private static final String MODIFIED_PARAMETER = "modified";

	private static final String[] EVENTS = { "select", "close", "closing" };

	private static final String PANEL_ID = "panel";

	private final WebMarkupContainer element;

	private final WebMarkupContainer list;

	private final WebMarkupContainer menu;

	private final WebMarkupContainer panels;

	private final RepeatingView headers;

	private final RepeatingView entries;

	private final RepeatingView items;

	private final AbstractDefaultAjaxBehavior callback;

	private final List<Tab> tabs = new ArrayList<>();

	private TabsOrientation orientation = TabsOrientation.HORIZONTAL;

	private TabsDesign design = TabsDesign.TABS;

	private IModel<String> label;

	private boolean sendToServer;

	/**
	 * @param id
	 *            component id
	 */
	public TabbedPanel(String id)
	{
		this(id, null);
	}

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the name of the tab selected, empty for the first one; in the page when {@code null}
	 */
	public TabbedPanel(String id, IModel<String> model)
	{
		super(id, model == null ? Model.of((String)null) : model);

		element = new WebMarkupContainer("element")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				for (String event : EVENTS)
				{
					tag.put("data-antilia-on-" + event, callback.getCallbackUrl() + "&" +
						EVENT_PARAMETER + "=" + event);
				}
			}
		};
		element.setOutputMarkupId(true);
		element.add(new LookBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected LookPart[] getParts(Component component)
			{
				return new LookPart[] { LookPart.TABS, orientation.getPart(), design.getPart() };
			}
		});
		add(element);

		list = new WebMarkupContainer("list");
		list.setOutputMarkupId(true);
		list.add(AttributeModifier.replace("aria-orientation", () -> orientation.cssName()));
		list.add(AttributeModifier.replace("aria-label", () -> label != null ? label.getObject() :
			null));
		list.add(new LookBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected LookPart[] getParts(Component component)
			{
				return new LookPart[] { LookPart.TABS_LIST, design.getListPart() };
			}
		});
		element.add(list);
		headers = new TabsView("headers");
		list.add(headers);
		menu = newMenu();
		entries = new TabsView("entries");
		menu.add(entries);

		panels = new WebMarkupContainer("panels");
		panels.setOutputMarkupId(true);
		panels.add(new LookBehavior(LookPart.TABS_PANELS));
		element.add(panels);
		items = new TabsView("items");
		panels.add(items);

		callback = new AbstractDefaultAjaxBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void respond(AjaxRequestTarget target)
			{
				IRequestParameters parameters = getRequest().getRequestParameters();
				onBrowserEvent(target, parameters.getParameterValue(EVENT_PARAMETER).toOptionalString(),
					parameters.getParameterValue(TAB_PARAMETER).toOptionalString(),
					parameters.getParameterValue(MODIFIED_PARAMETER).toBoolean(false));
			}
		};
		element.add(callback);

		add(new WebMarkupContainer("confirm").setOutputMarkupPlaceholderTag(true).setVisible(false));
	}

	/** @return the menu of all tabs, in the list after the tabs */
	private WebMarkupContainer newMenu()
	{
		WebMarkupContainer overflow = new WebMarkupContainer("overflow");
		overflow.setOutputMarkupId(true);
		overflow.add(new LookBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected LookPart[] getParts(Component component)
			{
				return new LookPart[] { LookPart.MENU, menuOrientation(), LookPart.MENU_BAR };
			}
		});
		overflow.add(AttributeModifier.replace("data-current-classes",
			() -> Looks.of(overflow).getPartClasses(LookPart.MENU_CURRENT)));
		list.add(overflow);

		WebMarkupContainer bar = new WebMarkupContainer("bar");
		bar.add(new LookBehavior(LookPart.MENU_LIST, LookPart.MENU_LIST_BAR));
		bar.add(AttributeModifier.replace("aria-orientation", () -> orientation.cssName()));
		overflow.add(bar);
		WebMarkupContainer item = new WebMarkupContainer("item");
		bar.add(item);

		WebMarkupContainer button = new WebMarkupContainer("button");
		button.setOutputMarkupId(true);
		button.add(new LookBehavior(LookPart.MENU_CURRENT_PARENT));
		IModel<String> text = () -> getString("TabsOverflowMenuBehavior.label");
		button.add(AttributeModifier.replace("title", text));
		button.add(AttributeModifier.replace("aria-label", text));
		item.add(button);

		WebMarkupContainer submenu = new WebMarkupContainer("menu");
		submenu.setOutputMarkupId(true);
		submenu.add(new LookBehavior(LookPart.MENU_SUBMENU));
		submenu.add(AttributeModifier.replace("aria-labelledby", button::getMarkupId));
		button.add(AttributeModifier.replace("aria-controls", submenu::getMarkupId));
		item.add(submenu);
		return submenu;
	}

	private LookPart menuOrientation()
	{
		return LookPart.valueOf("MENU_" + orientation.name());
	}

	/**
	 * Adds a tab after the others.
	 *
	 * @param tab
	 *            the tab; given a name when it has none
	 * @return {@code this}
	 */
	public TabbedPanel addTab(Tab tab)
	{
		return addTab(tab, tabs.size());
	}

	/**
	 * Adds a tab at a place among the others.
	 *
	 * @param tab
	 *            the tab; given a name when it has none
	 * @param index
	 *            from 0 to {@code getTabs().size()}
	 * @return {@code this}
	 */
	public TabbedPanel addTab(Tab tab, int index)
	{
		Args.notNull(tab, "tab");
		if (index < 0 || index > tabs.size())
		{
			throw new IndexOutOfBoundsException("The tabs " + getPageRelativePath() + " have " +
				tabs.size() + " tabs, no place " + index);
		}
		if (Strings.isEmpty(tab.getName()))
		{
			tab.setName(headers.newChildId());
		}
		if (getTab(tab.getName()) != null)
		{
			throw new IllegalArgumentException("The tabs " + getPageRelativePath() +
				" have a tab named " + tab.getName() + " already");
		}
		tabs.add(index, tab);
		headers.add(newHeader(tab));
		entries.add(newEntry(tab));
		WebMarkupContainer item = newItem(tab);
		item.add(tab instanceof LazyTab ? new Unloaded() : tab.newPanel(PANEL_ID));
		items.add(item);
		return this;
	}

	/**
	 * Adds a tab via Ajax after the others, rendering only it.
	 *
	 * @param tab
	 *            the tab; given a name when it has none
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel addTab(Tab tab, AjaxRequestTarget target)
	{
		return addTab(tab, tabs.size(), target);
	}

	/**
	 * Adds a tab via Ajax at a place among the others, rendering only it.
	 *
	 * @param tab
	 *            the tab; given a name when it has none
	 * @param index
	 *            from 0 to {@code getTabs().size()}
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel addTab(Tab tab, int index, AjaxRequestTarget target)
	{
		addTab(tab, index);
		String name = tab.getName();
		String next = index + 1 < tabs.size() ? tabs.get(index + 1).getName() : null;
		Component header = headers.get(name);
		Component entry = entries.get(name);
		Component item = items.get(name);
		target.prependJavaScript("(function(){" +
			placeholder(list.getMarkupId(), header.getMarkupId(),
				next != null ? headers.get(next).getMarkupId() : list.get("overflow").getMarkupId()) +
			placeholder(menu.getMarkupId(), entry.getMarkupId(),
				next != null ? entries.get(next).getMarkupId() : null) +
			placeholder(panels.getMarkupId(), item.getMarkupId(),
				next != null ? items.get(next).getMarkupId() : null) + "})();");
		target.add(header, entry, item);
		return this;
	}

	/** @return a script putting an empty element of the id in the parent, before another or last */
	private static String placeholder(String parent, String id, String before)
	{
		String element = "var e=document.createElement('div');e.id=" + ScriptJson.quote(id) + ";";
		if (before == null)
		{
			return element + "document.getElementById(" + ScriptJson.quote(parent) +
				").appendChild(e);";
		}
		return element + "var p=document.getElementById(" + ScriptJson.quote(parent) +
			"),b=document.getElementById(" + ScriptJson.quote(before) +
			");p.insertBefore(e,b&&b.parentNode===p?b:null);";
	}

	/**
	 * Renders the tab of a tab and its entry in the menu again via Ajax, its panel left as it is.
	 *
	 * @param tab
	 *            the tab
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel updateTab(Tab tab, AjaxRequestTarget target)
	{
		Component header = headers.get(tab.getName());
		if (header == null || !tabs.contains(tab))
		{
			return this;
		}
		((MarkupContainer)header).get("actions").replaceWith(newActions(tab));
		target.add(header, entries.get(tab.getName()));
		return this;
	}

	/**
	 * Takes a tab away; the next one is selected when it was, or the previous one.
	 *
	 * @param tab
	 *            the tab
	 * @return {@code this}
	 */
	public TabbedPanel removeTab(Tab tab)
	{
		int index = tabs.indexOf(tab);
		if (index < 0)
		{
			return this;
		}
		if (tab == getSelectedTab())
		{
			Tab next = index + 1 < tabs.size() ? tabs.get(index + 1) :
				index > 0 ? tabs.get(index - 1) : null;
			setModelObject(next != null ? next.getName() : null);
		}
		tabs.remove(index);
		headers.remove(tab.getName());
		entries.remove(tab.getName());
		items.remove(tab.getName());
		return this;
	}

	/**
	 * Takes a tab away via Ajax; the browser selects the next one when it was selected.
	 *
	 * @param tab
	 *            the tab
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel removeTab(Tab tab, AjaxRequestTarget target)
	{
		if (tabs.contains(tab))
		{
			removeTabAndElements(tab, target);
		}
		return this;
	}

	/**
	 * Closes a tab via Ajax, asking nothing, and calls {@link #onClosed(AjaxRequestTarget, Tab)}.
	 *
	 * @param tab
	 *            the tab
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel closeTab(Tab tab, AjaxRequestTarget target)
	{
		if (!tabs.contains(tab))
		{
			return this;
		}
		removeTabAndElements(tab, target);
		onClosed(target, tab);
		return this;
	}

	private void removeTabAndElements(Tab tab, AjaxRequestTarget target)
	{
		String header = headers.get(tab.getName()).getMarkupId();
		String entry = entries.get(tab.getName()).getMarkupId();
		String item = items.get(tab.getName()).getMarkupId();
		removeTab(tab);
		target.appendJavaScript(removeElements(header, entry, item));
	}

	/** @return the script removing the elements of the ids, if any, by {@code Wicket.DOM.remove} */
	static String removeElements(String... ids)
	{
		StringBuilder script = new StringBuilder(
			"(function(){var r=function(i){var e=document.getElementById(i);" +
				"if(e){Wicket.DOM.remove(e);}};");
		for (String id : ids)
		{
			script.append("r(").append(ScriptJson.quote(id)).append(");");
		}
		return script.append("})();").toString();
	}

	/**
	 * @return the tabs, in order
	 */
	public List<Tab> getTabs()
	{
		return Collections.unmodifiableList(tabs);
	}

	/**
	 * @param name
	 *            the name of a tab
	 * @return the tab of the name, {@code null} when there is none
	 */
	public Tab getTab(String name)
	{
		return tabs.stream().filter(tab -> tab.getName().equals(name)).findFirst().orElse(null);
	}

	/**
	 * @return the model keeping the name of the tab selected
	 */
	@SuppressWarnings("unchecked")
	public IModel<String> getModel()
	{
		return (IModel<String>)getDefaultModel();
	}

	/**
	 * @return the name of the tab selected the model has, {@code null} for the first one
	 */
	public String getModelObject()
	{
		return getModel().getObject();
	}

	/**
	 * @param name
	 *            the name of the tab selected, {@code null} for the first one
	 * @return {@code this}
	 */
	public TabbedPanel setModelObject(String name)
	{
		setDefaultModelObject(name);
		return this;
	}

	/**
	 * @return the tab the model names, or the first one; {@code null} without tabs
	 */
	public Tab getSelectedTab()
	{
		Tab named = getTab(getModelObject());
		return named != null ? named : tabs.isEmpty() ? null : tabs.get(0);
	}

	/**
	 * Selects a tab, the next time the tabs are rendered.
	 *
	 * @param tab
	 *            the tab
	 * @return {@code this}
	 */
	public TabbedPanel select(Tab tab)
	{
		return setModelObject(tab != null ? tab.getName() : null);
	}

	/**
	 * Selects a tab via Ajax, rendering the list of tabs again.
	 *
	 * @param tab
	 *            the tab
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel select(Tab tab, AjaxRequestTarget target)
	{
		select(tab);
		if (tab != null)
		{
			loadSelected(tab, target);
			target.add(list);
		}
		return this;
	}

	/**
	 * @param tab
	 *            a tab of the tabs
	 * @return whether its panel is there: not for a {@link LazyTab} not selected yet, or dropped
	 */
	public boolean isLoaded(Tab tab)
	{
		WebMarkupContainer item = tab != null ? (WebMarkupContainer)items.get(tab.getName()) : null;
		return item != null && !(item.get(PANEL_ID) instanceof Unloaded);
	}

	private boolean load(Tab tab)
	{
		if (isLoaded(tab) || !tabs.contains(tab))
		{
			return false;
		}
		((WebMarkupContainer)items.get(tab.getName())).replace(tab.newPanel(PANEL_ID));
		return true;
	}

	private boolean unload(Tab tab)
	{
		if (!isLoaded(tab))
		{
			return false;
		}
		((WebMarkupContainer)items.get(tab.getName())).replace(new Unloaded());
		return true;
	}

	private static boolean isDropping(Tab tab)
	{
		return tab instanceof LazyTab lazy && !lazy.isCaching();
	}

	/** Loads the panel of the tab selected and drops those of the others not caching. */
	private void loadSelected(Tab selected, AjaxRequestTarget target)
	{
		if (load(selected) && target != null)
		{
			target.add(items.get(selected.getName()));
		}
		for (Tab tab : tabs)
		{
			if (tab != selected && isDropping(tab) && unload(tab) && target != null)
			{
				target.add(items.get(tab.getName()));
			}
		}
	}

	/**
	 * Says whether the panel of a tab has changes not saved, rendering its tab again via Ajax.
	 *
	 * @param tab
	 *            the tab
	 * @param modified
	 *            whether the panel has changes not saved; {@code null} for the browser to tell by its
	 *            fields
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public TabbedPanel setModified(Tab tab, Boolean modified, AjaxRequestTarget target)
	{
		tab.setModified(modified);
		if (tabs.contains(tab))
		{
			target.add(headers.get(tab.getName()), entries.get(tab.getName()));
		}
		return this;
	}

	private void onBrowserEvent(AjaxRequestTarget target, String event, String name,
		boolean modified)
	{
		Tab tab = getTab(name);
		if (tab == null)
		{
			return;
		}
		switch (event == null ? "" : event)
		{
			case "load" -> {
				load(tab);
				target.add(items.get(name));
				onSelectedInBrowser(target, tab);
			}
			case "select" -> onSelectedInBrowser(target, tab);
			case "close" -> {
				if (tab.isClosable())
				{
					removeTabAndElements(tab, target);
					onClosed(target, tab);
				}
			}
			case "closing" -> {
				if (tab.isClosable())
				{
					onClosingInBrowser(target, tab, modified);
				}
			}
			default -> {
			}
		}
	}

	private void onSelectedInBrowser(AjaxRequestTarget target, Tab tab)
	{
		loadSelected(tab, target);
		if (!tab.getName().equals(getModelObject()))
		{
			setModelObject(tab.getName());
			onSelected(target, tab);
		}
	}

	private void onClosingInBrowser(AjaxRequestTarget target, Tab tab, boolean modified)
	{
		if (tab.isCloseOnServer())
		{
			if (onClosing(target, tab, modified))
			{
				closeTab(tab, target);
			}
			return;
		}
		String question = questionOf(tab, this);
		if (!modified && Strings.isEmpty(question))
		{
			closeTab(tab, target);
			return;
		}
		String title = titleOf(tab);
		String name = tab.getName();
		Modal confirm = new Modal("confirm");
		confirm.setMarkupId(get("confirm").getMarkupId());
		confirm.setSize(Modal.Size.SMALL).setFoldable(false);
		confirm.add(new LookBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected LookPart[] getParts(Component component)
			{
				return new LookPart[] { confirm.isOpen() ? LookPart.TABS_CONFIRM : null };
			}
		});
		addOrReplace(confirm);
		IModalButtonFactory discard = id -> new ModalButton(id, Model.of(getString(
			modified || Strings.isEmpty(question) ? "TabbedPanel.discard" : "TabbedPanel.close")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget answer)
			{
				confirm.close(answer);
				Tab closed = getTab(name);
				if (closed != null)
				{
					closeTab(closed, answer);
				}
			}
		}.setVariant(ButtonBehavior.Variant.DANGER)
			.add(AttributeModifier.replace("data-confirm", "discard"));
		IModalButtonFactory keep = id -> new ModalCloseButton(id,
			Model.of(getString("TabbedPanel.keep"))).add(AttributeModifier.replace("data-confirm", "keep"));
		confirm.open(Model.of(format("TabbedPanel.closeModifiedTitle", title)),
			new Label(Modal.BODY_ID, Strings.isEmpty(question) ?
				format("TabbedPanel.closeModified", title) : question.replace("{0}", title)),
			target, keep, discard);
	}

	private String format(String key, String title)
	{
		return getString(key).replace("{0}", title);
	}

	private static String questionOf(Tab tab, Component component)
	{
		return tab.getConfirmClose() != null ?
			assigned(tab.getConfirmClose(), component).getObject() : null;
	}

	private String titleOf(Tab tab)
	{
		Component header = headers.get(tab.getName());
		return header != null ? header.get("button:title").getDefaultModelObjectAsString() : "";
	}

	/**
	 * Called when the user selected another tab.
	 *
	 * @param target
	 *            the Ajax request target
	 * @param tab
	 *            the tab selected
	 */
	protected void onSelected(AjaxRequestTarget target, Tab tab)
	{
	}

	/**
	 * Called when the user closes a {@link Tab#setCloseOnServer(boolean) tab closed on the server}.
	 *
	 * @param target
	 *            the Ajax request target
	 * @param tab
	 *            the tab
	 * @param modified
	 *            whether its panel has changes not saved, as the browser sees them
	 * @return whether it closes; {@code false} leaves it to {@link #closeTab(Tab, AjaxRequestTarget)}
	 */
	protected boolean onClosing(AjaxRequestTarget target, Tab tab, boolean modified)
	{
		return true;
	}

	/**
	 * Called when a tab was closed, and taken away.
	 *
	 * @param target
	 *            the Ajax request target
	 * @param tab
	 *            the tab
	 */
	protected void onClosed(AjaxRequestTarget target, Tab tab)
	{
	}

	/** Selects the tab of a link followed without the script. */
	@Override
	public void onRequest()
	{
		Tab tab = getTab(getRequest().getRequestParameters().getParameterValue(TAB_PARAMETER)
			.toOptionalString());
		if (tab != null)
		{
			select(tab);
		}
	}

	/**
	 * @return where the tabs are, {@link TabsOrientation#HORIZONTAL} by default
	 */
	public TabsOrientation getOrientation()
	{
		return orientation;
	}

	/**
	 * @param orientation
	 *            along the top of the panels or down their left side
	 * @return {@code this}
	 */
	public TabbedPanel setOrientation(TabsOrientation orientation)
	{
		this.orientation = orientation == null ? TabsOrientation.HORIZONTAL : orientation;
		return this;
	}

	/**
	 * @return the design of the tabs, {@link TabsDesign#TABS} by default
	 */
	public TabsDesign getDesign()
	{
		return design;
	}

	/**
	 * @param design
	 *            the design of the tabs
	 * @return {@code this}
	 */
	public TabbedPanel setDesign(TabsDesign design)
	{
		this.design = design == null ? TabsDesign.TABS : design;
		return this;
	}

	/**
	 * @param label
	 *            the accessible name of the list of tabs, {@code null} for none
	 * @return {@code this}
	 */
	public TabbedPanel setLabel(IModel<String> label)
	{
		this.label = assigned(label, this);
		return this;
	}

	private static IModel<String> assigned(IModel<String> model, Component component)
	{
		return model instanceof IComponentAssignedModel<String> assigned ?
			assigned.wrapOnAssignment(component) : model;
	}

	/**
	 * @return what {@link #setSendToServer(boolean)} was given
	 * @deprecated the browser tells the server each tab selected.
	 */
	@Deprecated(since = "11.0.0")
	public boolean isSendToServer()
	{
		return sendToServer;
	}

	/**
	 * @param sendToServer
	 *            ignored
	 * @return {@code this}
	 * @deprecated the browser tells the server each tab selected.
	 */
	@Deprecated(since = "11.0.0")
	public TabbedPanel setSendToServer(boolean sendToServer)
	{
		this.sendToServer = sendToServer;
		return this;
	}

	/**
	 * @return the markup id of the element of the tabs
	 */
	public String getTabsMarkupId()
	{
		return element.getMarkupId();
	}

	@Override
	protected void onBeforeRender()
	{
		Tab selected = getSelectedTab();
		if (selected != null)
		{
			loadSelected(selected, null);
		}
		super.onBeforeRender();
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		renderHeadItems(response);
	}

	private Component newHeader(Tab tab)
	{
		Fragment header = new Fragment(tab.getName(), "header", this)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.TAB,
					Boolean.TRUE.equals(tab.getModified()) ? LookPart.TAB_MODIFIED : null);
				tag.put("role", "presentation");
				tag.put("data-tab", tab.getName());
				if (tab == getSelectedTab())
				{
					tag.put("data-selected", "");
				}
				if (tab.isClosable() && (tab.isCloseOnServer() ||
					!Strings.isEmpty(questionOf(tab, this))))
				{
					tag.put("data-close-on-request", "");
				}
				if (tab.getModified() != null)
				{
					tag.put("data-modified", tab.getModified().toString());
				}
			}
		};
		header.setOutputMarkupId(true);

		WebMarkupContainer button = new WebMarkupContainer("button")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				boolean selected = tab == getSelectedTab();
				tag.put("href", hrefOf(tab));
				tag.put("aria-selected", String.valueOf(selected));
				tag.put("aria-controls", items.get(tab.getName()).getMarkupId());
				tag.put("tabindex", selected ? "0" : "-1");
			}
		};
		button.setOutputMarkupId(true);
		button.add(new LookBehavior(LookPart.TAB_BUTTON));
		header.add(button);
		button.add(newIcon(tab).add(new LookBehavior(LookPart.TAB_ICON)));
		button.add(new Label("title", tab.getTitle()).add(new LookBehavior(LookPart.TAB_TITLE)));
		button.add(newMark(tab, LookPart.TAB_MARK));

		header.add(newActions(tab));
		WebMarkupContainer close = new WebMarkupContainer("close")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(tab.isClosable());
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				String text = getString("TabbedPanel.close");
				String title = titleOf(tab);
				tag.put("title", text);
				tag.put("aria-label", Strings.isEmpty(title) ? text : text + " " + title);
				tag.put("tabindex", tab == getSelectedTab() ? "0" : "-1");
			}
		};
		close.add(new LookBehavior(LookPart.TAB_CLOSE));
		header.add(close);
		return header;
	}

	private CharSequence hrefOf(Tab tab)
	{
		return urlForListener(new PageParameters()) + "&" + TAB_PARAMETER + "=" +
			UrlEncoder.QUERY_INSTANCE.encode(tab.getName(), StandardCharsets.UTF_8);
	}

	private static Component newIcon(Tab tab)
	{
		return new Label("icon", () -> tab.getIcon() != null ? tab.getIcon().getMarkup() : null)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(tab.getIcon() != null);
			}
		}.setEscapeModelStrings(false);
	}

	/** @return the mark of changes not saved: on closable tabs, and on those said modified or not */
	private Component newMark(Tab tab, LookPart part)
	{
		WebMarkupContainer mark = new WebMarkupContainer("mark")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(tab.isClosable() || tab.getModified() != null);
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				String text = getString("TabbedPanel.modified");
				tag.put("title", text);
				tag.put("aria-label", text);
				if (!Boolean.TRUE.equals(tab.getModified()))
				{
					tag.put("hidden", "");
				}
			}
		};
		if (part != null)
		{
			mark.add(new LookBehavior(part));
		}
		return mark;
	}

	private WebMarkupContainer newActions(Tab tab)
	{
		WebMarkupContainer actions = new WebMarkupContainer("actions")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(!tab.getActions().isEmpty());
			}
		};
		actions.add(new LookBehavior(LookPart.TAB_ACTIONS));
		RepeatingView buttons = new RepeatingView("action");
		for (TabAction action : tab.getActions())
		{
			buttons.add(newAction(buttons.newChildId(), tab, action));
		}
		actions.add(buttons);
		return actions;
	}

	private Component newAction(String id, Tab tab, TabAction action)
	{
		Label button = new Label(id, () -> action.getIcon().getMarkup())
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				tag.put("tabindex", tab == getSelectedTab() ? "0" : "-1");
			}
		};
		button.setEscapeModelStrings(false);
		button.setOutputMarkupId(true);
		IModel<String> title = assigned(action.getTitle(), button);
		button.add(AttributeModifier.replace("title", title));
		button.add(AttributeModifier.replace("aria-label", title));
		button.add(new AjaxEventBehavior("click")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onEvent(AjaxRequestTarget target)
			{
				action.onClick(target, tab, getComponent());
			}
		});
		return button;
	}

	private Component newEntry(Tab tab)
	{
		Fragment entry = new Fragment(tab.getName(), "entry", this);
		entry.setOutputMarkupId(true);
		entry.add(new LookBehavior(LookPart.MENU_SUBMENU_ITEM));
		entry.add(AttributeModifier.replace("role", "none"));
		WebMarkupContainer link = new WebMarkupContainer("link")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				boolean selected = tab == getSelectedTab();
				Looks.addClasses(tag, Looks.of(this), LookPart.MENU_SUBMENU_LINK,
					selected ? LookPart.MENU_CURRENT : null);
				tag.put("href", hrefOf(tab));
				tag.put("data-tab", tab.getName());
				if (selected)
				{
					tag.put("aria-current", "true");
				}
			}
		};
		entry.add(link);
		link.add(newIcon(tab).add(new LookBehavior(LookPart.MENU_ICON)));
		link.add(new Label("label", tab.getTitle()).add(new LookBehavior(LookPart.MENU_LABEL)));
		link.add(newMark(tab, null));
		return entry;
	}

	private WebMarkupContainer newItem(Tab tab)
	{
		WebMarkupContainer item = new WebMarkupContainer(tab.getName())
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.TABS_PANEL);
				tag.put("role", "tabpanel");
				tag.put("data-tab", tab.getName());
				tag.put("aria-labelledby", headers.get(tab.getName() + ":button").getMarkupId());
				if (tab != getSelectedTab())
				{
					tag.put("hidden", "");
				}
				if (!isLoaded(tab))
				{
					tag.put("data-load", "");
				}
			}
		};
		item.setOutputMarkupId(true);
		return item;
	}

	private static class Unloaded extends Label
	{
		private static final long serialVersionUID = 1L;

		Unloaded()
		{
			super(PANEL_ID, "");
		}
	}

	/** Children in the order of the tabs. */
	private class TabsView extends RepeatingView
	{
		private static final long serialVersionUID = 1L;

		TabsView(String id)
		{
			super(id);
		}

		@Override
		protected Iterator<Component> renderIterator()
		{
			List<Component> children = new ArrayList<>();
			for (Tab tab : tabs)
			{
				Component child = get(tab.getName());
				if (child != null)
				{
					children.add(child);
				}
			}
			return children.iterator();
		}
	}

	@Override
	protected void onDetach()
	{
		tabs.forEach(Tab::detach);
		if (label != null)
		{
			label.detach();
		}
		super.onDetach();
	}

	/**
	 * Renders {@link #JS}, {@link #CSS} and the style sheets of the menu of all tabs and of the dialog.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		CoreLibrariesContributor.contributeAjax(Application.get(), response);
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(ButtonBehavior.CSS));
		response.render(CssHeaderItem.forReference(Modal.CSS));
		response.render(CssHeaderItem.forReference(Menu.CSS));
		response.render(CssHeaderItem.forReference(CSS));
	}
}
