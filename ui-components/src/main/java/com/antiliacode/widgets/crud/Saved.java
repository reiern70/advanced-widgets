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
package com.antiliacode.widgets.crud;

import java.io.Serializable;

/**
 * What came of {@link ICrudProvider#save(com.antiliacode.widgets.dynamicdatatable.IIdentifiable, Long)}.
 *
 * @param <K>
 *            the type of the ids
 */
public sealed interface Saved<K extends Serializable> extends Serializable
{
	/**
	 * A new record was inserted.
	 *
	 * @param <K>
	 *            the type of the ids
	 * @param id
	 *            its id
	 */
	record Inserted<K extends Serializable>(K id) implements Saved<K>
	{
	}

	/**
	 * The record was updated.
	 *
	 * @param <K>
	 *            the type of the ids
	 */
	record Updated<K extends Serializable>() implements Saved<K>
	{
	}

	/**
	 * Nothing was written: someone else changed or deleted the record since its version was read.
	 *
	 * @param <K>
	 *            the type of the ids
	 */
	record Stale<K extends Serializable>() implements Saved<K>
	{
	}

	/**
	 * @param <K>
	 *            the type of the ids
	 * @param id
	 *            the id of the record inserted
	 * @return {@link Inserted}
	 */
	static <K extends Serializable> Saved<K> inserted(K id)
	{
		return new Inserted<>(id);
	}

	/**
	 * @param <K>
	 *            the type of the ids
	 * @return {@link Updated}
	 */
	static <K extends Serializable> Saved<K> updated()
	{
		return new Updated<>();
	}

	/**
	 * @param <K>
	 *            the type of the ids
	 * @return {@link Stale}
	 */
	static <K extends Serializable> Saved<K> stale()
	{
		return new Stale<>();
	}
}
