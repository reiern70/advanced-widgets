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
package com.antiliacode.widgets.dropdown;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.IAjaxRegionMarkupIdProvider;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.HeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.parser.XmlPullParser;
import org.apache.wicket.markup.parser.XmlTag;
import org.apache.wicket.markup.transformer.AbstractTransformerBehavior;
import org.apache.wicket.model.IComponentAssignedModel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.chips.Chips;
import com.antiliacode.widgets.scrollbar.ScrollbarBehavior;
import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONObject;

/**
 * Turns a {@code <select>}, single or multiple, into a drop-down that looks the same in every
 * browser and takes the colors of the {@link com.antiliacode.widgets.theme.Theme theme} it is in.
 * <p>
 * The select is written as the markup contract of {@code @antilia/rendered}'s drop-down
 * ({@code frontend/rendered/contract/dropdown.json}) says: in a wrapper, the region an Ajax update
 * of the component replaces, with the button showing the choice, the list of its options and a
 * {@code <template>}, all read from the options the select writes. That package's module, from
 * {@link #JS}, opens, filters and chooses in the browser. The select holds the choice, so a form
 * posts it as always, and a choice fires its {@code change} event for an
 * {@code AjaxFormComponentUpdatingBehavior}. Without JavaScript the select is shown. There is no
 * inline script or style, so the drop-down works under a strict Content Security Policy.
 * {@link Dropdown} and {@link MultiDropdown} are the form components with this behavior.
 *
 * @since 11.0.0
 */
public class DropdownBehavior extends AbstractTransformerBehavior
	implements
		IAjaxRegionMarkupIdProvider
{
	private static final long serialVersionUID = 1L;

	/** The script of the drop-downs, after Wicket's Ajax. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		DropdownBehavior.class, "antilia-dropdown.js")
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

	/** The style sheet of the drop-down. */
	public static final ResourceReference CSS = new CssResourceReference(DropdownBehavior.class,
		"antilia-dropdown.css");

	/** The style sheet showing the select of a drop-down where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(
		DropdownBehavior.class, "antilia-dropdown-server.css");

	/** The number of options from which on the list has a filter, unless set otherwise. */
	public static final int DEFAULT_FILTER_THRESHOLD = 8;

	/** The number of chosen options of a drop-down of several its button shows a chip of. */
	public static final int MAX_CHIPS = 3;

	/** The class of the select. */
	private static final String NATIVE = "antilia-dropdown-native";

	private IModel<String> placeholder;

	private int filterThreshold = DEFAULT_FILTER_THRESHOLD;

	/**
	 * @return the text the button shows while nothing is chosen, {@code null} for the default
	 */
	public IModel<String> getPlaceholder()
	{
		return placeholder;
	}

	/**
	 * @param placeholder
	 *            the text the button shows while nothing is chosen, {@code null} for the default;
	 *            an option of no choice with a text of its own shows that instead
	 * @return {@code this}
	 */
	public DropdownBehavior setPlaceholder(IModel<String> placeholder)
	{
		this.placeholder = placeholder;
		return this;
	}

	/**
	 * @return the number of options from which on the list has a filter
	 */
	public int getFilterThreshold()
	{
		return filterThreshold;
	}

	/**
	 * @param filterThreshold
	 *            the number of options from which on the list has a filter: 0 for always,
	 *            {@link Integer#MAX_VALUE} for never
	 * @return {@code this}
	 */
	public DropdownBehavior setFilterThreshold(int filterThreshold)
	{
		this.filterThreshold = Math.max(0, filterThreshold);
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
				"A DropdownBehavior can only be attached to a <select>, not to <" + tag.getName() +
					"> of " + component);
		}
		CharSequence classes = tag.getAttribute("class");
		if (classes == null || !List.of(classes.toString().trim().split("\\s+")).contains(NATIVE))
		{
			tag.append("class", NATIVE, " ");
		}
	}

	/**
	 * @return the id of the wrapper, which an Ajax update of the component replaces
	 */
	@Override
	public String getAjaxRegionMarkupId(Component component)
	{
		return component.getMarkupId() + "-dropdown";
	}

	@Override
	public void renderHead(Component component, IHeaderResponse response)
	{
		super.renderHead(component, response);
		renderHeadItems(response);
	}

	@Override
	public void detach(Component component)
	{
		super.detach(component);
		if (placeholder != null)
		{
			placeholder.detach();
		}
	}

	/**
	 * Writes the select in the contract's wrapper, with the button, the list and the template.
	 */
	@Override
	public CharSequence transform(Component component, CharSequence output) throws Exception
	{
		Select select = Select.of(output);
		ILook look = Looks.of(component);
		String id = component.getMarkupId();
		Texts texts = new Texts(component, placeholderText(component));
		StringBuilder markup = new StringBuilder(output.length() * 4);
		markup.append("<div class=\"").append(classes(look, LookPart.DROPDOWN));
		if (select.multiple)
		{
			markup.append(" antilia-dropdown-multiple");
		}
		markup.append("\" id=\"").append(escape(getAjaxRegionMarkupId(component)))
			.append("\" data-antilia-dropdown=\"\" data-active-class=\"")
			.append(classes(look, LookPart.DROPDOWN_OPTION_ACTIVE)).append('"');
		if (select.multiple)
		{
			markup.append(" data-more=\"").append(escape(texts.more)).append("\" data-remove=\"")
				.append(escape(texts.remove)).append('"');
		}
		markup.append('>').append(output);
		writeToggle(markup, look, id, select, texts);
		writeMenu(markup, look, id, select, texts);
		writeTemplate(markup, look, select, texts);
		return markup.append("</div>");
	}

	/** Writes the button: the choice, as a value, chips or the placeholder, and the arrow. */
	private static void writeToggle(StringBuilder markup, ILook look, String id, Select select,
		Texts texts)
	{
		List<Option> chosen = select.chosen();
		markup.append("<button type=\"button\" class=\"")
			.append(classes(look, LookPart.DROPDOWN_TOGGLE)).append("\" id=\"")
			.append(escape(id + "-toggle"))
			.append("\" aria-haspopup=\"listbox\" aria-expanded=\"false\" aria-controls=\"")
			.append(escape(id + "-list")).append('"');
		// the select is out of the assistive technologies' way: the button tells for it
		for (String name : List.of("aria-invalid", "aria-required", "aria-describedby"))
		{
			String value = select.attributes.get(name);
			if (value != null)
			{
				markup.append(' ').append(name).append("=\"").append(escape(value)).append('"');
			}
		}
		if (select.disabled)
		{
			markup.append(" disabled=\"\"");
		}
		if (!chosen.isEmpty())
		{
			markup.append(" title=\"")
				.append(escape(String.join(", ", chosen.stream().map(Option::text).toList())))
				.append('"');
		}
		markup.append('>');
		if (chosen.isEmpty())
		{
			markup.append("<span class=\"")
				.append(classes(look, LookPart.DROPDOWN_VALUE, LookPart.DROPDOWN_PLACEHOLDER))
				.append("\">").append(escape(select.noneText(texts.placeholder))).append("</span>");
		}
		else if (!select.multiple)
		{
			markup.append("<span class=\"").append(classes(look, LookPart.DROPDOWN_VALUE))
				.append("\">").append(escape(chosen.get(0).text())).append("</span>");
		}
		else
		{
			markup.append("<span class=\"").append(classes(look, LookPart.DROPDOWN_VALUE))
				.append("\">");
			for (Option option : chosen.subList(0, Math.min(MAX_CHIPS, chosen.size())))
			{
				writeChip(markup, look, option,
					select.disabled || option.disabled() ? null : texts.remove);
			}
			if (chosen.size() > MAX_CHIPS)
			{
				markup.append("<span class=\"")
					.append(classes(look, LookPart.CHIP, LookPart.CHIP_MORE))
					.append("\"><span class=\"").append(classes(look, LookPart.CHIP_TEXT))
					.append("\">")
					.append(escape(texts.more.replace("{0}",
						String.valueOf(chosen.size() - MAX_CHIPS))))
					.append("</span></span>");
			}
			markup.append("</span>");
		}
		markup.append("<span class=\"").append(classes(look, LookPart.DROPDOWN_ARROW))
			.append("\"></span></button>");
	}

	/** Writes the chip of a chosen option, with its x unless {@code remove} is {@code null}. */
	private static void writeChip(StringBuilder markup, ILook look, Option option, String remove)
	{
		markup.append("<span class=\"").append(classes(look, LookPart.CHIP))
			.append("\" data-index=\"").append(option.index()).append("\"><span class=\"")
			.append(classes(look, LookPart.CHIP_TEXT)).append("\">").append(escape(option.text()))
			.append("</span>");
		if (remove != null)
		{
			String label = escape(remove.replace("{0}", option.text()));
			markup.append("<span class=\"").append(classes(look, LookPart.CHIP_REMOVE))
				.append("\" role=\"button\" aria-label=\"").append(label).append("\" title=\"")
				.append(label).append("\"></span>");
		}
		markup.append("</span>");
	}

	/** Writes the list's box, hidden: the filter of a long list, the options and their groups. */
	private void writeMenu(StringBuilder markup, ILook look, String id, Select select, Texts texts)
	{
		markup.append("<div class=\"").append(classes(look, LookPart.DROPDOWN_MENU))
			.append("\" hidden=\"\" popover=\"manual\">");
		if (select.options.size() >= filterThreshold)
		{
			markup.append("<input class=\"").append(classes(look, LookPart.DROPDOWN_FILTER))
				.append("\" type=\"search\" autocomplete=\"off\" role=\"combobox\" " +
					"aria-autocomplete=\"list\" aria-expanded=\"true\" aria-controls=\"")
				.append(escape(id + "-list")).append("\" placeholder=\"")
				.append(escape(texts.filter)).append("\">");
		}
		markup.append("<div class=\"").append(classes(look, LookPart.SCROLLBAR))
			.append("\"><ul class=\"").append(classes(look, LookPart.DROPDOWN_LIST))
			.append("\" id=\"").append(escape(id + "-list"))
			.append("\" tabindex=\"-1\" role=\"listbox\"");
		if (select.multiple)
		{
			markup.append(" aria-multiselectable=\"true\"");
		}
		markup.append('>');
		Option shown = select.single();
		int groups = 0;
		Group group = null;
		for (Option option : select.options)
		{
			if (option.group() != group)
			{
				if (group != null)
				{
					markup.append("</ul></li>");
				}
				group = option.group();
				if (group != null)
				{
					String label = id + "-group-" + groups++;
					markup.append("<li class=\"").append(classes(look, LookPart.DROPDOWN_GROUP))
						.append("\" role=\"group\" aria-labelledby=\"").append(escape(label))
						.append("\"><div class=\"")
						.append(classes(look, LookPart.DROPDOWN_GROUP_LABEL)).append("\" id=\"")
						.append(escape(label)).append("\" role=\"presentation\">")
						.append(escape(group.label())).append("</div><ul class=\"")
						.append(classes(look, LookPart.DROPDOWN_GROUP_LIST))
						.append("\" role=\"none\">");
				}
			}
			boolean selected = select.multiple ? option.selected() : option == shown;
			markup.append("<li class=\"")
				.append(select.isNone(option)
					? classes(look, LookPart.DROPDOWN_OPTION, LookPart.DROPDOWN_OPTION_NONE)
					: classes(look, LookPart.DROPDOWN_OPTION))
				.append("\" id=\"").append(escape(id + "-option-" + option.index()))
				.append("\" role=\"option\" data-index=\"").append(option.index())
				.append("\" aria-selected=\"").append(selected).append('"');
			if (option.disabled())
			{
				markup.append(" aria-disabled=\"true\"");
			}
			markup.append('>');
			if (select.multiple)
			{
				markup.append("<span class=\"").append(classes(look, LookPart.DROPDOWN_CHECK))
					.append("\"></span>");
			}
			markup.append("<span class=\"").append(classes(look, LookPart.DROPDOWN_TEXT))
				.append("\">").append(escape(option.text())).append("</span></li>");
		}
		if (group != null)
		{
			markup.append("</ul></li>");
		}
		markup.append("</ul></div><div class=\"").append(classes(look, LookPart.DROPDOWN_EMPTY))
			.append("\" hidden=\"\">").append(escape(texts.noMatch)).append("</div></div>");
	}

	/** Writes the template of what the button shows: the value, the placeholder and the chips. */
	private static void writeTemplate(StringBuilder markup, ILook look, Select select, Texts texts)
	{
		markup.append("<template><span class=\"").append(classes(look, LookPart.DROPDOWN_VALUE))
			.append("\"></span><span class=\"")
			.append(classes(look, LookPart.DROPDOWN_VALUE, LookPart.DROPDOWN_PLACEHOLDER))
			.append("\">").append(escape(select.noneText(texts.placeholder))).append("</span>");
		if (select.multiple)
		{
			markup.append("<span class=\"").append(classes(look, LookPart.CHIP))
				.append("\" data-index=\"\"><span class=\"")
				.append(classes(look, LookPart.CHIP_TEXT)).append("\"></span><span class=\"")
				.append(classes(look, LookPart.CHIP_REMOVE))
				.append("\" role=\"button\"></span></span><span class=\"")
				.append(classes(look, LookPart.CHIP, LookPart.CHIP_MORE))
				.append("\"><span class=\"").append(classes(look, LookPart.CHIP_TEXT))
				.append("\"></span></span>");
		}
		markup.append("</template>");
	}

	/**
	 * @return the placeholder set, or the default one
	 */
	private String placeholderText(Component component)
	{
		String chosen = null;
		if (placeholder != null)
		{
			IModel<String> text = placeholder instanceof IComponentAssignedModel<String> assigned
				? assigned.wrapOnAssignment(component) : placeholder;
			chosen = text.getObject();
			text.detach();
		}
		return chosen != null ? chosen
			: component.getString("Dropdown.placeholder", null, "Choose…");
	}

	/**
	 * @param component
	 *            the select
	 * @return the options of the script that drew the drop-down in the browser before
	 * @deprecated the drop-down is written on the server, and nothing reads these options
	 */
	@Deprecated(since = "11.0.0")
	protected JSONObject newOptions(Component component)
	{
		Texts texts = new Texts(component, placeholderText(component));
		JSONObject options = new JSONObject();
		options.put("filterThreshold", filterThreshold);
		options.put("placeholder", texts.placeholder);
		options.put("filter", texts.filter);
		options.put("noMatch", texts.noMatch);
		options.put("more", texts.more);
		options.put("remove", texts.remove);
		return options;
	}

	/**
	 * Renders what the drop-down needs in the browser: {@link #JS}, {@link #CSS},
	 * {@link #SERVER_CSS}, the chips' style sheet and the scroll bars of its list, those of
	 * {@link ScrollbarBehavior}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		response.render(CssHeaderItem.forReference(Chips.CSS));
		response.render(JavaScriptHeaderItem.forReference(ScrollbarBehavior.JS));
		response.render(CssHeaderItem.forReference(ScrollbarBehavior.CSS));
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
		response.render(CssHeaderItem.forReference(SERVER_CSS));
	}

	private static String classes(ILook look, LookPart... parts)
	{
		return escape(look.getPartClasses(parts));
	}

	private static String escape(String text)
	{
		return Strings.escapeMarkup(text).toString();
	}

	/** The texts of a drop-down, in the language of the session. */
	private static final class Texts
	{
		final String placeholder;

		final String filter;

		final String noMatch;

		final String more;

		final String remove;

		Texts(Component component, String placeholder)
		{
			this.placeholder = placeholder;
			filter = component.getString("Dropdown.filter", null, "Filter…");
			noMatch = component.getString("Dropdown.noMatch", null, "No matches");
			more = component.getString("Dropdown.more", null, "+{0}");
			remove = component.getString("Dropdown.remove", null, "Remove {0}");
		}
	}

	/** A group of options, an {@code <optgroup>}, told from another of the same label. */
	private record Group(String label)
	{
		@Override
		public boolean equals(Object other)
		{
			return this == other;
		}

		@Override
		public int hashCode()
		{
			return System.identityHashCode(this);
		}
	}

	/** An option of the select, as it wrote it. */
	private record Option(int index, String value, String text, boolean selected,
		boolean disabled, Group group)
	{
	}

	/** The select as it wrote itself: its attributes and its options. */
	private static final class Select
	{
		final Map<String, String> attributes = new HashMap<>();

		final List<Option> options = new ArrayList<>();

		boolean multiple;

		boolean disabled;

		/**
		 * @return the select of the markup: its tag's attributes and its options with their
		 *         groups, unescaped
		 */
		static Select of(CharSequence markup) throws Exception
		{
			Select select = new Select();
			XmlPullParser parser = new XmlPullParser();
			parser.parse(markup);
			boolean found = false;
			Group group = null;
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
					for (String attribute : tag.getAttributes().keySet())
					{
						select.attributes.put(attribute.toLowerCase(Locale.ROOT),
							attribute(tag, attribute));
					}
					select.multiple = select.attributes.containsKey("multiple");
					select.disabled = select.attributes.containsKey("disabled");
				}
				else if ("optgroup".equals(name))
				{
					group = tag.isClose() ? null : new Group(attribute(tag, "label"));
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
						select.add(tag, "", group, groupDisabled);
					}
					else if (open != null)
					{
						select.add(open, text(parser
							.getInput(open.getPos() + open.getLength(), tag.getPos()).toString()),
							group, groupDisabled);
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

		private void add(XmlTag tag, String body, Group group, boolean groupDisabled)
		{
			String text = body.isEmpty() && tag.getAttribute("label") != null
				? attribute(tag, "label") : body;
			String value = tag.getAttribute("value") != null ? attribute(tag, "value") : text;
			options.add(new Option(options.size(), value, text,
				tag.getAttribute("selected") != null,
				groupDisabled || tag.getAttribute("disabled") != null, group));
		}

		/** @return the value of the tag's attribute, unescaped; "" for none */
		private static String attribute(XmlTag tag, String name)
		{
			CharSequence value = tag.getAttribute(name);
			return value == null ? "" : Strings.unescapeMarkup(value.toString()).toString();
		}

		/** @return the text of an option as a browser takes it: unescaped, its white space folded */
		private static String text(String body)
		{
			return Strings.unescapeMarkup(body).toString().replaceAll("[ \\t\\n\\f\\r]+", " ")
				.strip();
		}

		/**
		 * @return the chosen options of a value, as a browser chooses them: in a single select
		 *         the one it shows
		 */
		List<Option> chosen()
		{
			if (multiple)
			{
				return options.stream()
					.filter(option -> option.selected() && !option.value().isEmpty()).toList();
			}
			Option shown = single();
			return shown == null || shown.value().isEmpty() ? List.of() : List.of(shown);
		}

		/**
		 * @return the option a single select shows: the last one marked selected, else the first
		 *         that is not disabled; {@code null} for none or in a multiple select
		 */
		Option single()
		{
			if (multiple)
			{
				return null;
			}
			Option shown = null;
			for (Option option : options)
			{
				if (option.selected())
				{
					shown = option;
				}
			}
			return shown != null ? shown
				: options.stream().filter(option -> !option.disabled()).findFirst().orElse(null);
		}

		/** @return whether the option is that of no choice: of an empty value, in a single select */
		boolean isNone(Option option)
		{
			return !multiple && option.value().isEmpty();
		}

		/**
		 * @return the text of the placeholder: that of the option of no choice shown, else of the
		 *         first one, when it has a text; else the placeholder given
		 */
		String noneText(String placeholder)
		{
			Option shown = single();
			if (shown != null && isNone(shown) && !shown.text().isEmpty())
			{
				return shown.text();
			}
			return options.stream()
				.filter(option -> isNone(option) && !option.text().isEmpty())
				.map(Option::text).findFirst().orElse(placeholder);
		}
	}
}
