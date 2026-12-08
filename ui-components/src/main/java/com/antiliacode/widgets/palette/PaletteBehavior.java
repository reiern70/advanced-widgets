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
package com.antiliacode.widgets.palette;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.IAjaxRegionMarkupIdProvider;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.HeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.markup.parser.XmlPullParser;
import org.apache.wicket.markup.parser.XmlTag;
import org.apache.wicket.markup.transformer.AbstractTransformerBehavior;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.scrollbar.ScrollbarBehavior;
import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Turns a {@code <select multiple>} into a palette: the choices still available on the left, the
 * chosen ones on the right and arrow buttons between them moving the highlighted choices, or all
 * of them, from one side to the other. A double click, Enter or dragging a choice to the other
 * list moves it too. When the {@link #setOrdered(boolean) order matters}, the chosen ones keep the
 * order they were chosen in and are moved up and down with the buttons next to their list, Alt
 * with the arrow keys, or by dragging them; otherwise they show in the order of the choices. The
 * rows can show their numbers, and each palette can have its own titles over the lists. A filter
 * over the available ones underlines what it matched, how it matches being
 * {@link #setMatcher(IPaletteMatcher) pluggable}.
 * <p>
 * The server writes the palette, @antilia/rendered's palette contract: the select, the lists with
 * their first page of rows, the buttons and the filter, in the component's look; the palette
 * module of @antilia/rendered, {@link #JS}, moves the choices. The select stays in the page and
 * holds the choice, its selected options in the chosen order, so a form posts them in that order
 * and a {@code ListMultipleChoice} keeps it in its model. A change fires the select's
 * {@code change} event, so an {@code AjaxFormComponentUpdatingBehavior} on it is notified as with
 * a native select. Without JavaScript the native select is shown, {@link #SERVER_CSS}.
 * <p>
 * Neither the markup nor the script needs an inline style or script, so the palette works under a
 * strict Content Security Policy.
 * {@link Palette} is the form component with this behavior.
 *
 * @since 11.0.0
 */
public class PaletteBehavior extends AbstractTransformerBehavior
	implements
		IAjaxRegionMarkupIdProvider
{
	private static final long serialVersionUID = 1L;

	/** The script of the palette, {@code Wicket.Palette}. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		PaletteBehavior.class, "antilia-palette.js")
	{
		private static final long serialVersionUID = 1L;

		@Override
		public List<HeaderItem> getDependencies()
		{
			List<HeaderItem> dependencies = new ArrayList<>(super.getDependencies());
			dependencies.add(JavaScriptHeaderItem.forReference(
				Application.get().getJavaScriptLibrarySettings().getWicketAjaxReference()));
			return dependencies;
		}
	};

	/** The style sheet of the palette. */
	public static final ResourceReference CSS = new CssResourceReference(PaletteBehavior.class,
		"antilia-palette.css");

	/** The style sheet showing the select where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(
		PaletteBehavior.class, "antilia-palette-server.css");

	private static final String NATIVE = "antilia-palette-native";

	/** The most rows a list draws at a time, whatever page size is set. */
	private static final int MAX_PAGE_SIZE = 9999;

	/** The names of matchers a palette can name. */
	private static final Pattern MATCH_NAME = Pattern
		.compile("[A-Za-z][A-Za-z0-9_-]{0,63}");

	/** The buttons, in their order. */
	private static final List<String> BUTTONS = List.of("add", "add-all", "remove", "remove-all",
		"up", "down");

	/** The keys of the buttons' texts, under {@code Palette.}. */
	private static final Map<String, String> BUTTON_TEXTS = Map.of("add", "add", "add-all",
		"addAll", "remove", "remove", "remove-all", "removeAll", "up", "up", "down", "down");

	/** The arrows of the buttons. */
	private static final Map<String, String> ARROWS = Map.of("add", "\u203a", "add-all", "\u00bb",
		"remove", "\u2039", "remove-all", "\u00ab", "up", "\u2191", "down", "\u2193");

	/** The number of choices from which on the available ones have a filter, unless set otherwise. */
	public static final int DEFAULT_FILTER_THRESHOLD = 8;

	/** How many rows a list draws at first and adds at a time, unless set otherwise. */
	public static final int DEFAULT_PAGE_SIZE = 30;

	/** The keys of the texts, under {@code Palette.} in the bundles. */
	private static final String[] TEXTS = { "availableTitle", "selectedTitle", "add", "addAll",
			"remove", "removeAll", "up", "down", "filter", "empty" };

	private boolean ordered;

	private boolean filterable = true;

	private int filterThreshold = DEFAULT_FILTER_THRESHOLD;

	private IPaletteMatcher matcher = PaletteMatcher.ANYWHERE;

	private boolean numbered;

	private int pageSize = DEFAULT_PAGE_SIZE;

	private IModel<String> availableTitle;

	private IModel<String> selectedTitle;

	/**
	 * @return whether the order of the chosen ones matters
	 */
	public boolean isOrdered()
	{
		return ordered;
	}

	/**
	 * @param ordered
	 *            whether the order of the chosen ones matters: they keep the order they were chosen
	 *            in and can be moved up and down
	 * @return {@code this}
	 */
	public PaletteBehavior setOrdered(boolean ordered)
	{
		this.ordered = ordered;
		return this;
	}

	/**
	 * @return whether the available ones can have a filter
	 */
	public boolean isFilterable()
	{
		return filterable;
	}

	/**
	 * @param filterable
	 *            whether the available ones can have a filter, shown from the
	 *            {@link #setFilterThreshold(int) threshold} on; {@code true} unless set otherwise
	 * @return {@code this}
	 */
	public PaletteBehavior setFilterable(boolean filterable)
	{
		this.filterable = filterable;
		return this;
	}

	/**
	 * @return the number of choices from which on the available ones have a filter
	 */
	public int getFilterThreshold()
	{
		return filterThreshold;
	}

	/**
	 * @param filterThreshold
	 *            the number of choices from which on the available ones have a filter: 0 for
	 *            always, {@link Integer#MAX_VALUE} for never
	 * @return {@code this}
	 */
	public PaletteBehavior setFilterThreshold(int filterThreshold)
	{
		this.filterThreshold = Math.max(0, filterThreshold);
		return this;
	}

	/**
	 * @return how the filter matches the choices
	 */
	public IPaletteMatcher getMatcher()
	{
		return matcher;
	}

	/**
	 * @param matcher
	 *            how the filter matches the choices, underlining what it matched:
	 *            {@link PaletteMatcher#ANYWHERE} unless set otherwise, or {@code null}
	 * @return {@code this}
	 */
	public PaletteBehavior setMatcher(IPaletteMatcher matcher)
	{
		this.matcher = matcher == null ? PaletteMatcher.ANYWHERE : matcher;
		return this;
	}

	/**
	 * @return whether the rows of both lists show their number
	 */
	public boolean isNumbered()
	{
		return numbered;
	}

	/**
	 * @param numbered
	 *            whether the rows of both lists show their number, from 1, before their text
	 * @return {@code this}
	 */
	public PaletteBehavior setNumbered(boolean numbered)
	{
		this.numbered = numbered;
		return this;
	}

	/**
	 * @return how many rows a list draws at first, and adds each time it is scrolled to its end
	 */
	public int getPageSize()
	{
		return pageSize;
	}

	/**
	 * Long lists are drawn a page at a time: the first rows, more as the list is scrolled to its
	 * end. The filter searches all choices, drawn or not, and "add all" adds them all.
	 *
	 * @param pageSize
	 *            how many rows a list draws at first, and adds each time it is scrolled to its
	 *            end, {@link #DEFAULT_PAGE_SIZE} unless set otherwise; 0 draws them all
	 * @return {@code this}
	 */
	public PaletteBehavior setPageSize(int pageSize)
	{
		this.pageSize = Math.max(0, pageSize);
		return this;
	}

	/**
	 * @return the title of the list of the available choices, {@code null} for that of the
	 *         bundles, {@code Palette.availableTitle}
	 */
	public IModel<String> getAvailableTitle()
	{
		return availableTitle;
	}

	/**
	 * @param availableTitle
	 *            the title of the list of the available choices, {@code null} for that of the
	 *            bundles, {@code Palette.availableTitle}
	 * @return {@code this}
	 */
	public PaletteBehavior setAvailableTitle(IModel<String> availableTitle)
	{
		this.availableTitle = availableTitle;
		return this;
	}

	/**
	 * @return the title of the list of the chosen ones, {@code null} for that of the bundles,
	 *         {@code Palette.selectedTitle}
	 */
	public IModel<String> getSelectedTitle()
	{
		return selectedTitle;
	}

	/**
	 * @param selectedTitle
	 *            the title of the list of the chosen ones, {@code null} for that of the bundles,
	 *            {@code Palette.selectedTitle}
	 * @return {@code this}
	 */
	public PaletteBehavior setSelectedTitle(IModel<String> selectedTitle)
	{
		this.selectedTitle = selectedTitle;
		return this;
	}

	@Override
	public void bind(Component component)
	{
		super.bind(component);
		component.setOutputMarkupId(true);
	}

	@Override
	public void onComponentTag(Component component, ComponentTag tag)
	{
		super.onComponentTag(component, tag);
		if (!"select".equalsIgnoreCase(tag.getName()))
		{
			throw new WicketRuntimeException(
				"A PaletteBehavior can only be attached to a <select>, not to <" + tag.getName() +
					"> of " + component);
		}
		tag.put("multiple", "multiple");
		// the palette's style sheets size the select where no script runs
		tag.remove("size");
		CharSequence classes = tag.getAttribute("class");
		if (classes == null || !List.of(classes.toString().trim().split("\\s+")).contains(NATIVE))
		{
			tag.append("class", NATIVE, " ");
		}
	}

	@Override
	public String getAjaxRegionMarkupId(Component component)
	{
		return component.getMarkupId() + "-palette";
	}

	@Override
	public void renderHead(Component component, IHeaderResponse response)
	{
		super.renderHead(component, response);
		renderHeadItems(response);
		matcher.renderHead(response);
	}

	@Override
	public CharSequence transform(Component component, CharSequence output) throws Exception
	{
		Select select = Select.of(output);
		ILook look = Looks.of(component);
		String id = component.getMarkupId();
		List<Option> chosen = chosen(component, select);
		List<Option> available = new ArrayList<>(select.options);
		available.removeAll(chosen);
		boolean disabled = select.disabled;
		StringBuilder markup = new StringBuilder(output.length() * 4);
		markup.append("<div class=\"").append(classes(look, LookPart.PALETTE));
		if (ordered)
		{
			markup.append(" antilia-palette-ordered");
		}
		if (numbered)
		{
			markup.append(" antilia-palette-numbered");
		}
		if (disabled)
		{
			markup.append(" antilia-palette-disabled");
		}
		String match = matcher.getName();
		markup.append("\" id=\"").append(escape(getAjaxRegionMarkupId(component)))
			.append("\" data-antilia-palette=\"\" data-match=\"")
			.append(escape(match != null && MATCH_NAME.matcher(match).matches() ? match
				: PaletteMatcher.ANYWHERE.getName()))
			.append("\" data-page-size=\"").append(Math.min(pageSize, MAX_PAGE_SIZE))
			.append("\" data-active-class=\"")
			.append(classes(look, LookPart.PALETTE_ITEM_ACTIVE)).append("\">");
		markup.append(ordered ? select.reordered(output, chosen) : output);
		boolean filter = filterable && select.options.size() >= filterThreshold;
		writeSide(markup, look, id, "available", text(component, "availableTitle", availableTitle),
			available, filter, disabled, component);
		writeButtons(markup, look, LookPart.PALETTE_BUTTONS, disabled, component,
			Map.of("add", false, "add-all", movable(available), "remove", false, "remove-all",
				movable(chosen)));
		writeSide(markup, look, id, "selected", text(component, "selectedTitle", selectedTitle),
			chosen, false, disabled, component);
		if (ordered)
		{
			writeButtons(markup, look, LookPart.PALETTE_ORDER, disabled, component,
				Map.of("up", false, "down", false));
		}
		markup.append("<template>");
		writeItem(markup, look, null, null, -1);
		markup.append("<span class=\"").append(classes(look, LookPart.PALETTE_MATCH))
			.append("\"></span><div class=\"").append(classes(look, LookPart.PALETTE_MARKER))
			.append("\" aria-hidden=\"true\"></div><div class=\"")
			.append(classes(look, LookPart.PALETTE_GHOST))
			.append("\" aria-hidden=\"true\"></div></template>");
		return markup.append("</div>");
	}

	/**
	 * @return the chosen options: while the order matters, in the order of the component's value,
	 *         those it leaves out after them
	 */
	private List<Option> chosen(Component component, Select select)
	{
		List<Option> chosen = new ArrayList<>();
		if (ordered && component instanceof FormComponent<?> formComponent)
		{
			String value = formComponent.getValue();
			Map<String, Option> selected = new LinkedHashMap<>();
			select.options.stream().filter(Option::selected)
				.forEach(option -> selected.putIfAbsent(option.value(), option));
			if (!Strings.isEmpty(value))
			{
				for (String each : Strings.split(value, FormComponent.VALUE_SEPARATOR.charAt(0)))
				{
					Option option = selected.remove(each);
					if (option != null)
					{
						chosen.add(option);
					}
				}
			}
			chosen.addAll(selected.values());
			return chosen;
		}
		return select.options.stream().filter(Option::selected).toList();
	}

	private boolean movable(List<Option> options)
	{
		return options.stream().anyMatch(option -> !option.disabled());
	}

	private void writeSide(StringBuilder markup, ILook look, String id, String side, String title,
		List<Option> options, boolean filter, boolean disabled, Component component)
	{
		String list = id + "-" + side;
		markup.append("<div class=\"")
			.append(classes(look, LookPart.PALETTE_SIDE,
				"available".equals(side) ? LookPart.PALETTE_AVAILABLE : LookPart.PALETTE_SELECTED))
			.append("\"><div class=\"").append(classes(look, LookPart.PALETTE_TITLE))
			.append("\" id=\"").append(escape(list + "-title")).append("\">").append(escape(title))
			.append("</div>");
		if (filter)
		{
			String placeholder = escape(component.getString("Palette.filter"));
			markup.append("<input class=\"").append(classes(look, LookPart.PALETTE_FILTER))
				.append("\" type=\"search\" autocomplete=\"off\" aria-controls=\"")
				.append(escape(list)).append("\" placeholder=\"").append(placeholder)
				.append("\" aria-label=\"").append(placeholder).append('"');
			if (disabled)
			{
				markup.append(" disabled=\"\"");
			}
			markup.append('>');
		}
		markup.append("<div class=\"").append(classes(look, LookPart.SCROLLBAR))
			.append("\"><ul class=\"").append(classes(look, LookPart.PALETTE_LIST))
			.append("\" id=\"").append(escape(list)).append("\" tabindex=\"")
			.append(disabled ? "-1" : "0")
			.append("\" role=\"listbox\" aria-multiselectable=\"true\" aria-labelledby=\"")
			.append(escape(list + "-title")).append('"');
		if (disabled)
		{
			markup.append(" aria-disabled=\"true\"");
		}
		markup.append('>');
		int drawn = pageSize == 0 ? options.size() : Math.min(pageSize, options.size());
		for (int index = 0; index < drawn; index++)
		{
			writeItem(markup, look, list, options.get(index), index);
		}
		markup.append("</ul><div class=\"").append(classes(look, LookPart.PALETTE_EMPTY))
			.append('"');
		if (!options.isEmpty())
		{
			markup.append(" hidden=\"\"");
		}
		markup.append('>').append(escape(component.getString("Palette.empty")))
			.append("</div></div></div>");
	}

	/** Writes an item of a list, that of the template without an option. */
	private void writeItem(StringBuilder markup, ILook look, String list, Option option, int index)
	{
		markup.append("<li class=\"").append(classes(look, LookPart.PALETTE_ITEM)).append('"');
		if (option != null)
		{
			markup.append(" id=\"").append(escape(list + "-" + index)).append('"');
		}
		markup.append(" role=\"option\"");
		if (option != null)
		{
			markup.append(" data-value=\"").append(escape(option.value())).append('"');
		}
		markup.append(" aria-selected=\"false\"");
		if (option != null && option.disabled())
		{
			markup.append(" aria-disabled=\"true\"");
		}
		markup.append('>');
		if (numbered)
		{
			markup.append("<span class=\"").append(classes(look, LookPart.PALETTE_NUMBER))
				.append("\" aria-hidden=\"true\">");
			if (option != null)
			{
				markup.append(index + 1).append('.');
			}
			markup.append("</span>");
		}
		markup.append("<span class=\"").append(classes(look, LookPart.PALETTE_TEXT)).append("\">");
		if (option != null)
		{
			markup.append(escape(option.text()));
		}
		markup.append("</span></li>");
	}

	private static void writeButtons(StringBuilder markup, ILook look, LookPart group,
		boolean disabled, Component component, Map<String, Boolean> enabled)
	{
		markup.append("<div class=\"")
			.append(group == LookPart.PALETTE_ORDER
				? classes(look, LookPart.PALETTE_BUTTONS, LookPart.PALETTE_ORDER)
				: classes(look, LookPart.PALETTE_BUTTONS))
			.append("\" role=\"group\">");
		for (String name : BUTTONS)
		{
			Boolean on = enabled.get(name);
			if (on == null)
			{
				continue;
			}
			String text = escape(component.getString("Palette." + BUTTON_TEXTS.get(name)));
			markup.append("<button type=\"button\" class=\"")
				.append(classes(look, LookPart.PALETTE_BUTTON)).append(" antilia-palette-")
				.append(name).append("\" title=\"").append(text).append("\" aria-label=\"")
				.append(text).append('"');
			if (disabled || !on)
			{
				markup.append(" disabled=\"\"");
			}
			markup.append("><span class=\"").append(classes(look, LookPart.PALETTE_ARROW))
				.append("\" aria-hidden=\"true\">").append(ARROWS.get(name))
				.append("</span></button>");
		}
		markup.append("</div>");
	}

	private static String text(Component component, String key, IModel<String> title)
	{
		String text = title == null ? null : title.getObject();
		return Strings.isEmpty(text) ? component.getString("Palette." + key) : text;
	}

	private static String classes(ILook look, LookPart... parts)
	{
		return escape(look.getPartClasses(parts));
	}

	private static String escape(String text)
	{
		return Strings.escapeMarkup(text).toString();
	}

	/**
	 * @return the options of the script: the texts, whether the order matters, whether the rows
	 *         show their numbers, when to show the filter and how it matches, how many rows to
	 *         draw at a time and, while the order matters, the ids of the chosen ones in their
	 *         order, which the options of the select, in the order of the choices, do not have
	 */
	@Deprecated(since = "11.0.0")
	protected JSONObject newOptions(Component component)
	{
		JSONObject options = new JSONObject();
		options.put("ordered", ordered);
		options.put("numbered", numbered);
		options.put("filterable", filterable);
		options.put("filterThreshold", filterThreshold);
		options.put("match", matcher.getName());
		options.put("pageSize", pageSize);
		for (String text : TEXTS)
		{
			options.put(text, component.getString("Palette." + text));
		}
		putTitle(options, "availableTitle", availableTitle);
		putTitle(options, "selectedTitle", selectedTitle);
		if (ordered && component instanceof FormComponent<?> formComponent)
		{
			JSONArray selected = new JSONArray();
			String value = formComponent.getValue();
			if (!Strings.isEmpty(value))
			{
				for (String id : Strings.split(value, FormComponent.VALUE_SEPARATOR.charAt(0)))
				{
					selected.put(id);
				}
			}
			options.put("selected", selected);
		}
		return options;
	}

	private static void putTitle(JSONObject options, String key, IModel<String> title)
	{
		String text = title == null ? null : title.getObject();
		if (!Strings.isEmpty(text))
		{
			options.put(key, text);
		}
	}

	@Override
	public void detach(Component component)
	{
		super.detach(component);
		if (availableTitle != null)
		{
			availableTitle.detach();
		}
		if (selectedTitle != null)
		{
			selectedTitle.detach();
		}
	}

	/**
	 * Renders what the palette needs in the browser: {@link #JS}, {@link #CSS} and
	 * {@link #SERVER_CSS}, and the scroll bars of its lists, those of {@link ScrollbarBehavior}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		response.render(JavaScriptHeaderItem.forReference(ScrollbarBehavior.JS));
		response.render(CssHeaderItem.forReference(ScrollbarBehavior.CSS));
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
		response.render(CssHeaderItem.forReference(SERVER_CSS));
	}

	private record Option(String value, String text, boolean selected, boolean disabled, int start,
		int end)
	{
	}

	/** The options of the select a component wrote, and where each is in its markup. */
	private static final class Select
	{
		final List<Option> options = new ArrayList<>();
		boolean disabled;
		boolean grouped;

		static Select of(CharSequence markup) throws Exception
		{
			Select select = new Select();
			XmlPullParser parser = new XmlPullParser();
			parser.parse(markup);
			boolean found = false;
			boolean groupDisabled = false;
			XmlTag open = null;
			for (XmlTag tag = parser.nextTag(); tag != null; tag = parser.nextTag())
			{
				String name = tag.getName().toLowerCase(Locale.ROOT);
				if (tag.getNamespace() != null)
				{
					continue;
				}
				if ("select".equals(name) && !found && !tag.isClose())
				{
					found = true;
					select.disabled = tag.getAttribute("disabled") != null;
				}
				else if ("optgroup".equals(name))
				{
					select.grouped = true;
					groupDisabled = !tag.isClose() && tag.getAttribute("disabled") != null;
				}
				else if ("option".equals(name))
				{
					if (tag.isOpen())
					{
						open = tag;
					}
					else if (tag.isOpenClose())
					{
						select.add(tag, "", groupDisabled, tag.getPos() + tag.getLength());
					}
					else if (open != null)
					{
						select.add(open, text(parser
							.getInput(open.getPos() + open.getLength(), tag.getPos()).toString()),
							groupDisabled, tag.getPos() + tag.getLength());
						open = null;
					}
				}
			}
			if (!found)
			{
				throw new WicketRuntimeException("No <select> in " + markup);
			}
			return select;
		}

		private void add(XmlTag tag, String body, boolean groupDisabled, int end)
		{
			String text = body.isEmpty() && tag.getAttribute("label") != null
				? attribute(tag, "label") : body;
			String value = tag.getAttribute("value") != null ? attribute(tag, "value") : text;
			options.add(new Option(value, text, tag.getAttribute("selected") != null,
				groupDisabled || tag.getAttribute("disabled") != null, tag.getPos(), end));
		}

		/**
		 * @return the markup with the chosen options first, in their order, as a form posts the
		 *         selected ones in their order in the select; as it is with groups of options
		 */
		CharSequence reordered(CharSequence markup, List<Option> chosen)
		{
			if (grouped || options.isEmpty())
			{
				return markup;
			}
			Set<Option> first = Set.copyOf(chosen);
			StringBuilder written = new StringBuilder(markup.length());
			written.append(markup, 0, options.get(0).start());
			for (Option option : chosen)
			{
				written.append(markup, option.start(), option.end());
			}
			for (Option option : options)
			{
				if (!first.contains(option))
				{
					written.append(markup, option.start(), option.end());
				}
			}
			return written.append(markup, options.get(options.size() - 1).end(), markup.length());
		}

		private static String attribute(XmlTag tag, String name)
		{
			CharSequence value = tag.getAttribute(name);
			return value == null ? "" : Strings.unescapeMarkup(value.toString()).toString();
		}

		private static String text(String body)
		{
			return Strings.unescapeMarkup(body).toString().replaceAll("[ \\t\\n\\f\\r]+", " ")
				.strip();
		}
	}
}
