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
package com.antiliacode.widgets.demo.islands;

import java.util.List;
import java.util.Map;

import com.antiliacode.widgets.demo.datatable.JsonTableApps;
import com.antiliacode.widgets.demo.datatable.UserFields;

/**
 * The props of a table island, what the browser gets of the page: Wicket Islands writes them as JSON
 * into the markup of the island, where {@code TableProps} of
 * {@code frontend/demo/src/islands/table.ts} reads them. The rows are not among them: the island
 * asks for those it shows.
 *
 * @param texts
 *            the texts, in the language of the page
 * @param columns
 *            the columns, with the templates of their cells
 * @param choicesUrl
 *            where the countries of the form of a user come from
 * @param rowsPerPage
 *            the rows a page shows at first
 * @param pageSizes
 *            the numbers of rows per page the user chooses from
 * @param bodyHeight
 *            the height of the rows
 */
public record TableProps(Map<String, Object> texts, List<JsonTableApps.Column> columns,
	String choicesUrl, int rowsPerPage, List<Integer> pageSizes, BodyHeight bodyHeight)
{
	/**
	 * The height of the rows, which scroll in it.
	 */
	public record BodyHeight(int value, String unit)
	{
	}

	/**
	 * What an island sends to tell which users are selected in it, untrusted as anything a browser
	 * sends.
	 *
	 * @param keys
	 *            the keys of the users, in the order they were selected
	 */
	public record Select(List<String> keys)
	{
	}

	/**
	 * What an island sends to act on a user.
	 *
	 * @param key
	 *            the key of the user
	 */
	public record Act(String key)
	{
	}

	/**
	 * What an island sends to save a user.
	 *
	 * @param key
	 *            the key of the user, {@code null} for a new one
	 * @param user
	 *            its fields
	 */
	public record Save(String key, UserFields user)
	{
	}

	/**
	 * What the promise of an action on a user resolves to.
	 *
	 * @param key
	 *            the key of the user
	 * @param firstName
	 *            its first name
	 * @param lastName
	 *            its last name
	 */
	public record Done(String key, String firstName, String lastName)
	{
	}
}
