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

import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiableDynamicDataProvider;

/**
 * The storage of one type of record that a {@link CrudPanel} lists, creates, edits and deletes:
 * count and pages as any provider of a data table, and a record found by its id with its version,
 * saved and deleted at the version it was read at, so that a change made since is not overwritten.
 * <p>
 * Every method keeps to the records the user may see: a record out of that scope is not found, not
 * saved and not deleted, as one with an id no record has.
 *
 * @param <T>
 *            the type of the records
 * @param <K>
 *            the type of their ids
 */
public interface ICrudProvider<T extends IIdentifiable<K>, K extends Serializable>
	extends
		IIdentifiableDynamicDataProvider<T, K>
{
	/**
	 * @param id
	 *            an id
	 * @return the record with the id and its version, or {@code null} when there is none or the
	 *         user may not see it
	 */
	Versioned<T> find(K id);

	/**
	 * @param identifiable
	 *            a record, possibly not saved yet
	 * @return the stored form of the record with its version, or {@code null} when it has no id,
	 *         there is none or the user may not see it
	 */
	default Versioned<T> find(IIdentifiable<K> identifiable)
	{
		K id = identifiable.getId();
		return id == null ? null : find(id);
	}

	@Override
	default T findByKey(K key)
	{
		Versioned<T> found = find(key);
		return found == null ? null : found.record();
	}

	/**
	 * Inserts the record when its id is {@code null}, and updates the stored one otherwise, when it
	 * still has the version.
	 *
	 * @param record
	 *            the record
	 * @param version
	 *            the version the record was read at, {@code null} for a new one
	 * @return {@link Saved.Inserted} with the new id, {@link Saved.Updated}, or {@link Saved.Stale}
	 *         and nothing written when the record was changed or deleted since it was read, or the
	 *         user may not see it
	 */
	Saved<K> save(T record, Long version);

	/**
	 * Deletes the record with the id when it still has the version.
	 *
	 * @param id
	 *            the id
	 * @param version
	 *            the version the record was read at
	 * @return {@link Written#DONE}, or {@link Written#CHANGED} or {@link Written#GONE} and nothing
	 *         deleted
	 */
	Written delete(K id, long version);
}
