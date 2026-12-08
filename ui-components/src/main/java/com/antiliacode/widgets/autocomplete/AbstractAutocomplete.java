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
package com.antiliacode.widgets.autocomplete;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.WicketRuntimeException;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.IAjaxRegionMarkupIdProvider;
import org.apache.wicket.ajax.attributes.AjaxRequestAttributes;
import org.apache.wicket.behavior.AbstractAjaxBehavior;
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
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.handler.TextRequestHandler;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.chips.Chips;
import com.antiliacode.widgets.dynamicdatatable.BuiltInTemplateEngine;
import com.antiliacode.widgets.dynamicdatatable.IJsonSerializer;
import com.antiliacode.widgets.dynamicdatatable.ITemplateEngine;
import com.antiliacode.widgets.dynamicdatatable.JsonSerializers;
import com.antiliacode.widgets.scrollbar.ScrollbarBehavior;
import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONException;
import com.github.openjson.JSONObject;
import com.github.openjson.JSONTokener;

/**
 * What {@link Autocomplete}, {@link MultiAutocomplete}, {@link FindAutocomplete} and
 * {@link SearchAutocomplete} share: a text field suggesting values as the user types, whose
 * chosen values are shown as {@link Chips chips} with an x removing them.
 * <p>
 * Attach it to an {@code <input>}: it writes the autocomplete contract's markup around it.
 * <p>
 * {@link #addAction(AutocompleteAction) Actions} are buttons at the end of every row, such as an
 * (i) whose tooltip, a template too, tells more about the value; F1 toggles the tooltip of the
 * active row. Up and Down move from row to row, Enter chooses the active one.
 * <p>
 * A choice fires {@link #CHOOSE_EVENT} on the input, after {@code change}: what follows it is
 * plugged in by behaviors, {@link SubmitOnChooseBehavior} sending the form and
 * {@link AjaxChooseBehavior} telling the server the value chosen.
 *
 * @param <T>
 *            the type of the values
 * @param <M>
 *            the type of the model: a value, or a collection of them
 * @since 11.0.0
 */
public abstract class AbstractAutocomplete<T, M> extends FormComponent<M>
{
	private static final long serialVersionUID = 1L;

	/** The script of the autocompletes, after Wicket's Ajax. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		AbstractAutocomplete.class, "antilia-autocomplete.js")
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

	/** The style sheet of the autocomplete. */
	public static final ResourceReference CSS = new CssResourceReference(
		AbstractAutocomplete.class, "antilia-autocomplete.css");

	/** The style sheet showing the input of an autocomplete where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(
		AbstractAutocomplete.class, "antilia-autocomplete-server.css");

	/** The template of a row unless set otherwise: the label of the value. */
	public static final String DEFAULT_TEMPLATE = "{{@label}}";

	/**
	 * The template of a row unless set otherwise, once the {@link #setHighlightMatch(boolean)
	 * match is highlighted}: the label with the parts matching the words typed marked.
	 */
	public static final String MATCH_TEMPLATE = "{{@labelMatch}}";

	/**
	 * The event the input fires when the user chose a suggestion, after {@code change}:
	 * {@link SubmitOnChooseBehavior} and {@link AjaxChooseBehavior} hear it, and so does an
	 * {@link org.apache.wicket.ajax.AjaxEventBehavior} of it. The detail of the event is
	 * {@code {id, label}}.
	 */
	public static final String CHOOSE_EVENT = "antilia-autocomplete-choose";

	private static final String TERM_PARAMETER = "term";

	private static final String NATIVE = "antilia-autocomplete-native";

	private static final int MAX_TERM = 200;

	static final int MAX_IDS = 1000;

	private static final List<String> TEXT_ATTRIBUTES = List.of("autocapitalize", "autocorrect",
		"inputmode", "enterkeyhint", "title", "aria-describedby", "aria-errormessage",
		"aria-invalid", "aria-required");

	private final IAutocompleteProvider<T> provider;

	private final SuggestBehavior suggestBehavior;

	private final ActionBehavior actionBehavior;

	private final List<AutocompleteAction> actions = new ArrayList<>();

	/** The template set, {@code null} for the default one. */
	private String template;

	private boolean highlightMatch;

	private ITemplateEngine templateEngine = BuiltInTemplateEngine.INSTANCE;

	private IJsonSerializer jsonSerializer;

	private int minLength = 1;

	/** The most characters of the text field, 0 for no limit. */
	private int maxLength;

	private int maxSuggestions = 10;

	private int maxValues;

	private IModel<String> placeholder;

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the chosen value or values
	 * @param provider
	 *            supplies the suggestions
	 */
	protected AbstractAutocomplete(String id, IModel<M> model, IAutocompleteProvider<T> provider)
	{
		super(id, model);
		this.provider = Args.notNull(provider, "provider");
		setOutputMarkupId(true);
		add(suggestBehavior = new SuggestBehavior());
		add(actionBehavior = new ActionBehavior());
		add(new Markup());
	}

	/**
	 * @return whether many values can be chosen
	 */
	protected abstract boolean isMultiple();

	/**
	 * @return whether a choice is only reported, not kept as a chip, as in a find bar
	 */
	protected boolean isPick()
	{
		return false;
	}

	/**
	 * @return whether the value is the text typed, which the suggestions only complete, as in a
	 *         search box
	 * @see SearchAutocomplete
	 */
	protected boolean isFreeText()
	{
		return false;
	}

	/**
	 * @return the chosen values of the model, none if it is empty
	 */
	protected abstract List<T> getChosen();

	/**
	 * @return the model object holding the values the user chose
	 */
	protected abstract M toModelObject(List<T> values);

	/**
	 * @return the provider of the suggestions
	 */
	public IAutocompleteProvider<T> getProvider()
	{
		return provider;
	}

	/**
	 * @return the template of a row of the suggestions: the one set, or else
	 *         {@link #DEFAULT_TEMPLATE}, {@link #MATCH_TEMPLATE} once the match is
	 *         {@link #setHighlightMatch(boolean) highlighted}
	 */
	public String getTemplate()
	{
		if (template != null)
		{
			return template;
		}
		return highlightMatch ? MATCH_TEMPLATE : DEFAULT_TEMPLATE;
	}

	/** Sets the row's markup, whose {@code {{path}}} go only in an element's text. */
	public AbstractAutocomplete<T, M> setTemplate(String template)
	{
		FieldTemplate.of(Args.notEmpty(template, "template"));
		this.template = template;
		return this;
	}

	/** @deprecated not used: the browser fills the template. */
	@Deprecated(since = "11.0.0")
	public AbstractAutocomplete<T, M> setTemplateEngine(ITemplateEngine templateEngine)
	{
		this.templateEngine = Args.notNull(templateEngine, "templateEngine");
		return this;
	}

	/**
	 * @return whether {@code {{@labelMatch}}} marks the parts of a label matching the words typed,
	 *         {@code false} by default
	 */
	public boolean isHighlightMatch()
	{
		return highlightMatch;
	}

	/** Marks the parts of {@code {{@labelMatch}}} matching the words typed. */
	public AbstractAutocomplete<T, M> setHighlightMatch(boolean highlightMatch)
	{
		this.highlightMatch = highlightMatch;
		return this;
	}

	/**
	 * @param jsonSerializer
	 *            the serializer turning the values into the JSON the template reads, instead of
	 *            the application's default, {@link JsonSerializers#getDefault()}
	 * @return {@code this}
	 */
	public AbstractAutocomplete<T, M> setJsonSerializer(IJsonSerializer jsonSerializer)
	{
		this.jsonSerializer = Args.notNull(jsonSerializer, "jsonSerializer");
		return this;
	}

	/**
	 * @return the serializer turning the values into JSON: the one
	 *         {@link #setJsonSerializer(IJsonSerializer) set}, or else the application's default,
	 *         {@link JsonSerializers#getDefault()}
	 */
	public IJsonSerializer getJsonSerializer()
	{
		return jsonSerializer != null ? jsonSerializer : JsonSerializers.getDefault();
	}

	/**
	 * @return how many characters the user types before the suggestions are asked for
	 */
	public int getMinLength()
	{
		return minLength;
	}

	/** Sets the characters typed before suggestions are asked for; 0 shows them on Down. */
	public AbstractAutocomplete<T, M> setMinLength(int minLength)
	{
		this.minLength = Math.max(0, minLength);
		return this;
	}

	/**
	 * @return the most characters the user may type, 0 for no limit, the default
	 */
	public int getMaxLength()
	{
		return maxLength;
	}

	/** Limits the text typed, as {@code maxlength}; 0 for no limit. */
	public AbstractAutocomplete<T, M> setMaxLength(int maxLength)
	{
		this.maxLength = Args.withinRange(0, Integer.MAX_VALUE, maxLength, "maxLength");
		return this;
	}

	/**
	 * @param text
	 *            a text
	 * @return whether the text is longer than the {@link #setMaxLength(int) most characters}
	 */
	protected final boolean isTooLong(String text)
	{
		return maxLength > 0 && text != null && text.length() > maxLength;
	}

	/**
	 * @return the most suggestions shown
	 */
	public int getMaxSuggestions()
	{
		return maxSuggestions;
	}

	/**
	 * @param maxSuggestions
	 *            the most suggestions shown
	 * @return {@code this}
	 */
	public AbstractAutocomplete<T, M> setMaxSuggestions(int maxSuggestions)
	{
		this.maxSuggestions = Args.withinRange(1, 1000, maxSuggestions, "maxSuggestions");
		return this;
	}

	/** The most values the user may choose, 0 for no limit. */
	protected int getMaxValues()
	{
		return maxValues;
	}

	/** Sets the most values the user may choose, 0 for no limit. */
	protected AbstractAutocomplete<T, M> setMaxValues(int maxValues)
	{
		this.maxValues = Args.withinRange(0, Integer.MAX_VALUE, maxValues, "maxValues");
		return this;
	}

	/**
	 * @param placeholder
	 *            the text of the empty text field, {@code null} for the default
	 * @return {@code this}
	 */
	public AbstractAutocomplete<T, M> setPlaceholder(IModel<String> placeholder)
	{
		// a ResourceModel looks its text up in the bundles of this component and its page
		this.placeholder = placeholder instanceof IComponentAssignedModel<String> assigned
			? assigned.wrapOnAssignment(this) : placeholder;
		return this;
	}

	/** Adds a button at the end of every row of the suggestions. */
	public AbstractAutocomplete<T, M> addAction(AutocompleteAction action)
	{
		Args.notNull(action, "action");
		FieldTemplate.of(action.getTemplate());
		if (!action.isReported())
		{
			FieldTemplate.of(action.getTooltip());
		}
		// a ResourceModel looks its text up in the bundles of this component and its page
		if (action.getLabel() instanceof IComponentAssignedModel<String> assigned)
		{
			action.setLabel(assigned.wrapOnAssignment(this));
		}
		actions.add(action);
		return this;
	}

	/**
	 * @return the buttons at the end of every row of the suggestions
	 */
	public List<AutocompleteAction> getActions()
	{
		return actions;
	}

	/**
	 * Called when the user clicked an action without a tooltip on the row of a value.
	 *
	 * @param target
	 *            the Ajax request target
	 * @param action
	 *            the name of the action
	 * @param value
	 *            the value of the row
	 */
	protected void onAction(AjaxRequestTarget target, String action, T value)
	{
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		if (!"input".equalsIgnoreCase(tag.getName()))
		{
			throw new WicketRuntimeException(
				"An autocomplete must be attached to an <input>, not to <" + tag.getName() +
					"> of " + this);
		}
		super.onComponentTag(tag);
		tag.put("type", "text");
		tag.put("value", getValue());
		tag.remove("required");
		if (isRequired())
		{
			tag.put("aria-required", "true");
		}
		if (!isValid())
		{
			tag.put("aria-invalid", "true");
		}
		CharSequence classes = tag.getAttribute("class");
		if (classes == null || !List.of(classes.toString().trim().split("\\s+")).contains(NATIVE))
		{
			tag.append("class", NATIVE, " ");
		}
	}

	@Override
	protected String getModelValue()
	{
		List<T> chosen = getChosen();
		if (chosen.isEmpty())
		{
			return "";
		}
		JSONArray ids = new JSONArray();
		chosen.forEach(value -> ids.put(provider.getId(value)));
		return ids.toString();
	}

	@Override
	public void convertInput()
	{
		List<T> values = valuesOf(getInput());
		setConvertedInput(values.isEmpty() && !isMultiple() ? null : toModelObject(values));
	}

	private List<T> valuesOf(String input)
	{
		int most = !isMultiple() ? 1 : maxValues > 0 ? maxValues : Integer.MAX_VALUE;
		List<T> values = new ArrayList<>();
		for (String id : parseIds(input))
		{
			T value = provider.fromId(id);
			if (value != null && !values.contains(value))
			{
				values.add(value);
				if (values.size() == most)
				{
					break;
				}
			}
		}
		return values;
	}

	/** At most {@link #MAX_IDS} distinct ids: of a JSON array, else of text split by commas. */
	static List<String> parseIds(String input)
	{
		Set<String> ids = new LinkedHashSet<>();
		if (input == null || input.isBlank())
		{
			return new ArrayList<>(ids);
		}
		String text = input.strip();
		if (text.startsWith("["))
		{
			try
			{
				JSONTokener tokener = new JSONTokener(text);
				tokener.nextClean();
				if (tokener.nextClean() != ']')
				{
					tokener.back();
					char next;
					do
					{
						add(ids, idOf(tokener.nextValue()));
						next = tokener.nextClean();
					}
					while (next == ',' && ids.size() < MAX_IDS);
					if (next != ',' && next != ']')
					{
						throw tokener.syntaxError("Unterminated array");
					}
				}
				return new ArrayList<>(ids);
			}
			catch (JSONException e)
			{
				ids.clear();
			}
		}
		for (int from = 0; from <= text.length() && ids.size() < MAX_IDS;)
		{
			int comma = text.indexOf(',', from);
			int to = comma < 0 ? text.length() : comma;
			add(ids, text.substring(from, to).strip());
			from = to + 1;
		}
		return new ArrayList<>(ids);
	}

	private static void add(Set<String> ids, String id)
	{
		if (id != null && !id.isEmpty())
		{
			ids.add(id);
		}
	}

	private static String idOf(Object choice)
	{
		Object id = choice;
		if (choice instanceof JSONObject object)
		{
			id = object.opt("id");
		}
		else if (choice instanceof JSONArray pair)
		{
			id = pair.opt(0);
		}
		return id instanceof String || id instanceof Number ? String.valueOf(id) : null;
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		renderHeadItems(response);
	}

	/** Renders the scripts and style sheets of the autocompletes. */
	public static void renderHeadItems(IHeaderResponse response)
	{
		response.render(CssHeaderItem.forReference(Chips.CSS));
		ScrollbarBehavior.renderHeadItems(response);
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
		response.render(CssHeaderItem.forReference(SERVER_CSS));
	}

	/** @deprecated not read: the autocomplete is written on the server. */
	@Deprecated(since = "11.0.0")
	protected JSONObject newOptions()
	{
		JSONObject options = new JSONObject();
		options.put("url", suggestBehavior.getCallbackUrl().toString());
		options.put("multiple", isMultiple());
		options.put("pick", isPick());
		options.put("freeText", isFreeText());
		options.put("template", getTemplate());
		options.put("highlightMatch", highlightMatch);
		options.put("engine", templateEngine.getName());
		options.put("minLength", minLength);
		if (maxLength > 0)
		{
			options.put("maxLength", maxLength);
		}
		options.put("disabled", !isEnabledInHierarchy());
		options.put("placeholder", placeholderText());
		options.put("noMatch", getString("Autocomplete.noMatch", null, "No matches"));
		options.put("searching", getString("Autocomplete.searching", null, "Searching…"));
		options.put("remove", getString("Dropdown.remove", null, "Remove {0}"));
		JSONArray chosen = new JSONArray();
		for (T value : getChosen())
		{
			chosen.put(new JSONObject().put("id", provider.getId(value))
				.put("label", provider.getLabel(value)));
		}
		options.put("chosen", chosen);
		JSONArray actionsJson = new JSONArray();
		actions.forEach(action -> actionsJson.put(action.toJson()));
		options.put("actions", actionsJson);
		return options;
	}

	private String placeholderText()
	{
		String text = placeholder != null ? placeholder.getObject() : null;
		return text != null ? text
			: getString("Autocomplete.placeholder", null, "Type to search…");
	}

	@Override
	protected void onDetach()
	{
		provider.detach();
		actions.forEach(AutocompleteAction::detach);
		if (placeholder != null)
		{
			placeholder.detach();
		}
		super.onDetach();
	}

	private List<FieldTemplate> templates()
	{
		List<FieldTemplate> templates = new ArrayList<>();
		templates.add(FieldTemplate.of(getTemplate()));
		for (AutocompleteAction action : actions)
		{
			templates.add(FieldTemplate.of(action.getTemplate()));
			if (!action.isReported())
			{
				templates.add(FieldTemplate.of(action.getTooltip()));
			}
		}
		return templates;
	}

	/** The suggestions as {@code [{id, label, fields}]}. */
	String suggestionsJson(String term)
	{
		JSONArray suggestions = new JSONArray();
		String trimmed = term == null ? "" : term.strip();
		if (trimmed.length() >= minLength && !isTooLong(trimmed))
		{
			List<String> fields = FieldTemplate.sent(templates());
			int index = 0;
			for (T value : provider.search(trimmed, maxSuggestions))
			{
				String id = provider.getId(value);
				JSONObject suggestion = new JSONObject().put("id", id)
					.put("label", provider.getLabel(value));
				if (!fields.isEmpty())
				{
					Map<String, String> texts = FieldTemplate.texts(fields,
						getJsonSerializer().toJson(value), id, index);
					suggestion.put("fields", new JSONObject(texts));
				}
				suggestions.put(suggestion);
				index++;
			}
		}
		return suggestions.toString();
	}

	/**
	 * @return the values, or none for {@code null}
	 */
	static <T> List<T> listOf(Collection<T> values)
	{
		return values != null ? new ArrayList<>(values) : new ArrayList<>();
	}

	private List<T> shown()
	{
		if (isPick() || isFreeText())
		{
			return new ArrayList<>();
		}
		return hasRawInput() ? valuesOf(getRawInput()) : getChosen();
	}

	private class ActionBehavior extends AbstractDefaultAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		private static final String ACTION_PARAMETER = "action";

		private static final String ID_PARAMETER = "id";

		@Override
		public boolean isEnabled(Component component)
		{
			return super.isEnabled(component) &&
				actions.stream().anyMatch(AutocompleteAction::isReported);
		}

		@Override
		protected void updateAjaxAttributes(AjaxRequestAttributes attributes)
		{
			super.updateAjaxAttributes(attributes);
			attributes.setMethod(AjaxRequestAttributes.Method.POST);
		}

		@Override
		protected void respond(AjaxRequestTarget target)
		{
			IRequestParameters parameters = getComponent().getRequest().getRequestParameters();
			String name = parameters.getParameterValue(ACTION_PARAMETER).toOptionalString();
			String id = parameters.getParameterValue(ID_PARAMETER).toOptionalString();
			boolean known = actions.stream().anyMatch(action -> action.isReported() &&
				action.getName().equals(name));
			T value = known && id != null ? provider.fromId(id) : null;
			if (value != null)
			{
				onAction(target, name, value);
			}
		}
	}

	/**
	 * Answers the browser's requests for suggestions with JSON.
	 */
	private class SuggestBehavior extends AbstractAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		@Override
		public void onRequest()
		{
			String term = getComponent().getRequest().getRequestParameters()
				.getParameterValue(TERM_PARAMETER).toOptionalString();
			getComponent().getRequestCycle().scheduleRequestHandlerAfterCurrent(
				new TextRequestHandler("application/json", "UTF-8", suggestionsJson(term)));
		}
	}

	private class Markup extends AbstractTransformerBehavior implements IAjaxRegionMarkupIdProvider
	{
		private static final long serialVersionUID = 1L;

		@Override
		public String getAjaxRegionMarkupId(Component component)
		{
			return component.getMarkupId() + "-autocomplete";
		}

		@Override
		public CharSequence transform(Component component, CharSequence output) throws Exception
		{
			Map<String, String> input = inputOf(output);
			ILook look = Looks.of(component);
			String id = component.getMarkupId();
			boolean disabled = input.containsKey("disabled");
			List<T> shown = shown();
			StringBuilder markup = new StringBuilder(output.length() + 4096);
			writeRoot(markup, look, input, disabled);
			markup.append(output);
			markup.append("<div class=\"").append(classes(look, LookPart.AUTOCOMPLETE_FIELD))
				.append("\"><span class=\"").append(classes(look, LookPart.AUTOCOMPLETE_CHIPS))
				.append("\">");
			String remove = disabled ? null : removeText();
			for (T value : shown)
			{
				writeChip(markup, look, provider.getId(value), provider.getLabel(value), remove);
			}
			markup.append("</span>");
			writeText(markup, look, id, input, shown, disabled);
			markup.append("</div>");
			writeMenu(markup, look, id);
			writeTemplate(markup, look, disabled);
			return markup.append("</div>");
		}

		private void writeRoot(StringBuilder markup, ILook look, Map<String, String> input,
			boolean disabled)
		{
			markup.append("<div class=\"").append(classes(look, LookPart.AUTOCOMPLETE));
			if (isMultiple())
			{
				markup.append(" antilia-autocomplete-multiple");
			}
			if (isPick())
			{
				markup.append(" antilia-autocomplete-pick");
			}
			if (isFreeText())
			{
				markup.append(" antilia-autocomplete-free-text");
			}
			if (disabled)
			{
				markup.append(" antilia-autocomplete-disabled");
			}
			markup.append('"');
			attribute(markup, "id", getAjaxRegionMarkupId(AbstractAutocomplete.this));
			attribute(markup, "data-antilia-autocomplete", "");
			attribute(markup, "data-active-class",
				look.getPartClasses(LookPart.AUTOCOMPLETE_OPTION_ACTIVE));
			attribute(markup, "data-url", suggestBehavior.getCallbackUrl().toString());
			attribute(markup, "data-min-length", String.valueOf(minLength));
			attribute(markup, "data-max", String.valueOf(maxSuggestions));
			if (isMultiple() && maxValues > 0)
			{
				attribute(markup, "data-max-values", String.valueOf(maxValues));
			}
			attribute(markup, "data-placeholder", placeholderText());
			attribute(markup, "data-searching",
				getString("Autocomplete.searching", null, "Searching…"));
			attribute(markup, "data-no-match", getString("Autocomplete.noMatch", null,
				"No matches"));
			attribute(markup, "data-remove", removeText());
			if (isMultiple())
			{
				attribute(markup, "data-multiple", "");
			}
			if (highlightMatch)
			{
				attribute(markup, "data-highlight", "");
			}
			if (isPick())
			{
				attribute(markup, "data-pick", "");
			}
			if (isFreeText())
			{
				attribute(markup, "data-text", "");
			}
			if (!getBehaviors(SubmitOnChooseBehavior.class).isEmpty())
			{
				attribute(markup, "data-submit", "");
			}
			if (actionBehavior.isEnabled(AbstractAutocomplete.this) && !disabled)
			{
				attribute(markup, "data-antilia-on-action",
					actionBehavior.getCallbackUrl().toString());
			}
			markup.append('>');
		}

		private void writeText(StringBuilder markup, ILook look, String id,
			Map<String, String> input, List<T> shown, boolean disabled)
		{
			markup.append("<input class=\"").append(classes(look, LookPart.AUTOCOMPLETE_TEXT))
				.append('"');
			attribute(markup, "id", id + "-text");
			attribute(markup, "type", "text");
			attribute(markup, "autocomplete", "off");
			attribute(markup, "spellcheck", input.getOrDefault("spellcheck", "false"));
			attribute(markup, "role", "combobox");
			attribute(markup, "aria-autocomplete", "list");
			attribute(markup, "aria-expanded", "false");
			attribute(markup, "aria-controls", id + "-list");
			attribute(markup, "maxlength", String.valueOf(maxLength > 0 ? maxLength : MAX_TERM));
			for (String name : TEXT_ATTRIBUTES)
			{
				String value = input.get(name);
				if (value != null)
				{
					attribute(markup, name, value);
				}
			}
			attribute(markup, "placeholder", shown.isEmpty() ? placeholderText() : "");
			if (isFreeText())
			{
				attribute(markup, "value", input.getOrDefault("value", ""));
			}
			if (!isMultiple() && !shown.isEmpty())
			{
				attribute(markup, "hidden", "");
			}
			if (disabled)
			{
				attribute(markup, "disabled", "");
			}
			markup.append('>');
		}

		private void writeMenu(StringBuilder markup, ILook look, String id)
		{
			markup.append("<div class=\"").append(classes(look, LookPart.AUTOCOMPLETE_MENU))
				.append("\" hidden=\"\" popover=\"manual\"><div class=\"")
				.append(classes(look, LookPart.SCROLLBAR)).append("\"><ul class=\"")
				.append(classes(look, LookPart.AUTOCOMPLETE_LIST)).append('"');
			attribute(markup, "id", id + "-list");
			markup.append(" role=\"listbox\"></ul></div><div class=\"")
				.append(classes(look, LookPart.AUTOCOMPLETE_STATUS))
				.append("\" role=\"status\" hidden=\"\"></div>");
			if (actions.stream().anyMatch(action -> !action.isReported()))
			{
				markup.append("<div class=\"").append(classes(look, LookPart.AUTOCOMPLETE_TOOLTIP))
					.append('"');
				attribute(markup, "id", id + "-tooltip");
				markup.append(" role=\"tooltip\" hidden=\"\"></div>");
			}
			markup.append("</div>");
		}

		private void writeTemplate(StringBuilder markup, ILook look, boolean disabled)
		{
			markup.append("<template><li class=\"").append(classes(look,
				LookPart.AUTOCOMPLETE_OPTION));
			if (!actions.isEmpty())
			{
				markup.append(" antilia-autocomplete-has-actions");
			}
			markup.append("\" role=\"option\">");
			String row = getTemplate();
			if (!actions.isEmpty())
			{
				markup.append("<span class=\"").append(classes(look,
					LookPart.AUTOCOMPLETE_CONTENT)).append("\">")
					.append(FieldTemplate.of(row).markup()).append("</span><span class=\"")
					.append(classes(look, LookPart.AUTOCOMPLETE_ACTIONS)).append("\">");
				for (AutocompleteAction action : actions)
				{
					writeAction(markup, look, action);
				}
				markup.append("</span>");
			}
			else if (!DEFAULT_TEMPLATE.equals(row) && !MATCH_TEMPLATE.equals(row))
			{
				markup.append(FieldTemplate.of(row).markup());
			}
			markup.append("</li><mark class=\"antilia-autocomplete-match\"></mark><span class=\"")
				.append(classes(look, LookPart.CHIP)).append("\" data-id=\"\"><span class=\"")
				.append(classes(look, LookPart.CHIP_TEXT)).append("\"></span>");
			if (!disabled)
			{
				markup.append("<span class=\"").append(classes(look, LookPart.CHIP_REMOVE))
					.append("\" role=\"button\" tabindex=\"").append(isMultiple() ? "-1" : "0")
					.append("\"></span>");
			}
			markup.append("</span>");
			for (AutocompleteAction action : actions)
			{
				if (!action.isReported())
				{
					markup.append("<div class=\"").append(classes(look,
						LookPart.AUTOCOMPLETE_TOOLTIP)).append('"');
					attribute(markup, "data-action", action.getName());
					markup.append('>').append(FieldTemplate.of(action.getTooltip()).markup())
						.append("</div>");
				}
			}
			markup.append("</template>");
		}

		private void writeAction(StringBuilder markup, ILook look, AutocompleteAction action)
		{
			markup.append("<button class=\"").append(classes(look, LookPart.AUTOCOMPLETE_ACTION));
			if (!action.isReported())
			{
				markup.append(" antilia-autocomplete-info");
			}
			markup.append("\" type=\"button\" tabindex=\"-1\"");
			attribute(markup, "data-action", action.getName());
			String label = action.getLabel() != null ? action.getLabel().getObject() : null;
			if (label != null)
			{
				attribute(markup, "data-label", label);
			}
			markup.append('>').append(FieldTemplate.of(action.getTemplate()).markup())
				.append("</button>");
		}

		private void writeChip(StringBuilder markup, ILook look, String id, String label,
			String remove)
		{
			markup.append("<span class=\"").append(classes(look, LookPart.CHIP)).append('"');
			attribute(markup, "data-id", id);
			markup.append("><span class=\"").append(classes(look, LookPart.CHIP_TEXT))
				.append("\">").append(escape(label)).append("</span>");
			if (remove != null)
			{
				String text = remove.replace("{0}", label);
				markup.append("<span class=\"").append(classes(look, LookPart.CHIP_REMOVE))
					.append("\" role=\"button\" tabindex=\"").append(isMultiple() ? "-1" : "0")
					.append('"');
				attribute(markup, "aria-label", text);
				attribute(markup, "title", text);
				markup.append("></span>");
			}
			markup.append("</span>");
		}

		private String removeText()
		{
			return getString("Dropdown.remove", null, "Remove {0}");
		}
	}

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
}
