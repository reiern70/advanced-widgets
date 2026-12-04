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

import java.util.List;

import org.apache.wicket.Session;
import org.apache.wicket.request.http.flow.AbortWithHttpErrorCodeException;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.request.resource.IResource;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.string.StringValue;

import com.antiliacode.widgets.demo.DemoSession;
import com.antiliacode.widgets.demo.account.DemosAuthorization;
import com.antiliacode.widgets.dynamicdatatable.IDynamicDataProvider;
import com.antiliacode.widgets.dynamicdatatable.JsonRowsResource;
import com.github.openjson.JSONException;
import com.github.openjson.JSONObject;

import jakarta.servlet.http.HttpServletResponse;

/**
 * Serves the users of the JSON grid demo from a mounted resource, {@value #PATH}, filtered by the
 * parameter {@value #FILTER} as the grid's filter does. It creates, changes and deletes users
 * too, as the React and Svelte grids do: a user sent is {@code {firstName, lastName, country,
 * city, address}}, every field required, the country an ISO 3166 code, the same fields the edit
 * form of the Wicket grid has. The users are shared by every visitor, at most
 * {@value UsersDatabase#MAX_USERS}: a user more is refused with 400, as is a sort by another
 * property than the first name, the last name or the date of birth. Like the demos, the users are
 * for visitors who signed in, unless the demos are open: the others are answered 403, here as
 * by {@link DemosAuthorization}.
 */
public class UsersRowsResource extends JsonRowsResource<User, Long>
{
	private static final long serialVersionUID = 1L;

	/** Where the resource is mounted. */
	public static final String PATH = "api/users";

	/** The parameter holding the filter by first or last name. */
	public static final String FILTER = "filter";

	/** What the users are sorted by. */
	private static final List<String> SORTS = List.of("firstName", "lastName", "bornDate");

	/** The reference the application mounts and the table fetches from. */
	public static final ResourceReference REFERENCE = new ResourceReference(
		UsersRowsResource.class, "users")
	{
		private static final long serialVersionUID = 1L;

		@Override
		public IResource getResource()
		{
			return new UsersRowsResource();
		}
	};

	@Override
	protected boolean isAllowed(Attributes attributes, String method)
	{
		return DemoSession.get().isSignedIn() || DemosAuthorization.isOpen();
	}

	@Override
	protected IDynamicDataProvider<User, Long> newProvider(PageParameters parameters)
	{
		StringValue sort = parameters.get(SORT);
		if (!sort.isEmpty() && !isSortedBy(sort.toString()))
		{
			throw new AbortWithHttpErrorCodeException(HttpServletResponse.SC_BAD_REQUEST,
				"The users are sorted by " + String.join(", ", SORTS));
		}
		return newProvider(parameters.get(FILTER).toOptionalString());
	}

	/**
	 * @param property
	 *            a property of the users
	 * @return whether the users can be sorted by it
	 */
	public static boolean isSortedBy(String property)
	{
		return SORTS.contains(property);
	}

	/**
	 * @param filter
	 *            the text the first or last name of a user has to contain, {@code null} for none
	 * @return the users of the session, if the browser has one, the countries named in its language
	 */
	public static UsersProvider newProvider(String filter)
	{
		Session.get();
		UsersProvider provider = new UsersProvider();
		provider.setFilter(filter);
		return provider;
	}

	@Override
	protected User createRow(String json)
	{
		UserFields fields = fields(json);
		try
		{
			return fields.create();
		}
		catch (IllegalStateException full)
		{
			throw new IllegalArgumentException("The demo keeps at most " +
				UsersDatabase.MAX_USERS + " users: delete some first", full);
		}
	}

	@Override
	protected User updateRow(User row, String json)
	{
		// checked in full before any field changes, so a bad request leaves the user as it was
		return fields(json).change(row.getId());
	}

	@Override
	protected void deleteRow(User user)
	{
		DatabaseLocator.getLargeDatabase().delete(user);
	}

	/**
	 * @return the fields of the JSON
	 * @throws IllegalArgumentException
	 *             if it is not JSON, or a field is missing, blank, too long or not a country
	 */
	private static UserFields fields(String json)
	{
		JSONObject object;
		try
		{
			object = new JSONObject(json);
		}
		catch (JSONException e)
		{
			throw new IllegalArgumentException("The user is not JSON", e);
		}
		UserFields fields = new UserFields(field(object, "firstName"), field(object, "lastName"),
			field(object, "country"), field(object, "city"), field(object, "address"));
		fields.check();
		return fields;
	}

	private static String field(JSONObject object, String name)
	{
		return object.opt(name) instanceof String text ? text : null;
	}
}
