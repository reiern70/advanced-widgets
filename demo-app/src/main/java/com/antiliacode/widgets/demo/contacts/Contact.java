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

import java.io.Serializable;
import java.time.LocalDate;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.Locale;

import org.apache.wicket.Session;

import com.antiliacode.widgets.demo.Countries;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * A person of the address book: name, email, phone, where they live, when they were born and
 * what they do. The table renders its rows from the getters, as JSON; the names of the country
 * and of the profession and the day of birth are in the language of the session.
 */
public class Contact implements IIdentifiable<Long>, Serializable
{
	private static final long serialVersionUID = 1L;

	private Long id;

	private String firstName;

	private String lastName;

	private String email;

	private String phone;

	private String city;

	private String country;

	private LocalDate birthDate;

	private Profession profession;

	/**
	 * A contact not saved yet, without an id.
	 */
	public Contact()
	{
	}

	Contact(Long id, String firstName, String lastName, String email, String phone, String city,
		String country, LocalDate birthDate, Profession profession)
	{
		this.id = id;
		this.firstName = firstName;
		this.lastName = lastName;
		this.email = email;
		this.phone = phone;
		this.city = city;
		this.country = country;
		this.birthDate = birthDate;
		this.profession = profession;
	}

	/**
	 * @param original
	 *            the contact to copy, with its id
	 */
	public Contact(Contact original)
	{
		this(original.id, original.firstName, original.lastName, original.email, original.phone,
			original.city, original.country, original.birthDate, original.profession);
	}

	@Override
	public Long getId()
	{
		return id;
	}

	void setId(Long id)
	{
		this.id = id;
	}

	public String getFirstName()
	{
		return firstName;
	}

	public void setFirstName(String firstName)
	{
		this.firstName = firstName;
	}

	public String getLastName()
	{
		return lastName;
	}

	public void setLastName(String lastName)
	{
		this.lastName = lastName;
	}

	public String getName()
	{
		return firstName + " " + lastName;
	}

	public String getInitials()
	{
		return initial(firstName) + initial(lastName);
	}

	private static String initial(String name)
	{
		return name == null || name.isEmpty() ? "" : name.substring(0, name.offsetByCodePoints(0, 1));
	}

	public String getEmail()
	{
		return email;
	}

	public void setEmail(String email)
	{
		this.email = email;
	}

	public String getPhone()
	{
		return phone;
	}

	public void setPhone(String phone)
	{
		this.phone = phone;
	}

	public String getCity()
	{
		return city;
	}

	public void setCity(String city)
	{
		this.city = city;
	}

	public String getCountry()
	{
		return country;
	}

	public void setCountry(String country)
	{
		this.country = country;
	}

	public String getCountryName()
	{
		return Countries.name(country, locale());
	}

	public LocalDate getBirthDate()
	{
		return birthDate;
	}

	public void setBirthDate(LocalDate birthDate)
	{
		this.birthDate = birthDate;
	}

	public int getBirthYear()
	{
		return birthDate.getYear();
	}

	public String getBorn()
	{
		return birthDate.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
			.withLocale(locale()));
	}

	public int getAge()
	{
		return Period.between(birthDate, LocalDate.now()).getYears();
	}

	public Profession getProfession()
	{
		return profession;
	}

	public void setProfession(Profession profession)
	{
		this.profession = profession;
	}

	public String getProfessionName()
	{
		return profession.getName(locale());
	}

	private static Locale locale()
	{
		return Session.exists() ? Session.get().getLocale() : Locale.ENGLISH;
	}
}
