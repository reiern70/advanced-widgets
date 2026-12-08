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

import org.apache.wicket.IRequestListener;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.MarkupStream;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.util.string.Strings;

/** A link of a table rendered on the server, sending its {@code data-dt-action}. */
class ActionLink extends WebMarkupContainer implements IRequestListener
{
	private static final long serialVersionUID = 1L;

	private final BaseDynamicDataTable<?, ?, ?> table;

	private final IModel<String> action;

	private final boolean addressed;

	private IModel<String> body;

	ActionLink(String id, BaseDynamicDataTable<?, ?, ?> table, IModel<String> action,
		boolean addressed)
	{
		super(id);
		this.table = table;
		this.action = action;
		this.addressed = addressed;
	}

	ActionLink setBody(IModel<String> body)
	{
		this.body = body;
		return this;
	}

	@Override
	public void onComponentTagBody(MarkupStream markupStream, ComponentTag openTag)
	{
		if (body == null)
		{
			super.onComponentTagBody(markupStream, openTag);
			return;
		}
		replaceComponentTagBody(markupStream, openTag, Strings.escapeMarkup(body.getObject()));
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		super.onComponentTag(tag);
		String name = getAction();
		tag.remove("href");
		tag.put("data-dt-action", name);
		if (isEnabledInHierarchy() == false)
		{
			tag.put("aria-disabled", "true");
		}
		else if (addressed)
		{
			tag.put("href", urlForListener(new PageParameters()));
		}
	}

	@Override
	public void onRequest()
	{
		if (addressed)
		{
			table.act(getAction());
		}
	}

	protected String getAction()
	{
		return action.getObject();
	}

	@Override
	protected void onDetach()
	{
		if (action != null)
		{
			action.detach();
		}
		if (body != null)
		{
			body.detach();
		}
		super.onDetach();
	}
}
