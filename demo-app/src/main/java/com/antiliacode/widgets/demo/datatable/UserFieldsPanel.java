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
package com.antiliacode.widgets.demo.datatable;

import java.text.Collator;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;

import org.apache.wicket.markup.html.form.ChoiceRenderer;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.StringValidator;

import com.antiliacode.widgets.dropdown.Dropdown;

/**
 * The fields of the name and the address of a user, every one required: the form of a user in
 * the CRUD panel of the grids, and in the dialog of the infinite list example.
 */
public class UserFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/**
	 * @param id
	 *            component id
	 * @param user
	 *            the user the fields write
	 */
	public UserFieldsPanel(String id, IModel<User> user)
	{
		super(id, user);
		add(text("firstName", 60));
		add(text("lastName", 60));
		add(new Dropdown<>("country", new PropertyModel<>(user, "country"), countries(),
			new ChoiceRenderer<>()
			{
				private static final long serialVersionUID = 1L;

				@Override
				public Object getDisplayValue(String code)
				{
					return countryName(code);
				}

				@Override
				public String getIdValue(String code, int index)
				{
					return code;
				}
			}).setRequired(true).setLabel(new ResourceModel("field.country")));
		add(text("city", 60));
		add(text("address", 120));
	}

	private FormComponent<String> text(String property, int maximumLength)
	{
		TextField<String> field = new TextField<>(property,
			new PropertyModel<>(getDefaultModel(), property));
		field.setRequired(true);
		// field.*: the page's resources, the headers of its columns, would win over firstName
		field.setLabel(new ResourceModel("field." + property));
		field.add(StringValidator.maximumLength(maximumLength));
		return field;
	}

	private List<String> countries()
	{
		// by the language's order, not the code points': Åland and Österreich go to the A and O
		Collator collator = Collator.getInstance(getLocale());
		return Arrays.stream(Locale.getISOCountries())
			.sorted(Comparator.comparing(this::countryName, collator))
			.toList();
	}

	private String countryName(String code)
	{
		return Locale.of("", code).getDisplayCountry(getLocale());
	}
}
