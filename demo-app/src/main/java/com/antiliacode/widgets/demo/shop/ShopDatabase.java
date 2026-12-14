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

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.apache.wicket.MetaDataKey;
import org.apache.wicket.Session;
import org.apache.wicket.util.io.IClusterable;
import org.danekja.java.util.function.serializable.SerializableBiConsumer;
import org.danekja.java.util.function.serializable.SerializableFunction;

import com.antiliacode.widgets.crud.Saved;
import com.antiliacode.widgets.crud.Versioned;
import com.antiliacode.widgets.crud.Written;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * The shop of a session: its users, warehouses, products and orders, each at a version, so that
 * a record changed since it was read is not overwritten. A visitor changes their own shop alone.
 */
public final class ShopDatabase implements IClusterable
{
	private static final long serialVersionUID = 1L;

	/** The most records a table of the demo keeps. */
	public static final int MAX_ROWS = 500;

	private static final MetaDataKey<ShopDatabase> OWN = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	private final Table<Customer> customers = new Table<>(Customer::new, Customer::setId);

	private final Table<Warehouse> warehouses = new Table<>(Warehouse::new, Warehouse::setId);

	private final Table<Product> products = new Table<>(Product::new, Product::setId);

	private final Table<Order> orders = new Table<>(Order::new, Order::setId);

	ShopDatabase()
	{
		String[][] people = { { "Ana Morales", "ana@example.com" },
				{ "Bruno Keller", "bruno@example.com" }, { "Chloé Martin", "chloe@example.com" },
				{ "Diego Herrera", "diego@example.com" }, { "Emma Fischer", "emma@example.com" },
				{ "Farid Haddad", "farid@example.com" }, { "Grace Liu", "grace@example.com" },
				{ "Hugo Lambert", "hugo@example.com" } };
		for (String[] person : people)
		{
			Customer customer = new Customer();
			customer.setName(person[0]);
			customer.setEmail(person[1]);
			customers.save(customer, null);
		}
		String[][] places = { { "Central", "Panamá" }, { "North", "David" },
				{ "Harbour", "Colón" } };
		for (String[] place : places)
		{
			Warehouse warehouse = new Warehouse();
			warehouse.setName(place[0]);
			warehouse.setCity(place[1]);
			warehouses.save(warehouse, null);
		}
		Object[][] catalogue = { { "Garden hose", "32.99", 1L }, { "Chef's knife", "49.99", 1L },
				{ "Kite", "15.75", 2L }, { "Teapot", "29.75", 3L }, { "Rake", "19.99", 2L },
				{ "Marbles", "5.99", null } };
		for (Object[] item : catalogue)
		{
			Product product = new Product();
			product.setName((String)item[0]);
			product.setPrice(new BigDecimal((String)item[1]));
			if (item[2] != null)
			{
				Warehouse warehouse = warehouses.find((Long)item[2]).record();
				product.setWarehouse(new Pick(warehouse.getId(), warehouse.getName()));
			}
			products.save(product, null);
		}
		long[][] ordered = { { 1, 1, 1 }, { 2, 3, 2 }, { 3, 4, 1 }, { 1, 6, 3 } };
		for (long[] line : ordered)
		{
			Customer customer = customers.find(line[0]).record();
			Product product = products.find(line[1]).record();
			Order order = new Order();
			order.setCustomer(new Pick(customer.getId(), customer.getName()));
			order.setProduct(new Pick(product.getId(), product.getName()));
			order.setQuantity((int)line[2]);
			orders.save(order, null);
		}
	}

	/**
	 * @return the shop of the session, made at its first use
	 */
	public static ShopDatabase get()
	{
		Session session = Session.get();
		synchronized (session)
		{
			ShopDatabase own = session.getMetaData(OWN);
			if (own == null)
			{
				own = new ShopDatabase();
				session.bind();
				session.setMetaData(OWN, own);
			}
			return own;
		}
	}

	/**
	 * @return the users
	 */
	public Table<Customer> getCustomers()
	{
		return customers;
	}

	/**
	 * @return the warehouses
	 */
	public Table<Warehouse> getWarehouses()
	{
		return warehouses;
	}

	/**
	 * @return the products
	 */
	public Table<Product> getProducts()
	{
		return products;
	}

	/**
	 * @return the orders
	 */
	public Table<Order> getOrders()
	{
		return orders;
	}

	/**
	 * The records of one type, by key, each at its version; a copy goes in and out, so a form
	 * changes none until it is saved.
	 *
	 * @param <T>
	 *            the type of the records
	 */
	public static final class Table<T extends IIdentifiable<Long>> implements IClusterable
	{
		private static final long serialVersionUID = 1L;

		private final Map<Long, Versioned<T>> rows = new LinkedHashMap<>();

		private final SerializableFunction<T, T> copy;

		private final SerializableBiConsumer<T, Long> assign;

		private long next;

		Table(SerializableFunction<T, T> copy, SerializableBiConsumer<T, Long> assign)
		{
			this.copy = copy;
			this.assign = assign;
		}

		/**
		 * @return copies of all the records, in the order of their keys
		 */
		public synchronized List<T> all()
		{
			List<T> all = new ArrayList<>();
			rows.values().forEach(row -> all.add(copy.apply(row.record())));
			return all;
		}

		/**
		 * @return whether the table keeps as many records as it may
		 */
		public synchronized boolean isFull()
		{
			return rows.size() >= MAX_ROWS;
		}

		/**
		 * @param id
		 *            a key
		 * @return a copy of the record with the key, at its version, or {@code null}
		 */
		public synchronized Versioned<T> find(Long id)
		{
			Versioned<T> row = id == null ? null : rows.get(id);
			return row == null ? null : new Versioned<>(copy.apply(row.record()), row.version());
		}

		/**
		 * @param record
		 *            a record
		 * @param version
		 *            the version it was read at, {@code null} for a new one
		 * @return what was done
		 */
		public synchronized Saved<Long> save(T record, Long version)
		{
			T stored = copy.apply(record);
			if (version == null)
			{
				long id = ++next;
				assign.accept(stored, id);
				rows.put(id, new Versioned<>(stored, 1));
				return Saved.inserted(id);
			}
			Versioned<T> row = rows.get(record.getId());
			if (row == null || row.version() != version)
			{
				return Saved.stale();
			}
			rows.put(record.getId(), new Versioned<>(stored, version + 1));
			return Saved.updated();
		}

		/**
		 * @param id
		 *            a key
		 * @param version
		 *            the version it was read at
		 * @return what was done
		 */
		public synchronized Written delete(Long id, long version)
		{
			Versioned<T> row = rows.get(id);
			if (row == null)
			{
				return Written.GONE;
			}
			if (row.version() != version)
			{
				return Written.CHANGED;
			}
			rows.remove(id);
			return Written.DONE;
		}
	}
}
