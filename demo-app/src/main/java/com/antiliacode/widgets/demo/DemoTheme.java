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
package com.antiliacode.widgets.demo;

import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.ResourceReference;

import com.antiliacode.widgets.theme.ITheme;
import com.antiliacode.widgets.theme.Theme;
import com.antiliacode.widgets.theme.ThemeChoice;

/**
 * The demo's own themes, next to the {@link Theme themes of the components}: an application's
 * {@link ITheme}, a CSS class of its own style sheet, which {@link ThemeChoice} lists among the
 * others and every component takes as it does a theme of theirs. The names are the page's,
 * {@code theme.demo-theme-teal}.
 */
public enum DemoTheme implements ITheme
{
	/** Teal headers on white and light teal rows. */
	TEAL("demo-theme-teal");

	/** The style sheet defining the themes. */
	public static final ResourceReference CSS = new CssResourceReference(DemoTheme.class,
		"DemoTheme.css");

	private final String cssClass;

	DemoTheme(String cssClass)
	{
		this.cssClass = cssClass;
	}

	@Override
	public String getCssClass()
	{
		return cssClass;
	}

	@Override
	public boolean isDark()
	{
		return false;
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		response.render(CssHeaderItem.forReference(CSS));
	}
}
