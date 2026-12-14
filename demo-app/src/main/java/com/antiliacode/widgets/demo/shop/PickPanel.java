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
package com.antiliacode.widgets.demo.shop;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.event.IEvent;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.ResourceModel;
import org.danekja.java.util.function.serializable.SerializableConsumer;

import com.antiliacode.widgets.autocomplete.Autocomplete;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * An auto-complete of the records of a table of the shop, by name or key, and a plus next to it
 * that opens the dialog creating one over the dialog the field is in; once that dialog saved it,
 * the auto-complete chooses it.
 */
public class PickPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The most choices the auto-complete shows. */
	public static final int MAX_CHOICES = 10;

	private final Class<?> type;

	private final Autocomplete<Pick> choice;

	/**
	 * @param <T>
	 *            the type of the records
	 * @param id
	 *            the id
	 * @param model
	 *            the pick of the record the form edits
	 * @param type
	 *            the type of the records
	 * @param records
	 *            the records chosen from
	 * @param name
	 *            the name of the field: its label is the text {@code field.<name>}, its plus's
	 *            {@code new.<name>}
	 * @param create
	 *            opens the dialog that creates a record
	 */
	public <T extends IIdentifiable<Long>> PickPanel(String id, IModel<Pick> model, Class<T> type,
		ShopProvider<T> records, String name, SerializableConsumer<AjaxRequestTarget> create)
	{
		super(id);
		this.type = type;
		choice = new Autocomplete<>("choice", model, new Picks<>(records));
		choice.setLabel(new ResourceModel("field." + name));
		choice.setOutputMarkupId(true);
		add(choice);
		ResourceModel plus = new ResourceModel("new." + name);
		add(new AjaxLink<Void>("new")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				create.accept(target);
			}
		}.add(AttributeModifier.replace("title", plus), AttributeModifier.replace("aria-label", plus)));
	}

	/**
	 * @return the auto-complete
	 */
	public Autocomplete<Pick> getChoice()
	{
		return choice;
	}

	@Override
	public void onEvent(IEvent<?> event)
	{
		if (event.getPayload() instanceof Created created && created.type() == type)
		{
			choice.setModelObject(created.pick());
			created.target().add(choice);
		}
	}
}
