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

import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.util.io.IClusterable;

/**
 * A color theme: a CSS class setting the custom properties {@code --antilia-theme-*} that the style
 * sheets of the components read, listed in {@link Theme#CSS}. {@link Theme} has the themes of the
 * components; an application has one of its own by implementing this interface, an enum of its
 * themes for one, and putting it on a component with a {@link ThemeBehavior} as it does a
 * {@link Theme}, with a look or without. {@link ThemeChoice} lists it among the others.
 * <p>
 * The style sheet defining the class is the application's, rendered by
 * {@link #renderHead(IHeaderResponse)}: it comes after {@link Theme#CSS}, so it may also change
 * what a theme of the components sets. The theme editor ({@link ThemeEditorPanel}) writes such a
 * class.
 *
 * <pre>
 * public enum MyTheme implements ITheme
 * {
 * 	OCEAN("my-theme-ocean", false);
 *
 * 	private static final ResourceReference CSS = new CssResourceReference(MyTheme.class,
 * 		"my-theme.css");
 *
 * 	private final String cssClass;
 *
 * 	private final boolean dark;
 *
 * 	MyTheme(String cssClass, boolean dark)
 * 	{
 * 		this.cssClass = cssClass;
 * 		this.dark = dark;
 * 	}
 *
 * 	public String getCssClass()
 * 	{
 * 		return cssClass;
 * 	}
 *
 * 	public boolean isDark()
 * 	{
 * 		return dark;
 * 	}
 *
 * 	public void renderHead(IHeaderResponse response)
 * 	{
 * 		response.render(CssHeaderItem.forReference(CSS));
 * 	}
 * }
 * </pre>
 *
 * @since 10.11.0
 */
public interface ITheme extends IClusterable
{
	/**
	 * @return the CSS class applying the theme, which {@link ThemeBehavior} puts next to
	 *         {@link Theme#MARKER_CSS_CLASS}; it names the theme in a {@link ThemeChoice} too, so
	 *         no two themes have the same
	 */
	String getCssClass();

	/**
	 * @return whether the theme is dark: light text on dark surfaces. A look follows it, such as
	 *         {@link Look#BOOTSTRAP}, which puts Bootstrap's components in its dark mode then.
	 */
	boolean isDark();

	/**
	 * Renders what the theme needs in the page, the style sheet defining its class for one. Called
	 * after {@link Theme#CSS} is rendered.
	 *
	 * @param response
	 *            the header response
	 */
	default void renderHead(IHeaderResponse response)
	{
	}

	/**
	 * Adds what the theme needs to the tag of the element a {@link ThemeBehavior} puts it on,
	 * besides its class.
	 *
	 * @param tag
	 *            the tag of the element in the theme
	 */
	default void onComponentTag(ComponentTag tag)
	{
	}
}
