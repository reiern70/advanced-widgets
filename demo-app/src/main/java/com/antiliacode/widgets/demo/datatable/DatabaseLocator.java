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

import org.apache.wicket.MetaDataKey;
import org.apache.wicket.Session;

/**
 * Holds the users of the demos, shared by all sessions.
 */
public final class DatabaseLocator
{
	private static final MetaDataKey<UsersDatabase> OWN = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	private static final UsersDatabase LARGE = new UsersDatabase(1000);

	private DatabaseLocator()
	{
	}

	/**
	 * @return the database of a thousand users, to read: the session's own once it changed any
	 */
	public static UsersDatabase getLargeDatabase()
	{
		UsersDatabase own = Session.exists() ? Session.get().getMetaData(OWN) : null;
		return own != null ? own : LARGE;
	}

	/**
	 * @return the database of a thousand users, to change: the session's own, a copy made the first
	 *         time. The demos are open to everybody, and what a visitor types is shown to no other.
	 */
	public static UsersDatabase getOwnDatabase()
	{
		Session session = Session.get();
		synchronized (session)
		{
			UsersDatabase own = session.getMetaData(OWN);
			if (own == null)
			{
				own = new UsersDatabase(LARGE);
				session.bind();
				session.setMetaData(OWN, own);
			}
			return own;
		}
	}
}
