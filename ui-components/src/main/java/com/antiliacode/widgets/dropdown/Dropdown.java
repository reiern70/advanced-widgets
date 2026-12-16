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

import java.util.List;
import java.util.Objects;

import org.apache.wicket.markup.html.form.DropDownChoice;
import org.apache.wicket.markup.html.form.IChoiceRenderer;
import org.apache.wicket.model.IComponentAssignedModel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.util.string.AppendingStringBuffer;
import org.apache.wicket.util.string.Strings;
import org.danekja.java.util.function.serializable.SerializableFunction;

/**
 * A {@link DropDownChoice} shown as a {@link DropdownBehavior drop-down} that is opened, filtered
 * and chosen from in the browser. Attach it to a {@code <select>}.
 * <p>
 * Its choices may be put in {@link #setGroup(SerializableFunction) groups}, such as the few common
 * ones first and the rest of a long catalog under them: each group is an {@code <optgroup>}, drawn
 * with its label in the open list.
 * <p>
 * One of its choices may {@link #setCreateChoice(Object) create} a new one, from the text typed in
 * the list's filter: it offers «Create "…"» for that text, unless a choice is called so, and the
 * text chosen with it is read with {@link #getCreatedText()} in the request it is posted in.
 *
 * @param <T>
 *            the type of the choices
 * @since 11.0.0
 */
public class Dropdown<T> extends DropDownChoice<T>
{
	private static final long serialVersionUID = 1L;

	private final DropdownBehavior dropdown = new DropdownBehavior();

	private SerializableFunction<? super T, String> group;

	/** What separates the create choice's value from the text typed, in the value posted. */
	private static final char CREATE_SEPARATOR = '\u001f';

	private T createChoice;

	private IModel<String> createText;

	/** The text posted with the create choice, while the request that posted it lasts. */
	private transient String created;

	/**
	 * A drop-down whose model is inherited, for example from a {@code CompoundPropertyModel}.
	 *
	 * @param id
	 *            component id
	 * @param choices
	 *            the choices
	 * @param renderer
	 *            renders the choices
	 */
	public Dropdown(String id, List<? extends T> choices, IChoiceRenderer<? super T> renderer)
	{
		super(id, choices, renderer);
		add(dropdown);
	}

	/**
	 * A drop-down whose model is inherited, for example from a {@code CompoundPropertyModel}.
	 *
	 * @param id
	 *            component id
	 * @param choices
	 *            the choices
	 * @param renderer
	 *            renders the choices
	 */
	public Dropdown(String id, IModel<? extends List<? extends T>> choices,
		IChoiceRenderer<? super T> renderer)
	{
		super(id, choices, renderer);
		add(dropdown);
	}

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the chosen value
	 * @param choices
	 *            the choices
	 */
	public Dropdown(String id, IModel<T> model, IModel<? extends List<? extends T>> choices)
	{
		super(id, model, choices);
		add(dropdown);
	}

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the chosen value
	 * @param choices
	 *            the choices
	 */
	public Dropdown(String id, IModel<T> model, List<? extends T> choices)
	{
		super(id, model, choices);
		add(dropdown);
	}

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the chosen value
	 * @param choices
	 *            the choices
	 * @param renderer
	 *            renders the choices
	 */
	public Dropdown(String id, IModel<T> model, List<? extends T> choices,
		IChoiceRenderer<? super T> renderer)
	{
		super(id, model, choices, renderer);
		add(dropdown);
	}

	/**
	 * @param id
	 *            component id
	 * @param model
	 *            the chosen value
	 * @param choices
	 *            the choices
	 * @param renderer
	 *            renders the choices
	 */
	public Dropdown(String id, IModel<T> model, IModel<? extends List<? extends T>> choices,
		IChoiceRenderer<? super T> renderer)
	{
		super(id, model, choices, renderer);
		add(dropdown);
	}

	/**
	 * @return the behavior drawing the drop-down, to set its placeholder and filter
	 */
	public DropdownBehavior getDropdownBehavior()
	{
		return dropdown;
	}

	/**
	 * Puts the choices in groups: the choices next to each other with the same group are drawn in
	 * one {@code <optgroup>} labelled with it, so the choices of a group have to come together, in
	 * the order of the groups. A choice whose group is {@code null} is out of any.
	 *
	 * @param group
	 *            the label of the group of a choice, written escaped, or {@code null}; {@code null}
	 *            for no groups
	 * @return {@code this}
	 * @since 11.0.0
	 */
	public Dropdown<T> setGroup(SerializableFunction<? super T, String> group)
	{
		this.group = group;
		return this;
	}

	/**
	 * Makes a choice the one that creates a new choice from the text typed in the filter of the
	 * list, which the drop-down then always has: with nothing typed it is shown as any other
	 * choice, as the last one of a list usually is; with a text typed, it is shown instead as
	 * {@link #setCreateText(IModel) its text} with the text typed, unless a choice's text is that
	 * text. The model takes the create choice as any other, and {@link #getCreatedText()} gives the
	 * text it was chosen with, for example in the {@code onUpdate} of an Ajax behavior on the
	 * drop-down, which opens a dialog for the new choice. Only for a single choice.
	 *
	 * @param choice
	 *            the choice, one of the choices; {@code null} for none
	 * @return {@code this}
	 * @since 11.0.0
	 */
	public Dropdown<T> setCreateChoice(T choice)
	{
		createChoice = choice;
		return this;
	}

	/**
	 * @return the choice that creates a new one, {@code null} if none does
	 */
	public T getCreateChoice()
	{
		return createChoice;
	}

	/**
	 * @param text
	 *            the text of the create choice while a text is typed, {@code {0}} standing for it,
	 *            such as {@code Create "{0}"}; {@code null} for {@code Dropdown.create} of the
	 *            bundles
	 * @return {@code this}
	 * @since 11.0.0
	 */
	public Dropdown<T> setCreateText(IModel<String> text)
	{
		createText = text;
		return this;
	}

	/**
	 * @return the text typed in the filter when the {@link #setCreateChoice(Object) create choice}
	 *         was chosen, without the spaces around it, while the request that posted it lasts;
	 *         {@code null} when another choice was posted, or the create choice without a text
	 */
	public String getCreatedText()
	{
		return created;
	}

	/**
	 * Reads the create choice's value without the text typed with it, which it keeps for
	 * {@link #getCreatedText()}.
	 */
	@Override
	public String[] getInputAsArray()
	{
		String[] values = super.getInputAsArray();
		created = null;
		String createId = createChoiceId();
		if (values == null || createId == null)
		{
			return values;
		}
		String prefix = createId + CREATE_SEPARATOR;
		for (int i = 0; i < values.length; i++)
		{
			if (values[i] != null && values[i].startsWith(prefix))
			{
				String text = values[i].substring(prefix.length()).strip();
				created = text.isEmpty() ? null : text;
				values[i] = createId;
			}
		}
		return values;
	}

	/**
	 * @return the value of the create choice, {@code null} when there is none among the choices
	 */
	private String createChoiceId()
	{
		if (createChoice == null)
		{
			return null;
		}
		int index = getChoices().indexOf(createChoice);
		return index < 0 ? null : getChoiceRenderer().getIdValue(createChoice, index);
	}

	@Override
	protected void setOptionAttributes(AppendingStringBuffer buffer, T choice, int index,
		String selected)
	{
		super.setOptionAttributes(buffer, choice, index, selected);
		if (createChoice != null && createChoice.equals(choice))
		{
			String text = null;
			if (createText != null)
			{
				// a ResourceModel reads the bundles of the drop-down and the components it is in
				IModel<String> model = createText instanceof IComponentAssignedModel<String> assigned
					? assigned.wrapOnAssignment(this) : createText;
				text = model.getObject();
				model.detach();
			}
			if (text == null)
			{
				text = getString("Dropdown.create", null, "Create \"{0}\"");
			}
			buffer.append(" data-create=\"").append(Strings.escapeMarkup(text)).append('"');
		}
	}

	@Override
	protected void onDetach()
	{
		created = null;
		if (createText != null)
		{
			createText.detach();
		}
		super.onDetach();
	}

	/**
	 * @param choice
	 *            a choice
	 * @return the label of the group of the choice, {@code null} when it is in none
	 */
	protected String getGroup(T choice)
	{
		return group == null ? null : group.apply(choice);
	}

	@Override
	protected void appendOptionHtml(AppendingStringBuffer buffer, T choice, int index,
		String selected)
	{
		List<? extends T> choices = getChoices();
		String current = getGroup(choice);
		String previous = index > 0 ? getGroup(choices.get(index - 1)) : null;
		boolean same = index > 0 && Objects.equals(previous, current);
		if (previous != null && !same)
		{
			buffer.append("\n</optgroup>");
		}
		if (current != null && !same)
		{
			buffer.append("\n<optgroup label=\"").append(Strings.escapeMarkup(current)).append("\">");
		}
		super.appendOptionHtml(buffer, choice, index, selected);
		if (current != null && index == choices.size() - 1)
		{
			buffer.append("\n</optgroup>");
		}
	}
}
