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

/**
 * Holds the users of the demos, shared by all sessions.
 */
public final class DatabaseLocator
{
	private static volatile UsersDatabase large = new UsersDatabase(1000);

	private DatabaseLocator()
	{
	}

	/**
	 * @return the database of a thousand users
	 */
	public static UsersDatabase getLargeDatabase()
	{
		return large;
	}

	/**
	 * Starts again with a thousand new users, for the tests that count the users every visitor
	 * shares after changing them, such as those of the table islands in demo-islands.
	 */
	public static void reset()
	{
		large = new UsersDatabase(1000);
	}
}
