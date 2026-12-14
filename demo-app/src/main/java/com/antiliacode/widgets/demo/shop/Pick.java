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

import java.io.Serializable;
import java.util.Objects;

/**
 * A record another one names: its key and its name as they were when it was chosen, as an order
 * keeps what was ordered.
 */
public final class Pick implements Serializable
{
	private static final long serialVersionUID = 1L;

	private final long id;

	private final String name;

	/**
	 * @param id
	 *            the key of the record
	 * @param name
	 *            its name
	 */
	public Pick(long id, String name)
	{
		this.id = id;
		this.name = name;
	}

	/**
	 * @return the key of the record
	 */
	public long getId()
	{
		return id;
	}

	/**
	 * @return its name
	 */
	public String getName()
	{
		return name;
	}

	@Override
	public boolean equals(Object other)
	{
		return other instanceof Pick pick && pick.id == id && Objects.equals(pick.name, name);
	}

	@Override
	public int hashCode()
	{
		return Objects.hash(id, name);
	}

	@Override
	public String toString()
	{
		return name;
	}
}
