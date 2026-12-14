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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.List;
import java.util.Locale;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTester;
import org.apache.wicket.util.visit.IVisitor;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.crud.CrudPanel;
import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.tabs.TabbedPanel;

class ShopPageTest
{
	private WicketTester tester;

	private ShopPage page;

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		tester.getSession().setLocale(Locale.ENGLISH);
		page = tester.startPage(ShopPage.class);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	@Test
	void showsUsersOrdersAndProductsInTabs()
	{
		TabbedPanel tabs = (TabbedPanel)find(page, TabbedPanel.class, "tabs");
		assertEquals(List.of("users", "orders", "products"),
			tabs.getTabs().stream().map(tab -> tab.getName()).toList());
		assertEquals("users", tabs.getSelectedTab().getName());
		tester.assertContains("Ana Morales");
		for (CrudPanel<?, ?> creator : List.of(page.getNewCustomer(), page.getNewProduct(),
			page.getNewWarehouse()))
		{
			assertTrue(creator.isCreatesOnly());
			tester.assertInvisible(creator.getTable().getPageRelativePath());
		}
	}

	@Test
	void anOrderChoosesTheUserCreatedInADialogOverItsOwn()
	{
		CrudPanel<?, ?> orders = openNew("orders");
		tester.assertContains("New order");
		click(orders, "customer");
		assertTrue(isOpen(page.getNewCustomer()));
		assertTrue(isOpen(orders));
		int users = ShopDatabase.get().getCustomers().all().size();
		FormTester form = form(page.getNewCustomer());
		form.setValue("fields:name", "Grace Hopper");
		form.setValue("fields:email", "grace@example.com");
		submit(page.getNewCustomer());
		assertFalse(isOpen(page.getNewCustomer()));
		assertTrue(isOpen(orders));
		assertEquals(users + 1, ShopDatabase.get().getCustomers().all().size());
		Pick chosen = picks(orders, "customer").getChoice().getModelObject();
		assertNotNull(chosen);
		assertEquals("Grace Hopper", chosen.getName());
		assertNull(picks(orders, "product").getChoice().getModelObject());
	}

	@Test
	void stacksThreeDialogsAndTheWarehouseGoesToTheProduct()
	{
		CrudPanel<?, ?> orders = openNew("orders");
		click(orders, "product");
		CrudPanel<Product, Long> products = page.getNewProduct();
		assertTrue(isOpen(products));
		click(products, "warehouse");
		assertTrue(isOpen(page.getNewWarehouse()));
		assertTrue(isOpen(products));
		assertTrue(isOpen(orders));
		FormTester form = form(page.getNewWarehouse());
		form.setValue("fields:name", "Harbour");
		form.select("fields:city", WarehouseFieldsPanel.CITIES.indexOf("Colón"));
		submit(page.getNewWarehouse());
		assertFalse(isOpen(page.getNewWarehouse()));
		assertEquals("Harbour", picks(products, "warehouse").getChoice().getModelObject()
			.getName());
		assertEquals("Colón", ShopDatabase.get().getWarehouses().all().getLast().getCity());
		assertNull(picks(orders, "product").getChoice().getModelObject(),
			"a warehouse is no product");
	}

	@Test
	void aUserCreatedInTheirTabShowsInTheTable()
	{
		CrudPanel<?, ?> users = openNew("users");
		int before = ShopDatabase.get().getCustomers().all().size();
		FormTester form = form(users);
		form.setValue("fields:name", "Alan Turing");
		form.setValue("fields:email", "alan@example.com");
		submit(users);
		assertEquals(before + 1, ShopDatabase.get().getCustomers().all().size());
		assertFalse(isOpen(users));
		tester.assertContains("Alan Turing");
	}

	private CrudPanel<?, ?> openNew(String name)
	{
		TabbedPanel tabs = (TabbedPanel)find(page, TabbedPanel.class, "tabs");
		tabs.select(tabs.getTab(name), tester.getApplication().newAjaxRequestTarget(page));
		CrudPanel<?, ?> panel = tab(tabs, name);
		panel.create(tester.getApplication().newAjaxRequestTarget(page));
		tester.startPage(page);
		assertTrue(isOpen(panel));
		return panel;
	}

	private static CrudPanel<?, ?> tab(TabbedPanel tabs, String name)
	{
		Component found = tabs.visitChildren(CrudPanel.class,
			(IVisitor<Component, Component>)(component, visit) -> {
				if (name.equals(component.getParent().getId()))
				{
					visit.stop(component);
				}
			});
		assertNotNull(found, name);
		return (CrudPanel<?, ?>)found;
	}

	private static boolean isOpen(CrudPanel<?, ?> panel)
	{
		return ((Modal)find(panel, Modal.class, "dialog")).isOpen();
	}

	private PickPanel picks(CrudPanel<?, ?> panel, String name)
	{
		return (PickPanel)find(editor(panel), PickPanel.class, name);
	}

	private void click(CrudPanel<?, ?> panel, String pick)
	{
		tester.executeAjaxEvent(find(picks(panel, pick), AjaxLink.class, "new"), "click");
	}

	private Form<?> editor(CrudPanel<?, ?> panel)
	{
		return (Form<?>)find(panel, Form.class, "form");
	}

	private FormTester form(CrudPanel<?, ?> panel)
	{
		return tester.newFormTester(editor(panel).getPageRelativePath(), false);
	}

	private void submit(CrudPanel<?, ?> panel)
	{
		tester.executeAjaxEvent(find(editor(panel), AjaxButton.class, "save"), "click");
	}

	private static Component find(MarkupContainer container, Class<?> type, String id)
	{
		Component found = container.visitChildren(Component.class,
			(IVisitor<Component, Component>)(component, visit) -> {
				if (type.isInstance(component) && id.equals(component.getId()))
				{
					visit.stop(component);
				}
			});
		assertNotNull(found, id);
		return found;
	}
}
