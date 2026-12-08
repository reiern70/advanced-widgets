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

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.danekja.java.util.function.serializable.SerializableConsumer;

/** A toolbar button of a table rendered on the server. */
final class ToolbarLink extends ActionLink implements TableAction
{
	private static final long serialVersionUID = 1L;

	private final SerializableConsumer<AjaxRequestTarget> onAction;

	private ToolbarLink(String id, BaseDynamicDataTable<?, ?, ?> table,
		SerializableConsumer<AjaxRequestTarget> onAction)
	{
		super(id, table, null, false);
		this.onAction = onAction;
		setOutputMarkupId(true);
	}

	/** @return a toolbar link on the server, else an Ajax link */
	static WebMarkupContainer of(String id, BaseDynamicDataTable<?, ?, ?> table,
		SerializableConsumer<AjaxRequestTarget> onAction)
	{
		if (table.isRenderedOnServer())
		{
			return new ToolbarLink(id, table, onAction);
		}
		return new AjaxLink<Void>(id)
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				onAction.accept(target);
			}
		};
	}

	@Override
	public void onAction(AjaxRequestTarget target)
	{
		onAction.accept(target);
	}

	@Override
	protected String getAction()
	{
		return BaseDynamicDataTable.TOOLBAR_ACTION + ":" + getMarkupId();
	}
}
