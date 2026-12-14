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

import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;

/**
 * An order of a product by a user.
 */
public class Order implements IIdentifiable<Long>, Serializable
{
	private static final long serialVersionUID = 1L;

	private Long id;

	private Pick customer;

	private Pick product;

	private Integer quantity;

	/**
	 * A new one, without a key until it is saved.
	 */
	public Order()
	{
	}

	/**
	 * @param other
	 *            the one to copy
	 */
	public Order(Order other)
	{
		id = other.id;
		customer = other.customer;
		product = other.product;
		quantity = other.quantity;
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
	 * @return the user who ordered
	 */
	public Pick getCustomer()
	{
		return customer;
	}

	/**
	 * @param customer
	 *            the user who ordered
	 */
	public void setCustomer(Pick customer)
	{
		this.customer = customer;
	}

	/**
	 * @return the product ordered
	 */
	public Pick getProduct()
	{
		return product;
	}

	/**
	 * @param product
	 *            the product ordered
	 */
	public void setProduct(Pick product)
	{
		this.product = product;
	}

	/**
	 * @return how many of it
	 */
	public Integer getQuantity()
	{
		return quantity;
	}

	/**
	 * @param quantity
	 *            how many of it
	 */
	public void setQuantity(Integer quantity)
	{
		this.quantity = quantity;
	}
}
