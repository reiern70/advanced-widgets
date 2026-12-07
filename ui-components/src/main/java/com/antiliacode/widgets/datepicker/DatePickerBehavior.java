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
package com.antiliacode.widgets.datepicker;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeParseException;
import java.time.temporal.WeekFields;
import java.util.ArrayList;
import java.util.LinkedHashMap;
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
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.markup.parser.XmlPullParser;
import org.apache.wicket.markup.parser.XmlTag;
import org.apache.wicket.markup.transformer.AbstractTransformerBehavior;
import org.apache.wicket.model.IComponentAssignedModel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONObject;

/**
 * Turns an {@code <input>} holding a date as ISO text, 2026-10-09, or a date and time,
 * 2026-10-09T14:30, into a date picker that takes the colors of the
 * {@link com.antiliacode.widgets.theme.Theme theme} it is in.
 * <p>
 * The behavior writes the date picker of {@code @antilia/rendered}'s contract around the input,
 * which becomes an {@code <input type="date">}, or {@code type="datetime-local"}, holding the value
 * as ISO text: a text field showing the date the way the {@link #setLocale(Locale) locale} writes it,
 * 09.10.2026 in Germany and 10/09/2026 in the United States, a button and a calendar, with the names
 * of the months and the days of the locale, the first day of its week, which a locale of a
 * language alone, such as German, takes from its likeliest country, and its clock; the Unicode
 * extensions {@code fw} and {@code hc} of the locale choose another first day or clock. The texts of
 * the buttons come from the bundles, in the language of the session. {@link #JS} reads typed text
 * and draws the calendar in the browser, with no inline script or style, so the picker works under
 * a strict Content Security Policy; without script, the page shows the input itself. A form posts
 * the input as always, and a change fires its {@code change} event, so an
 * {@code AjaxFormComponentUpdatingBehavior} on it is notified. Text that is no date stays in the
 * field, shown invalid, and posts no date.
 * <p>
 * The calendar is used with the mouse, touch or the keyboard: the arrow keys move by a day or a
 * week, Page Up and Page Down by a month, with Shift by a year, Enter chooses and Escape closes; its
 * title shows the months of the year, and then the years, to choose from. While open, it is shown
 * in the top layer, under the field or above it where there is no room below. Its id is
 * {@code <input id>-calendar}; an Ajax update of the component replaces the whole date picker,
 * {@code <input id>-datepicker}. {@link DatePicker} and {@link DateTimePicker} are the form
 * components with this behavior.
 *
 * @since 11.0.0
 */
public class DatePickerBehavior extends AbstractTransformerBehavior
	implements
		IAjaxRegionMarkupIdProvider
{
	private static final long serialVersionUID = 1L;

	/** The script of the date pickers, after Wicket's Ajax. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		DatePickerBehavior.class, "antilia-date-picker.js")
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

	/** The style sheet of the date picker. */
	public static final ResourceReference CSS = new CssResourceReference(DatePickerBehavior.class,
		"antilia-date-picker.css");

	/** The style sheet showing the input of a date picker where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(
		DatePickerBehavior.class, "antilia-date-picker-server.css");

	/** The class of the input. */
	private static final String NATIVE = "antilia-datepicker-native";

	/** The title of twelve years, from the first to the last. */
	private static final String YEARS_TITLE = "{first} \u2013 {last}";

	private final boolean time;

	private Locale locale;

	private String minimum;

	private String maximum;

	private int minuteStep = 1;

	private IModel<String> placeholder;

	/**
	 * A picker of dates.
	 */
	public DatePickerBehavior()
	{
		this(false);
	}

	/**
	 * @param time
	 *            whether the picker takes a time too
	 */
	public DatePickerBehavior(boolean time)
	{
		this.time = time;
	}

	/**
	 * @return whether the picker takes a time too
	 */
	public boolean isTime()
	{
		return time;
	}

	/**
	 * @return the locale the picker writes and reads dates in, {@code null} for the component's
	 */
	public Locale getLocale()
	{
		return locale;
	}

	/**
	 * @param locale
	 *            the locale the picker writes and reads dates in, names the months and days in and
	 *            starts the week by; {@code null} for the locale of the component
	 * @return {@code this}
	 */
	public DatePickerBehavior setLocale(Locale locale)
	{
		this.locale = locale;
		return this;
	}

	/**
	 * @return the first date or date and time that can be chosen, as ISO text
	 */
	public String getMinimum()
	{
		return minimum;
	}

	/**
	 * @param minimum
	 *            the first date or date and time that can be chosen, as ISO text, {@code null} for
	 *            none
	 * @return {@code this}
	 */
	public DatePickerBehavior setMinimum(String minimum)
	{
		this.minimum = minimum;
		return this;
	}

	/**
	 * @return the last date or date and time that can be chosen, as ISO text
	 */
	public String getMaximum()
	{
		return maximum;
	}

	/**
	 * @param maximum
	 *            the last date or date and time that can be chosen, as ISO text, {@code null} for
	 *            none
	 * @return {@code this}
	 */
	public DatePickerBehavior setMaximum(String maximum)
	{
		this.maximum = maximum;
		return this;
	}

	/**
	 * @return the minutes the minute field steps by
	 */
	public int getMinuteStep()
	{
		return minuteStep;
	}

	/**
	 * @param minuteStep
	 *            the minutes the minute field steps by, and the time chosen with "Now" is rounded
	 *            down to
	 * @return {@code this}
	 */
	public DatePickerBehavior setMinuteStep(int minuteStep)
	{
		this.minuteStep = Math.max(1, Math.min(59, minuteStep));
		return this;
	}

	/**
	 * @return the text of the empty field, {@code null} for the format of the locale
	 */
	public IModel<String> getPlaceholder()
	{
		return placeholder;
	}

	/**
	 * @param placeholder
	 *            the text of the empty field, {@code null} for the format of the locale, written
	 *            with symbols such as dd.mm.yyyy
	 * @return {@code this}
	 */
	public DatePickerBehavior setPlaceholder(IModel<String> placeholder)
	{
		this.placeholder = placeholder;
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
		if (!"input".equalsIgnoreCase(tag.getName()))
		{
			throw new WicketRuntimeException(
				"A DatePickerBehavior can only be attached to an <input>, not to <" +
					tag.getName() + "> of " + component);
		}
		tag.put("type", time ? "datetime-local" : "date");
		if (minimum != null)
		{
			tag.put("min", minimum);
		}
		if (maximum != null)
		{
			tag.put("max", maximum);
		}
		CharSequence classes = tag.getAttribute("class");
		if (classes == null || !List.of(classes.toString().trim().split("\\s+")).contains(NATIVE))
		{
			tag.append("class", NATIVE, " ");
		}
		if (component instanceof FormComponent<?> field && !field.isValid())
		{
			tag.put("aria-invalid", "true");
		}
	}

	/**
	 * @return the id of the wrapper, which an Ajax update of the component replaces
	 */
	@Override
	public String getAjaxRegionMarkupId(Component component)
	{
		return component.getMarkupId() + "-datepicker";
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
	 * @return the locale the picker follows: its own, else the component's
	 */
	protected Locale resolveLocale(Component component)
	{
		return locale != null ? locale : component.getLocale();
	}

	/**
	 * Writes the input in the contract's wrapper, with the field, the calendar and the template.
	 */
	@Override
	public CharSequence transform(Component component, CharSequence output) throws Exception
	{
		Map<String, String> input = inputOf(output);
		ILook look = Looks.of(component);
		CalendarLocale calendar = new CalendarLocale(resolveLocale(component), time);
		JSONObject texts = texts(component, time);
		String id = component.getMarkupId();
		boolean disabled = input.containsKey("disabled");
		StringBuilder markup = new StringBuilder(output.length() + 4096);
		markup.append("<div class=\"").append(classes(look, LookPart.DATEPICKER));
		if (time)
		{
			markup.append(" antilia-datepicker-time");
		}
		if (disabled)
		{
			markup.append(" antilia-datepicker-disabled");
		}
		if ("true".equals(input.get("aria-invalid")))
		{
			markup.append(" antilia-datepicker-invalid");
		}
		markup.append('"');
		attribute(markup, "id", getAjaxRegionMarkupId(component));
		attribute(markup, "data-antilia-datepicker", "");
		attribute(markup, "data-outside-class", look.getPartClasses(LookPart.DATEPICKER_DAY_OUTSIDE));
		attribute(markup, "data-pattern", calendar.pattern);
		if (time)
		{
			attribute(markup, "data-am", calendar.am);
			attribute(markup, "data-pm", calendar.pm);
			attribute(markup, "data-step", String.valueOf(minuteStep));
		}
		attribute(markup, "data-first-day", String.valueOf(calendar.firstDay));
		if (minimum != null)
		{
			attribute(markup, "data-min", minimum);
		}
		if (maximum != null)
		{
			attribute(markup, "data-max", maximum);
		}
		attribute(markup, "data-day-label", calendar.dayLabel);
		attribute(markup, "data-month-title", calendar.monthTitle);
		attribute(markup, "data-years-title", YEARS_TITLE);
		for (String name : List.of("previousMonth", "nextMonth", "previousYear", "nextYear",
			"previousYears", "nextYears", "chooseMonth", "chooseYear"))
		{
			attribute(markup, "data-" + name.replaceAll("([A-Z])", "-$1").toLowerCase(Locale.ROOT),
				texts.getString(name));
		}
		markup.append('>').append(output);
		writeField(markup, look, id, input, calendar, texts, placeholderText(component));
		writePopup(markup, look, id, calendar, texts);
		writeTemplate(markup, look, calendar);
		return markup.append("</div>");
	}

	/** Writes the field: the box showing the date as the locale writes it, and the button. */
	private void writeField(StringBuilder markup, ILook look, String id, Map<String, String> input,
		CalendarLocale calendar, JSONObject texts, String placeholder)
	{
		markup.append("<div class=\"").append(classes(look, LookPart.DATEPICKER_FIELD))
			.append("\"><input class=\"").append(classes(look, LookPart.DATEPICKER_TEXT))
			.append('"');
		attribute(markup, "id", id + "-text");
		markup.append(" type=\"text\" autocomplete=\"off\" spellcheck=\"false\" maxlength=\"64\"");
		attribute(markup, "placeholder",
			placeholder != null ? placeholder : calendar.placeholder(texts.getString("symbols")));
		attribute(markup, "lang", calendar.lang);
		attribute(markup, "value", shown(input.getOrDefault("value", ""), calendar));
		// the input is out of the assistive technologies' way: the box tells for it
		for (String name : List.of("aria-required", "aria-invalid", "aria-describedby", "disabled",
			"readonly"))
		{
			if (input.containsKey(name))
			{
				attribute(markup, name, input.get(name));
			}
			else if (name.equals("aria-required") && input.containsKey("required"))
			{
				attribute(markup, name, "true");
			}
		}
		markup.append("><button class=\"").append(classes(look, LookPart.DATEPICKER_TOGGLE))
			.append("\" type=\"button\" aria-haspopup=\"dialog\" aria-expanded=\"false\"");
		attribute(markup, "aria-controls", id + "-calendar");
		attribute(markup, "aria-label", texts.getString("open"));
		attribute(markup, "title", texts.getString("open"));
		if (input.containsKey("disabled") || input.containsKey("readonly"))
		{
			markup.append(" disabled=\"\"");
		}
		markup.append("><span class=\"").append(classes(look, LookPart.DATEPICKER_ICON))
			.append("\"></span></button></div>");
	}

	/** Writes the calendar, hidden: its header, its empty body, the clock of a time, its buttons. */
	private void writePopup(StringBuilder markup, ILook look, String id, CalendarLocale calendar,
		JSONObject texts)
	{
		markup.append("<div class=\"").append(classes(look, LookPart.DATEPICKER_POPUP)).append('"');
		attribute(markup, "id", id + "-calendar");
		markup.append(" role=\"dialog\" aria-modal=\"true\" hidden=\"\" popover=\"manual\"><div class=\"")
			.append(classes(look, LookPart.DATEPICKER_HEADER)).append("\"><button class=\"")
			.append(classes(look, LookPart.DATEPICKER_PREVIOUS)).append("\" type=\"button\"");
		labelled(markup, texts.getString("previousMonth"));
		markup.append("></button><button class=\"").append(classes(look, LookPart.DATEPICKER_TITLE))
			.append("\" type=\"button\"");
		attribute(markup, "id", id + "-title");
		markup.append(" aria-live=\"polite\"");
		attribute(markup, "title", texts.getString("chooseMonth"));
		markup.append("></button><button class=\"").append(classes(look, LookPart.DATEPICKER_NEXT))
			.append("\" type=\"button\"");
		labelled(markup, texts.getString("nextMonth"));
		markup.append("></button></div><div class=\"").append(classes(look, LookPart.DATEPICKER_BODY))
			.append("\" data-view=\"days\"></div>");
		if (time)
		{
			markup.append("<div class=\"").append(classes(look, LookPart.DATEPICKER_CLOCK))
				.append("\"><input class=\"").append(classes(look, LookPart.DATEPICKER_HOUR))
				.append("\" type=\"number\" inputmode=\"numeric\" min=\"")
				.append(calendar.hour12 ? 1 : 0).append("\" max=\"").append(calendar.hour12 ? 12 : 23)
				.append("\" step=\"1\"");
			labelled(markup, texts.getString("hour"));
			markup.append("><span class=\"").append(classes(look, LookPart.DATEPICKER_COLON))
				.append("\">:</span><input class=\"").append(classes(look, LookPart.DATEPICKER_MINUTE))
				.append("\" type=\"number\" inputmode=\"numeric\" min=\"0\" max=\"59\" step=\"")
				.append(minuteStep).append('"');
			labelled(markup, texts.getString("minute"));
			markup.append('>');
			if (calendar.hour12)
			{
				markup.append("<button class=\"").append(classes(look, LookPart.DATEPICKER_PERIOD))
					.append("\" type=\"button\"></button>");
			}
			markup.append("</div>");
		}
		markup.append("<div class=\"").append(classes(look, LookPart.DATEPICKER_FOOTER))
			.append("\"><button class=\"").append(classes(look, LookPart.DATEPICKER_TODAY))
			.append("\" type=\"button\">").append(escape(texts.getString(time ? "now" : "today")))
			.append("</button><button class=\"").append(classes(look, LookPart.DATEPICKER_CLEAR))
			.append("\" type=\"button\">").append(escape(texts.getString("clear")))
			.append("</button>");
		if (time)
		{
			markup.append("<button class=\"").append(classes(look, LookPart.DATEPICKER_CLOSE))
				.append("\" type=\"button\">").append(escape(texts.getString("close")))
				.append("</button>");
		}
		markup.append("</div></div>");
	}

	/** Writes the template: the parts the script copies, and the names of the months and days. */
	private static void writeTemplate(StringBuilder markup, ILook look, CalendarLocale calendar)
	{
		markup.append("<template><table class=\"").append(classes(look, LookPart.DATEPICKER_DAYS))
			.append("\" role=\"grid\"><thead><tr><th scope=\"col\"></th></tr></thead><tbody><tr>")
			.append("<td role=\"gridcell\"><button class=\"")
			.append(classes(look, LookPart.DATEPICKER_DAY))
			.append("\" type=\"button\"></button></td></tr></tbody></table><div class=\"")
			.append(classes(look, LookPart.DATEPICKER_MONTHS)).append("\"></div><button class=\"")
			.append(classes(look, LookPart.DATEPICKER_MONTH))
			.append("\" type=\"button\"></button><div class=\"")
			.append(classes(look, LookPart.DATEPICKER_YEARS)).append("\"></div><button class=\"")
			.append(classes(look, LookPart.DATEPICKER_YEAR)).append("\" type=\"button\"></button>");
		names(markup, "data-months", calendar.months);
		names(markup, "data-months-short", calendar.monthsShort);
		names(markup, "data-weekdays", calendar.weekdays);
		names(markup, "data-weekdays-short", calendar.weekdaysShort);
		markup.append("</template>");
	}

	private static void names(StringBuilder markup, String list, List<String> names)
	{
		markup.append("<ol ").append(list).append("=\"\">");
		for (String name : names)
		{
			markup.append("<li>").append(escape(name)).append("</li>");
		}
		markup.append("</ol>");
	}

	/** The value of the input as the box shows it: its date as the locale writes it, else as is. */
	private String shown(String value, CalendarLocale calendar)
	{
		if (value.isBlank())
		{
			return "";
		}
		try
		{
			return calendar.format(time ? LocalDateTime.parse(value.trim())
				: LocalDate.parse(value.trim()).atStartOfDay());
		}
		catch (DateTimeParseException e)
		{
			return value;
		}
	}

	/** @return the placeholder of the box set, {@code null} for the pattern's */
	private String placeholderText(Component component)
	{
		if (placeholder == null)
		{
			return null;
		}
		IModel<String> text = placeholder instanceof IComponentAssignedModel<String> assigned
			? assigned.wrapOnAssignment(component) : placeholder;
		String value = text.getObject();
		text.detach();
		return value;
	}

	/** @return the attributes of the input in {@code output}, unescaped, by their names */
	private static Map<String, String> inputOf(CharSequence output) throws Exception
	{
		XmlPullParser parser = new XmlPullParser();
		parser.parse(output);
		for (XmlTag tag = parser.nextTag(); tag != null; tag = parser.nextTag())
		{
			if (tag.getNamespace() == null && "input".equalsIgnoreCase(tag.getName()) &&
				!tag.isClose())
			{
				Map<String, String> attributes = new LinkedHashMap<>();
				for (String name : tag.getAttributes().keySet())
				{
					CharSequence value = tag.getAttribute(name);
					attributes.put(name.toLowerCase(Locale.ROOT),
						value == null ? "" : Strings.unescapeMarkup(value.toString()).toString());
				}
				return attributes;
			}
		}
		throw new WicketRuntimeException("No <input> in " + output);
	}

	private static void labelled(StringBuilder markup, String label)
	{
		attribute(markup, "aria-label", label);
		attribute(markup, "title", label);
	}

	private static void attribute(StringBuilder markup, String name, String value)
	{
		markup.append(' ').append(name).append("=\"").append(escape(value)).append('"');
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
	 * @param component
	 *            the input
	 * @return the options of the script that drew the date picker in the browser before
	 * @deprecated the date picker is written on the server, and nothing reads these options
	 */
	@Deprecated(since = "11.0.0")
	protected JSONObject newOptions(Component component)
	{
		Locale chosen = resolveLocale(component);
		JSONObject options = new JSONObject();
		options.put("locale", chosen.toLanguageTag());
		if (!chosen.getCountry().isEmpty())
		{
			options.put("firstDayOfWeek",
				WeekFields.of(chosen).getFirstDayOfWeek().getValue() % 7);
		}
		options.put("time", time);
		if (minimum != null)
		{
			options.put("min", minimum);
		}
		if (maximum != null)
		{
			options.put("max", maximum);
		}
		if (time)
		{
			options.put("minuteStep", minuteStep);
		}
		String text = placeholderText(component);
		if (text != null)
		{
			options.put("placeholder", text);
		}
		JSONObject texts = texts(component, time);
		for (String name : JSONObject.getNames(texts))
		{
			options.put(name, texts.get(name));
		}
		return options;
	}

	/**
	 * The texts of a date picker in the language of the session, as the options of the script and
	 * of the React and Svelte pickers name them: the symbols of the format, the labels of the
	 * buttons and of the time fields.
	 *
	 * @param component
	 *            the component whose bundles have the texts
	 * @param time
	 *            whether the picker takes a time too
	 * @return the texts, by their names
	 */
	public static JSONObject texts(Component component, boolean time)
	{
		JSONObject texts = new JSONObject();
		texts.put("open", time
			? component.getString("DateTimePicker.open", null, "Choose date and time")
			: component.getString("DatePicker.open", null, "Choose date"));
		text(component, texts, "symbols", "dd mm yyyy hh mm");
		text(component, texts, "previousMonth", "Previous month");
		text(component, texts, "nextMonth", "Next month");
		text(component, texts, "previousYear", "Previous year");
		text(component, texts, "nextYear", "Next year");
		text(component, texts, "previousYears", "Previous years");
		text(component, texts, "nextYears", "Next years");
		text(component, texts, "chooseMonth", "Choose month");
		text(component, texts, "chooseYear", "Choose year");
		text(component, texts, "today", "Today");
		text(component, texts, "now", "Now");
		text(component, texts, "clear", "Clear");
		text(component, texts, "close", "Close");
		text(component, texts, "hour", "Hour");
		text(component, texts, "minute", "Minute");
		return texts;
	}

	private static void text(Component component, JSONObject texts, String name, String fallback)
	{
		texts.put(name, component.getString("DatePicker." + name, null, fallback));
	}

	/**
	 * Renders what the date picker needs in the browser: {@link #JS}, {@link #CSS} and
	 * {@link #SERVER_CSS}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
		response.render(CssHeaderItem.forReference(SERVER_CSS));
	}
}
