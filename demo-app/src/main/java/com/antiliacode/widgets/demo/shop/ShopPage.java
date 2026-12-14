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

import java.util.List;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.event.Broadcast;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.PropertyModel;
import org.apache.wicket.model.ResourceModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.validation.ValidationError;

import com.antiliacode.widgets.crud.CrudPanel;
import com.antiliacode.widgets.demo.DemoPage;
import com.antiliacode.widgets.dynamicdatatable.DynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IDynamicColumn;
import com.antiliacode.widgets.dynamicdatatable.IIdentifiable;
import com.antiliacode.widgets.tabs.Tab;
import com.antiliacode.widgets.tabs.TabbedPanel;

/**
 * A shop's users, orders and products, each in a tab, listed, searched, created, edited and
 * deleted with the same generic {@link CrudPanel} (reiern70/bails#536). An order picks its user
 * and product, and a product its warehouse, in auto-completes by name or key; the plus next to
 * each opens a dialog over the current one that creates the record, which the auto-complete then
 * chooses. A product's dialog has a plus of its own, so the dialogs stack three deep. Those
 * dialogs are panels that {@link CrudPanel#setCreatesOnly(boolean) only create}, outside the
 * tabs, which tell the page what they created ({@link Created}).
 */
public class ShopPage extends DemoPage
{
	private static final long serialVersionUID = 1L;

	private final CrudPanel<Customer, Long> newCustomer;

	private final CrudPanel<Product, Long> newProduct;

	private final CrudPanel<Warehouse, Long> newWarehouse;

	/**
	 * Constructor.
	 */
	public ShopPage()
	{
		WebMarkupContainer themed = newThemedContainer("themed");
		add(themed);
		TabbedPanel tabs = new TabbedPanel("tabs");
		tabs.setLabel(new ResourceModel("shop"));
		tabs.addTab(new Tab("users", new ResourceModel("tab.users"))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return searched(customers(id));
			}
		});
		tabs.addTab(new Tab("orders", new ResourceModel("tab.orders"))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return searched(orders(id));
			}
		});
		tabs.addTab(new Tab("products", new ResourceModel("tab.products"))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newPanel(String id)
			{
				return searched(products(id));
			}
		});
		themed.add(tabs);
		newCustomer = creating(customers("newCustomer"));
		themed.add(newCustomer);
		newProduct = creating(products("newProduct"));
		themed.add(newProduct);
		newWarehouse = creating(warehouses("newWarehouse"));
		themed.add(newWarehouse);
	}

	/**
	 * @return the dialog that creates a user over another one
	 */
	public CrudPanel<Customer, Long> getNewCustomer()
	{
		return newCustomer;
	}

	/**
	 * @return the dialog that creates a product over another one
	 */
	public CrudPanel<Product, Long> getNewProduct()
	{
		return newProduct;
	}

	/**
	 * @return the dialog that creates a warehouse over another one
	 */
	public CrudPanel<Warehouse, Long> getNewWarehouse()
	{
		return newWarehouse;
	}

	private static <T extends IIdentifiable<Long>> CrudPanel<T, Long> searched(
		CrudPanel<T, Long> panel)
	{
		return panel.setSearch(new PropertyModel<>(panel.getProvider(), "search"));
	}

	private static <T extends IIdentifiable<Long>> CrudPanel<T, Long> creating(
		CrudPanel<T, Long> panel)
	{
		return panel.setCreatesOnly(true);
	}

	private CrudPanel<Customer, Long> customers(String id)
	{
		return new ShopCrudPanel<>(id, ShopProvider.customers(), Customer.class, "customer",
			List.of(column("name", "{{name}}"), column("email", "{{email}}")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newFields(String id, IModel<Customer> record)
			{
				return new CustomerFieldsPanel(id, record);
			}

			@Override
			protected Customer newRecord()
			{
				return new Customer();
			}
		};
	}

	private CrudPanel<Warehouse, Long> warehouses(String id)
	{
		return new ShopCrudPanel<>(id, ShopProvider.warehouses(), Warehouse.class, "warehouse",
			List.of(column("name", "{{name}}"), column("city", "{{city}}")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newFields(String id, IModel<Warehouse> record)
			{
				return new WarehouseFieldsPanel(id, record);
			}

			@Override
			protected Warehouse newRecord()
			{
				return new Warehouse();
			}
		};
	}

	private CrudPanel<Product, Long> products(String id)
	{
		return new ShopCrudPanel<>(id, ShopProvider.products(), Product.class, "product",
			List.of(column("name", "{{name}}"), column("price", "{{price}}"),
				column("warehouse", "{{warehouse.name}}")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newFields(String id, IModel<Product> record)
			{
				return new ProductFieldsPanel(id, record, newWarehouse::create);
			}

			@Override
			protected Product newRecord()
			{
				return new Product();
			}
		};
	}

	private CrudPanel<Order, Long> orders(String id)
	{
		return new ShopCrudPanel<>(id, ShopProvider.orders(), Order.class, "order",
			List.of(column("customer", "{{customer.name}}"), column("product", "{{product.name}}"),
				column("quantity", "{{quantity}}")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected Component newFields(String id, IModel<Order> record)
			{
				return new OrderFieldsPanel(id, record, newCustomer::create, newProduct::create);
			}

			@Override
			protected Order newRecord()
			{
				return new Order();
			}
		};
	}

	private static <T> IDynamicColumn<T> column(String header, String template)
	{
		return new DynamicColumn<>(new ResourceModel("field." + header), template);
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(CssHeaderItem.forReference(new CssResourceReference(ShopPage.class,
			"ShopPage.css")));
	}

	/**
	 * A panel of the records of a table of the shop: its records named by their names, at most
	 * {@link ShopDatabase#MAX_ROWS} of them, and the record it created told to the whole page.
	 */
	private abstract static class ShopCrudPanel<T extends IIdentifiable<Long>>
		extends CrudPanel<T, Long>
	{
		private static final long serialVersionUID = 1L;

		private final Class<T> type;

		private final String name;

		ShopCrudPanel(String id, ShopProvider<T> provider, Class<T> type, String name,
			List<IDynamicColumn<T>> columns)
		{
			super(id, provider, columns);
			this.type = type;
			this.name = name;
			addValidator(record -> {
				if (record.getValue().getId() == null && provider.table().isFull())
				{
					record.error(new ValidationError().addKey("shopFull")
						.setVariable("max", ShopDatabase.MAX_ROWS));
				}
			});
		}

		@Override
		@SuppressWarnings("unchecked")
		public ShopProvider<T> getProvider()
		{
			return (ShopProvider<T>)super.getProvider();
		}

		@Override
		protected IModel<String> newTitle()
		{
			return new ResourceModel("new." + name);
		}

		@Override
		protected String describe(T record)
		{
			return getProvider().nameOf(record);
		}

		@Override
		protected void onSaved(Long id, T record, AjaxRequestTarget target)
		{
			super.onSaved(id, record, target);
			if (isCreatesOnly())
			{
				send(getPage(), Broadcast.BREADTH,
					new Created(type, new Pick(id, getProvider().nameOf(record)), target));
			}
		}
	}
}
