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

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.validation.validator.RangeValidator;
import org.apache.wicket.validation.validator.StringValidator;
import org.danekja.java.util.function.serializable.SerializableConsumer;

/**
 * The fields of a product: name, price, and the warehouse it is stored in, if any, which a dialog
 * over this one creates.
 */
public class ProductFieldsPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/**
	 * @param id
	 *            the id
	 * @param product
	 *            the product the form edits
	 * @param newWarehouse
	 *            opens the dialog that creates a warehouse
	 */
	public ProductFieldsPanel(String id, IModel<Product> product,
		SerializableConsumer<AjaxRequestTarget> newWarehouse)
	{
		super(id, product);
		TextField<String> name = new TextField<>("name", new PropertyModel<>(product, "name"));
		name.setRequired(true).setLabel(new ResourceModel("field.name"));
		name.add(StringValidator.maximumLength(80));
		add(name);
		TextField<BigDecimal> price = new TextField<>("price",
			new PropertyModel<>(product, "price"), BigDecimal.class);
		price.setRequired(true).setLabel(new ResourceModel("field.price"));
		price.add(RangeValidator.range(new BigDecimal("0.01"), new BigDecimal("99999.99")));
		add(price);
		add(new PickPanel("warehouse", new PropertyModel<>(product, "warehouse"), Warehouse.class,
			ShopProvider.warehouses(), "warehouse", newWarehouse));
	}
}
