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

import java.util.List;

import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.StringValidator;

import com.antiliacode.widgets.dropdown.Dropdown;

/**
 * The fields of a warehouse: name and city, one of {@link #CITIES}.
 */
public class WarehouseFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The cities a warehouse can be in. */
	public static final List<String> CITIES = List.of("Boquete", "Chitré", "Colón", "David",
		"Panamá", "Santiago");

	/**
	 * @param id
	 *            the id
	 * @param warehouse
	 *            the warehouse the form edits
	 */
	public WarehouseFieldsPanel(String id, IModel<Warehouse> warehouse)
	{
		super(id, warehouse);
		add(text("name"));
		add(new Dropdown<>("city", new PropertyModel<>(warehouse, "city"), CITIES)
			.setRequired(true).setLabel(new ResourceModel("field.city")));
	}

	private TextField<String> text(String property)
	{
		TextField<String> field = new TextField<>(property,
			new PropertyModel<>(getDefaultModel(), property));
		field.setRequired(true);
		field.setLabel(new ResourceModel("field." + property));
		field.add(StringValidator.maximumLength(80));
		return field;
	}
}
