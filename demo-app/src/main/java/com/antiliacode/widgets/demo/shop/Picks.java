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

import java.util.ArrayList;
import java.util.List;

import com.antiliacode.widgets.autocomplete.IAutocompleteProvider;
import com.antiliacode.widgets.crud.Versioned;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * The choices of an auto-complete of the records of a table of the shop, by name or by key: the
 * record whose key is the number typed, if any, then those whose names hold the text, at most as
 * many as asked for. A key is taken only when the table has its record.
 *
 * @param <T>
 *            the type of the records
 */
public class Picks<T extends IIdentifiable<Long>> implements IAutocompleteProvider<Pick>
{
	private static final long serialVersionUID = 1L;

	private final ShopProvider<T> records;

	/**
	 * @param records
	 *            the records chosen from
	 */
	public Picks(ShopProvider<T> records)
	{
		this.records = records;
	}

	@Override
	public List<Pick> search(String term, int max)
	{
		List<Pick> picks = new ArrayList<>();
		Pick byKey = fromId(term == null ? null : term.trim());
		if (byKey != null)
		{
			picks.add(byKey);
		}
		for (T record : records.named(term))
		{
			Pick pick = pick(record);
			if (picks.size() >= max)
			{
				break;
			}
			if (!picks.contains(pick))
			{
				picks.add(pick);
			}
		}
		return picks;
	}

	@Override
	public String getId(Pick pick)
	{
		return String.valueOf(pick.getId());
	}

	@Override
	public Pick fromId(String id)
	{
		try
		{
			Versioned<T> found = records.find(Long.valueOf(id));
			return found == null ? null : pick(found.record());
		}
		catch (NumberFormatException notAKey)
		{
			return null;
		}
	}

	@Override
	public String getLabel(Pick pick)
	{
		return pick.getName();
	}

	private Pick pick(T record)
	{
		return new Pick(record.getId(), records.nameOf(record));
	}
}
