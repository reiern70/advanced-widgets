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

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.RangeValidator;
import org.danekja.java.util.function.serializable.SerializableConsumer;

/**
 * The fields of an order: the user and the product, each an auto-complete with a plus that
 * creates one in a dialog over this one, and how many.
 */
public class OrderFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The most of a product an order takes. */
	public static final int MAX_QUANTITY = 999;

	/**
	 * @param id
	 *            the id
	 * @param order
	 *            the order the form edits
	 * @param newCustomer
	 *            opens the dialog that creates a user
	 * @param newProduct
	 *            opens the dialog that creates a product
	 */
	public OrderFieldsPanel(String id, IModel<Order> order,
		SerializableConsumer<AjaxRequestTarget> newCustomer,
		SerializableConsumer<AjaxRequestTarget> newProduct)
	{
		super(id, order);
		PickPanel customer = new PickPanel("customer", new PropertyModel<>(order, "customer"),
			Customer.class, ShopProvider.customers(), "customer", newCustomer);
		customer.getChoice().setRequired(true);
		add(customer);
		PickPanel product = new PickPanel("product", new PropertyModel<>(order, "product"),
			Product.class, ShopProvider.products(), "product", newProduct);
		product.getChoice().setRequired(true);
		add(product);
		TextField<Integer> quantity = new TextField<>("quantity",
			new PropertyModel<>(order, "quantity"), Integer.class);
		quantity.setRequired(true).setLabel(new ResourceModel("field.quantity"));
		quantity.add(RangeValidator.range(1, MAX_QUANTITY));
		add(quantity);
	}
}
