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
package com.antiliacode.widgets.demo.contacts;

import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

import org.apache.wicket.markup.html.form.ChoiceRenderer;
import org.apache.wicket.markup.html.form.EmailTextField;
import org.apache.wicket.markup.html.form.FormComponent;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.PatternValidator;
import org.apache.wicket.validation.validator.StringValidator;

import com.antiliacode.widgets.datepicker.DatePicker;
import com.antiliacode.widgets.demo.Countries;
import com.antiliacode.widgets.dropdown.Dropdown;

/**
 * The fields of a {@link Contact}, all required, for the dialog of the {@link ContactsPage} that
 * adds or edits one.
 */
public class ContactFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/** Digits, spaces, a leading plus, dashes and brackets, as the table's tel: link takes. */
	static final Pattern PHONE = Pattern.compile("\\+?[0-9][0-9 ()-]{2,24}");

	/** The first day of birth taken. */
	static final LocalDate FIRST_BIRTH_DATE = LocalDate.of(1900, 1, 1);

	/**
	 * @param id
	 *            the id
	 * @param contact
	 *            the contact to edit
	 */
	public ContactFieldsPanel(String id, IModel<Contact> contact)
	{
		super(id, contact);
		add(text("firstName", 60));
		add(text("lastName", 60));
		EmailTextField email = new EmailTextField("email", new PropertyModel<>(contact, "email"));
		email.setRequired(true);
		email.setLabel(new ResourceModel("field.email"));
		email.add(StringValidator.maximumLength(100));
		add(email);
		add(text("phone", 25).add(new PatternValidator(PHONE)));
		add(new Dropdown<>("country", new PropertyModel<>(contact, "country"), Countries.codes(),
			Countries.renderer()).setRequired(true).setLabel(new ResourceModel("field.country")));
		add(text("city", 60));
		add(new DatePicker("birthDate", new PropertyModel<>(contact, "birthDate"))
			.setMinimum(FIRST_BIRTH_DATE)
			.setMaximum(LocalDate.now())
			.setRequired(true)
			.setLabel(new ResourceModel("field.birthDate")));
		add(new Dropdown<>("profession", new PropertyModel<>(contact, "profession"), professions(),
			new ChoiceRenderer<>()
			{
				private static final long serialVersionUID = 1L;

				@Override
				public Object getDisplayValue(Profession profession)
				{
					return profession.getName(getLocale());
				}

				@Override
				public String getIdValue(Profession profession, int index)
				{
					return profession.name();
				}
			}).setRequired(true).setLabel(new ResourceModel("field.profession")));
	}

	private FormComponent<String> text(String property, int maximumLength)
	{
		TextField<String> field = new TextField<>(property,
			new PropertyModel<>(getDefaultModel(), property));
		field.setRequired(true);
		// field.*: the page's resources, the headers of its columns, would win over phone
		field.setLabel(new ResourceModel("field." + property));
		field.add(StringValidator.maximumLength(maximumLength));
		return field;
	}

	private static List<Profession> professions()
	{
		return Arrays.asList(Profession.values());
	}
}
