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

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The fields of a user a browser sends to create or change one, every one required, checked the
 * same whichever way they come: to the {@link UsersRowsResource}, or by the call of an island. The
 * blanks around them are dropped, and the country is written in capitals.
 *
 * @param firstName
 *            the first name
 * @param lastName
 *            the last name
 * @param country
 *            the ISO 3166 code of the country
 * @param city
 *            the city
 * @param address
 *            the address
 */
public record UserFields(String firstName, String lastName, String country, String city,
	String address)
{
	/** The longest value of a field. */
	public static final int MAX_LENGTH = 100;

	private static final Set<String> COUNTRIES = Set.of(Locale.getISOCountries());

	/** What is wrong with a field. */
	public enum Problem
	{
		/** It is missing or blank. */
		REQUIRED,
		/** It is longer than {@value UserFields#MAX_LENGTH}. */
		TOO_LONG,
		/** It is the code of no country. */
		UNKNOWN_COUNTRY
	}

	/**
	 * A field that is wrong.
	 *
	 * @param field
	 *            the name of the field
	 * @param problem
	 *            what is wrong with it
	 * @param value
	 *            its value
	 */
	public record Wrong(String field, Problem problem, String value)
	{
		/**
		 * @return what is wrong, in English, for developers
		 */
		String message()
		{
			return switch (problem)
			{
				case REQUIRED -> field + " is required";
				case TOO_LONG -> field + " is longer than " + MAX_LENGTH;
				case UNKNOWN_COUNTRY -> "Unknown country: " + value;
			};
		}
	}

	/**
	 * Drops the blanks around the fields.
	 */
	public UserFields
	{
		firstName = strip(firstName);
		lastName = strip(lastName);
		country = strip(country).toUpperCase(Locale.ROOT);
		city = strip(city);
		address = strip(address);
	}

	private static String strip(String value)
	{
		return value != null ? value.strip() : "";
	}

	/**
	 * @return the fields that are wrong, in the order of the form; none if the user can be saved
	 */
	public List<Wrong> wrong()
	{
		Map<String, String> fields = new LinkedHashMap<>();
		fields.put("firstName", firstName);
		fields.put("lastName", lastName);
		fields.put("country", country);
		fields.put("city", city);
		fields.put("address", address);
		List<Wrong> wrong = new ArrayList<>();
		fields.forEach((field, value) -> {
			if (value.isEmpty())
			{
				wrong.add(new Wrong(field, Problem.REQUIRED, value));
			}
			else if (value.length() > MAX_LENGTH)
			{
				wrong.add(new Wrong(field, Problem.TOO_LONG, value));
			}
			else if ("country".equals(field) && COUNTRIES.contains(value) == false)
			{
				wrong.add(new Wrong(field, Problem.UNKNOWN_COUNTRY, value));
			}
		});
		return wrong;
	}

	/**
	 * @throws IllegalArgumentException
	 *             if a field is wrong, telling the first one that is
	 */
	public void check()
	{
		List<Wrong> wrong = wrong();
		if (wrong.isEmpty() == false)
		{
			throw new IllegalArgumentException(wrong.get(0).message());
		}
	}

	/**
	 * Saves a new user with the fields, among the users every visitor shares.
	 *
	 * @return the user
	 * @throws IllegalStateException
	 *             if there are as many users as the demo keeps
	 */
	public User create()
	{
		User user = new User();
		fill(user);
		DatabaseLocator.getLargeDatabase().save(user);
		return user;
	}

	/**
	 * Changes a user, which every visitor shares.
	 *
	 * @param id
	 *            the id of the user
	 * @return the user
	 * @throws IllegalArgumentException
	 *             if there is no such user
	 */
	public User change(long id)
	{
		UsersDatabase database = DatabaseLocator.getLargeDatabase();
		User user = database.get(id);
		fill(user);
		database.update(user);
		return user;
	}

	private void fill(User user)
	{
		user.setFirstName(firstName);
		user.setLastName(lastName);
		user.setCountry(country);
		user.setCity(city);
		user.setAddress(address);
	}
}
