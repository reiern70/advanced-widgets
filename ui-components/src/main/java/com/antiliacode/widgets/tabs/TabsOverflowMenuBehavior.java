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

import org.apache.wicket.Component;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;

/**
 * Does nothing: {@link TabbedPanel} writes the menu of all tabs.
 *
 * @since 11.0.0
 * @deprecated {@link TabbedPanel} writes the menu of all tabs.
 */
@Deprecated(since = "11.0.0")
public class TabsOverflowMenuBehavior extends Behavior
{
	private static final long serialVersionUID = 1L;

	/** The script, which does nothing. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		TabsOverflowMenuBehavior.class, "antilia-tabs-overflow-menu.js");

	@Override
	public void bind(Component component)
	{
		if (!(component instanceof TabbedPanel))
		{
			throw new IllegalArgumentException("A TabsOverflowMenuBehavior goes on a TabbedPanel, " +
				"not on " + component.getClass().getName());
		}
	}
}
