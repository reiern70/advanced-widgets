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

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;

import org.apache.wicket.extensions.markup.html.repeater.data.sort.SortOrder;
import org.apache.wicket.islands.IPagelessAuthorization;
import org.apache.wicket.islands.PagelessCall;
import org.apache.wicket.islands.PagelessEndpoints;

import com.antiliacode.widgets.demo.DemoSession;
import com.antiliacode.widgets.demo.account.DemosAuthorization;
import com.antiliacode.widgets.demo.datatable.User;
import com.antiliacode.widgets.demo.datatable.UsersProvider;
import com.antiliacode.widgets.demo.datatable.UsersRowsResource;
import com.antiliacode.widgets.dynamicdatatable.JsonRowsResource;

/**
 * The page-less endpoints the table islands load from, outside the lock of their page: the rows of
 * the users, as {@link UsersRowsResource} serves them, and what there is to tell of all of them.
 * What they answer are records: Wicket Islands writes no other object, so that nothing goes to the
 * browser that was not meant to.
 */
public final class UsersEndpoints
{
	/** The endpoint, and the name of the call, of the rows. */
	public static final String ROWS = "rows";

	/**
	 * The endpoint, and the name of the call, of what there is to tell of all users. Marking it as
	 * stale tells the islands that the users changed.
	 */
	public static final String USERS = "users";

	/** The endpoint, and the name of the call, of which of some users there still are. */
	public static final String EXISTING = "existing";

	private UsersEndpoints()
	{
	}

	/**
	 * The rows an island asks for, {@code DataTableQuery} in the browser, untrusted as anything a
	 * browser sends.
	 *
	 * @param first
	 *            the index of the first row
	 * @param count
	 *            the number of rows
	 * @param sort
	 *            how they are sorted, {@code null} for the order they have
	 * @param filter
	 *            the text the first or last name contains, {@code null} for none
	 */
	public record Query(int first, int count, Sort sort, String filter)
	{
	}

	/**
	 * How rows are sorted.
	 */
	public record Sort(String property, boolean ascending)
	{
	}

	/**
	 * The rows of a page, and how many there are in all.
	 */
	public record Rows(List<Row> rows, long itemCount)
	{
	}

	/**
	 * A row: its key, its number counting from 1, and the user.
	 */
	public record Row(String key, long number, UserData data)
	{
	}

	/**
	 * What the browser gets of a user, for the templates of the columns and the form.
	 */
	public record UserData(long id, String firstName, String lastName, String initials, String born,
		String homePhone, String cellPhone, String address, String city, String country,
		String countryName, int progress)
	{
		static UserData of(User user)
		{
			return new UserData(user.getId(), user.getFirstName(), user.getLastName(),
				user.getInitials(), user.getBorn(), user.getHomePhone(), user.getCellPhone(),
				user.getAddress(), user.getCity(), user.getCountry(), user.getCountryName(),
				user.getProgress());
		}
	}

	/**
	 * The keys of users.
	 */
	public record Keys(List<String> keys)
	{
	}

	/**
	 * What there is to tell of all users.
	 *
	 * @param users
	 *            how many there are
	 * @param averageAge
	 *            their average age in years, {@code null} if it is not known
	 */
	public record Summary(long users, Long averageAge)
	{
	}

	/**
	 * Like the demos, the users are for visitors who signed in, unless the demos are open, as
	 * {@link UsersRowsResource} and {@link DemosAuthorization} say.
	 */
	static final IPagelessAuthorization SIGNED_IN = call -> DemoSession.get().isSignedIn() ||
		DemosAuthorization.isOpen();

	/**
	 * Registers the endpoints, for the visitors who may open the demos.
	 *
	 * @param endpoints
	 *            the endpoints of the application
	 */
	public static void register(PagelessEndpoints endpoints)
	{
		endpoints.register(ROWS, Query.class, UsersEndpoints::rows, SIGNED_IN);
		endpoints.register(USERS, Void.class, (nothing, call) -> summary(), SIGNED_IN);
		endpoints.register(EXISTING, Keys.class, UsersEndpoints::existing, SIGNED_IN);
	}

	private static Rows rows(Query query, PagelessCall call)
	{
		Sort sort = query.sort();
		if (sort != null && !UsersRowsResource.isSortedBy(sort.property()))
		{
			throw call.reject("The users are not sorted by that.");
		}
		if (query.first() < 0 || query.count() < 1 || query.count() > JsonRowsResource.MAX_COUNT)
		{
			throw call.reject("Ask for 1 to " + JsonRowsResource.MAX_COUNT + " rows.");
		}
		UsersProvider provider = UsersRowsResource.newProvider(query.filter());
		if (sort != null)
		{
			provider.getSortState().setPropertySortOrder(sort.property(),
				sort.ascending() ? SortOrder.ASCENDING : SortOrder.DESCENDING);
		}
		long itemCount = provider.size();
		List<Row> rows = new ArrayList<>();
		if (query.first() < itemCount)
		{
			long number = query.first() + 1L;
			for (Iterator<User> users = provider.iterator(query.first(), query.count());
				users.hasNext();)
			{
				User user = users.next();
				rows.add(new Row(provider.formatKey(user.getId()), number++, UserData.of(user)));
			}
		}
		return new Rows(rows, itemCount);
	}

	/**
	 * @return which of the users there still are, for an island to deselect the others: one it
	 *         does not show may be on another page as well as deleted
	 */
	private static Keys existing(Keys asked, PagelessCall call)
	{
		if (asked.keys() == null || asked.keys().size() > JsonRowsResource.MAX_COUNT)
		{
			throw call.reject("Ask for up to " + JsonRowsResource.MAX_COUNT + " users.");
		}
		UsersProvider provider = UsersRowsResource.newProvider(null);
		return new Keys(asked.keys().stream().filter(key -> exists(key, provider)).toList());
	}

	private static boolean exists(String key, UsersProvider provider)
	{
		Long id = key != null ? provider.parseKey(key) : null;
		return id != null && provider.findByKey(id) != null;
	}

	private static Summary summary()
	{
		UsersProvider provider = UsersRowsResource.newProvider(null);
		return new Summary(provider.size(), provider.getAverageAge());
	}
}
