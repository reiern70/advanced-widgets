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

import java.util.Iterator;
import java.util.List;
import java.util.Locale;

import org.apache.wicket.util.string.Strings;
import org.danekja.java.util.function.serializable.SerializableFunction;

import com.antiliacode.widgets.crud.ICrudProvider;
import com.antiliacode.widgets.crud.Saved;
import com.antiliacode.widgets.crud.Versioned;
import com.antiliacode.widgets.crud.Written;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;
import com.antiliacode.widgets.dynamicdatatable.SortableDynamicDataProvider;

/**
 * The records of one table of the session's shop, searched by their name.
 *
 * @param <T>
 *            the type of the records
 */
public class ShopProvider<T extends IIdentifiable<Long>>
	extends SortableDynamicDataProvider<T, Long, String>
	implements
		ICrudProvider<T, Long>
{
	private static final long serialVersionUID = 1L;

	private final SerializableFunction<ShopDatabase, ShopDatabase.Table<T>> table;

	private final SerializableFunction<T, String> name;

	private String search;

	/**
	 * @param table
	 *            the table of the shop
	 * @param name
	 *            the name of a record, which the search looks into
	 */
	public ShopProvider(SerializableFunction<ShopDatabase, ShopDatabase.Table<T>> table,
		SerializableFunction<T, String> name)
	{
		super(Long.class);
		this.table = table;
		this.name = name;
	}

	/**
	 * @return the users of the shop
	 */
	public static ShopProvider<Customer> customers()
	{
		return new ShopProvider<>(ShopDatabase::getCustomers, Customer::getName);
	}

	/**
	 * @return the warehouses of the shop
	 */
	public static ShopProvider<Warehouse> warehouses()
	{
		return new ShopProvider<>(ShopDatabase::getWarehouses, Warehouse::getName);
	}

	/**
	 * @return the products of the shop
	 */
	public static ShopProvider<Product> products()
	{
		return new ShopProvider<>(ShopDatabase::getProducts, Product::getName);
	}

	/**
	 * @return the orders of the shop, searched by the names of their users and products
	 */
	public static ShopProvider<Order> orders()
	{
		return new ShopProvider<>(ShopDatabase::getOrders,
			order -> order.getCustomer().getName() + " " + order.getProduct().getName());
	}

	/**
	 * @return the table of the session's shop
	 */
	public ShopDatabase.Table<T> table()
	{
		return table.apply(ShopDatabase.get());
	}

	/**
	 * @param record
	 *            a record
	 * @return its name
	 */
	public String nameOf(T record)
	{
		return name.apply(record);
	}

	/**
	 * @return the text a record's name has to contain, or {@code null}
	 */
	public String getSearch()
	{
		return search;
	}

	/**
	 * @param search
	 *            the text a record's name has to contain, or {@code null}
	 */
	public void setSearch(String search)
	{
		this.search = search;
	}

	/**
	 * @param term
	 *            a text
	 * @return the records whose name contains it, regardless of case
	 */
	public List<T> named(String term)
	{
		List<T> all = table().all();
		if (Strings.isEmpty(term))
		{
			return all;
		}
		String lower = term.trim().toLowerCase(Locale.ROOT);
		return all.stream()
			.filter(record -> nameOf(record).toLowerCase(Locale.ROOT).contains(lower))
			.toList();
	}

	@Override
	public Iterator<T> iterator(long first, long count)
	{
		List<T> rows = named(search);
		return rows.subList((int)Math.min(first, rows.size()),
			(int)Math.min(first + count, rows.size())).iterator();
	}

	@Override
	public long size()
	{
		return named(search).size();
	}

	@Override
	public Versioned<T> find(Long id)
	{
		return table().find(id);
	}

	@Override
	public Saved<Long> save(T record, Long version)
	{
		return table().save(record, version);
	}

	@Override
	public Written delete(Long id, long version)
	{
		return table().delete(id, version);
	}
}
