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
import java.math.BigDecimal;

import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * A product of the shop, stored in a warehouse or none.
 */
public class Product implements IIdentifiable<Long>, Serializable
{
	private static final long serialVersionUID = 1L;

	private Long id;

	private String name;

	private BigDecimal price;

	private Pick warehouse;

	/**
	 * A new one, without a key until it is saved.
	 */
	public Product()
	{
	}

	/**
	 * @param other
	 *            the one to copy
	 */
	public Product(Product other)
	{
		id = other.id;
		name = other.name;
		price = other.price;
		warehouse = other.warehouse;
	}

	@Override
	public Long getId()
	{
		return id;
	}

	/**
	 * @param id
	 *            its key
	 */
	public void setId(Long id)
	{
		this.id = id;
	}

	/**
	 * @return its name
	 */
	public String getName()
	{
		return name;
	}

	/**
	 * @param name
	 *            its name
	 */
	public void setName(String name)
	{
		this.name = name;
	}

	/**
	 * @return its price
	 */
	public BigDecimal getPrice()
	{
		return price;
	}

	/**
	 * @param price
	 *            its price
	 */
	public void setPrice(BigDecimal price)
	{
		this.price = price;
	}

	/**
	 * @return the warehouse it is stored in, or {@code null}
	 */
	public Pick getWarehouse()
	{
		return warehouse;
	}

	/**
	 * @param warehouse
	 *            the warehouse it is stored in, or {@code null}
	 */
	public void setWarehouse(Pick warehouse)
	{
		this.warehouse = warehouse;
	}
}
