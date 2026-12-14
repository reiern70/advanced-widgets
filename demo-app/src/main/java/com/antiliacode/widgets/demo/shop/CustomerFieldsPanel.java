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

import org.apache.wicket.markup.html.form.EmailTextField;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.StringValidator;

/**
 * The fields of a user: name and e-mail address.
 */
public class CustomerFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/**
	 * @param id
	 *            the id
	 * @param customer
	 *            the user the form edits
	 */
	public CustomerFieldsPanel(String id, IModel<Customer> customer)
	{
		super(id, customer);
		add(text("name", 80));
		add(text(new EmailTextField("email", new PropertyModel<>(getDefaultModel(), "email")),
			120));
	}

	private TextField<String> text(String property, int maximumLength)
	{
		return text(new TextField<>(property, new PropertyModel<>(getDefaultModel(), property)),
			maximumLength);
	}

	private static TextField<String> text(TextField<String> field, int maximumLength)
	{
		String property = field.getId();
		field.setRequired(true);
		field.setLabel(new ResourceModel("field." + property));
		field.add(StringValidator.maximumLength(maximumLength));
		return field;
	}
}
