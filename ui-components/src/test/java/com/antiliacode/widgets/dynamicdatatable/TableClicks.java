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
package com.antiliacode.widgets.dynamicdatatable;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.util.tester.BaseWicketTester;

/** Clicks the links of the tables as the browser does. */
final class TableClicks
{
	private TableClicks()
	{
	}

	static void click(BaseWicketTester tester, String path)
	{
		click(tester, tester.getComponentFromLastRenderedPage(path));
	}

	static void click(BaseWicketTester tester, Component link)
	{
		if (link instanceof ActionLink action)
		{
			send(tester, action.findParent(BaseDynamicDataTable.class), action.getAction(), null,
				null);
		}
		else
		{
			tester.clickLink(link.getPageRelativePath());
		}
	}

	/** Sends an action to the table, as its module does. */
	static void send(BaseWicketTester tester, BaseDynamicDataTable<?, ?, ?> table, String action,
		String key, String value)
	{
		tester.getRequest().getPostParameters().setParameterValue("action", action);
		tester.getRequest().getPostParameters().setParameterValue("key", key);
		tester.getRequest().getPostParameters().setParameterValue("value", value);
		tester.executeBehavior(table.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
	}
}
