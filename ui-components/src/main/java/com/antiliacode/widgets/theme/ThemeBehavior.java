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

import org.apache.wicket.Component;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.lang.Args;

/**
 * Applies a theme, a {@link Theme} or an application's own {@link ITheme}, to a component and
 * everything inside it, by adding {@link Theme#MARKER_CSS_CLASS} and the theme's CSS class to the
 * component's tag, and rendering {@link Theme#CSS} and then what the theme needs; and an
 * {@link ILook}, if given, by adding the class {@code antilia-look-<name>} of each look it is made
 * of and the attribute {@code data-antilia-look}, and rendering what the look needs.
 * <p>
 * Without a theme, the behavior still renders {@link Theme#CSS}, and the look, given the theme
 * {@code null}: the component takes the theme of an element around it, or the classes of one the
 * application puts on it.
 * <p>
 * The theme and the look are read from models each time the component renders, so re-rendering
 * the component, for example via Ajax, switches them.
 *
 * @since 11.0.0
 */
public class ThemeBehavior extends Behavior
{
	private static final long serialVersionUID = 1L;

	/** The attribute naming the look of an element and of everything inside it. */
	public static final String LOOK_ATTRIBUTE = "data-antilia-look";

	/** The start of the class naming a look an element is in: antilia-look-bootstrap, ... */
	public static final String LOOK_CLASS_PREFIX = "antilia-look-";

	private final IModel<? extends ITheme> theme;

	private final IModel<? extends ILook> look;

	/**
	 * @param theme
	 *            the theme
	 */
	public ThemeBehavior(ITheme theme)
	{
		this(Model.of(Args.notNull(theme, "theme")));
	}

	/**
	 * @param theme
	 *            the theme
	 * @param look
	 *            the look
	 */
	public ThemeBehavior(ITheme theme, ILook look)
	{
		this(Model.of(Args.notNull(theme, "theme")), Model.of(Args.notNull(look, "look")));
	}

	/**
	 * @param theme
	 *            the theme, none if the model holds {@code null}
	 */
	public ThemeBehavior(IModel<? extends ITheme> theme)
	{
		this(theme, null);
	}

	/**
	 * @param theme
	 *            the theme, none if the model holds {@code null}
	 * @param look
	 *            the look, none if {@code null} or if the model holds {@code null}: then the
	 *            components inside are in the look of those around
	 */
	public ThemeBehavior(IModel<? extends ITheme> theme, IModel<? extends ILook> look)
	{
		this.theme = Args.notNull(theme, "theme");
		this.look = look;
	}

	/**
	 * @return the theme the behavior puts on the component, {@code null} for none
	 */
	public ITheme getTheme()
	{
		return theme.getObject();
	}

	/**
	 * @return the look the behavior puts on the component, {@code null} for none
	 */
	public ILook getLook()
	{
		return look != null ? look.getObject() : null;
	}

	@Override
	public void onComponentTag(Component component, ComponentTag tag)
	{
		ITheme current = getTheme();
		if (current != null)
		{
			tag.append("class", Theme.MARKER_CSS_CLASS + " " + current.getCssClass(), " ");
			current.onComponentTag(tag);
		}
		ILook currentLook = getLook();
		if (currentLook != null)
		{
			// a class for each look it is made of, so the style sheet of each applies
			for (ILook each : currentLook.getLooks())
			{
				tag.append("class", LOOK_CLASS_PREFIX + each.getName(), " ");
			}
			tag.put(LOOK_ATTRIBUTE, currentLook.getName());
			currentLook.onComponentTag(tag, current);
		}
	}

	@Override
	public void renderHead(Component component, IHeaderResponse response)
	{
		response.render(CssHeaderItem.forReference(Theme.CSS));
		ITheme current = getTheme();
		if (current != null)
		{
			current.renderHead(response);
		}
		ILook currentLook = getLook();
		if (currentLook != null)
		{
			currentLook.renderHead(response);
		}
	}

	@Override
	public void detach(Component component)
	{
		theme.detach();
		if (look != null)
		{
			look.detach();
		}
	}
}
