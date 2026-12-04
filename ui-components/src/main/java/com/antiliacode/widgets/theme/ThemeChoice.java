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
package com.antiliacode.widgets.theme;

import java.util.List;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.form.AjaxFormComponentUpdatingBehavior;
import org.apache.wicket.markup.html.form.DropDownChoice;
import org.apache.wicket.markup.html.form.IChoiceRenderer;
import org.apache.wicket.model.IModel;

/**
 * A drop-down choosing the theme of the components, a {@link Theme} or an application's own
 * {@link ITheme}, applied via Ajax by {@link #onThemeChanged(AjaxRequestTarget)}. The Ajax is
 * stateless: on a stateless page the choice works on the page made anew from its URL.
 * <p>
 * A theme is sent by its CSS class and shows as the string {@code theme.<css class>}, such as
 * {@code theme.antilia-theme-blue}, or as its CSS class if there is none: an application gives its
 * own themes their names in its properties, {@code theme.my-theme-ocean} for one.
 */
public abstract class ThemeChoice extends DropDownChoice<ITheme>
{
	private static final long serialVersionUID = 1L;

	/**
	 * Chooses one of the {@link Theme themes of ui-components}.
	 *
	 * @param id
	 *            component id, attached to a {@code <select>}
	 * @param theme
	 *            the chosen theme
	 */
	public ThemeChoice(String id, IModel<ITheme> theme)
	{
		this(id, theme, List.of(Theme.values()));
	}

	/**
	 * @param id
	 *            component id, attached to a {@code <select>}
	 * @param theme
	 *            the chosen theme
	 * @param themes
	 *            the themes to choose from, such as those of ui-components and the application's
	 */
	public ThemeChoice(String id, IModel<ITheme> theme, List<? extends ITheme> themes)
	{
		super(id, theme, themes);
		setChoiceRenderer(new IChoiceRenderer<>()
		{
			private static final long serialVersionUID = 1L;

			@Override
			public Object getDisplayValue(ITheme object)
			{
				return getString("theme." + object.getCssClass(), null, object.getCssClass());
			}

			@Override
			public String getIdValue(ITheme object, int index)
			{
				return object.getCssClass();
			}
		});
		setRequired(true);
		add(new AjaxFormComponentUpdatingBehavior("change")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onUpdate(AjaxRequestTarget target)
			{
				onThemeChanged(target);
			}

			@Override
			public boolean getStatelessHint(Component component)
			{
				// keeps a stateless page stateless: the choice works on the page made anew
				return true;
			}
		});
	}

	/**
	 * Called after the user chose another theme; re-render the themed components here.
	 *
	 * @param target
	 *            the Ajax request target
	 */
	protected abstract void onThemeChanged(AjaxRequestTarget target);
}
