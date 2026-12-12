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
package com.antiliacode.widgets.demo.contacts;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.function.Predicate;
import java.util.regex.Pattern;

import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxCheckBox;
import org.apache.wicket.markup.html.form.TextField;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.autocomplete.FindAutocomplete;
import com.antiliacode.widgets.button.AjaxActionButton;
import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.crud.Versioned;
import com.antiliacode.widgets.dynamicdatatable.BaseDynamicDataTable;
import com.antiliacode.widgets.dynamicdatatable.JsonBasedDynamicDataTable;
import com.antiliacode.widgets.modal.Modal;
import com.antiliacode.widgets.split.SplitPanel;

class ContactsPageTest
{
	private static final String FORM = "dialog:overlay:dialog:content:body:form";

	private static final String CONFIRM = "dialog:overlay:dialog:content:body:delete";

	private WicketTester tester;

	private ContactsPage page;

	private JsonBasedDynamicDataTable<?, ?> table;

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		tester.getSession().setLocale(Locale.ENGLISH);
		page = tester.startPage(ContactsPage.class);
		table = find(JsonBasedDynamicDataTable.class, component -> true);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	@Test
	void showsAllContactsAndTheFacetsExpanded()
	{
		assertEquals(ContactsDatabase.SIZE, table.getItemCount());
		tester.assertContains("2,500 of 2,500 contacts");
		String facet = "class=\"contacts-facet antilia-collapsible-frame\"";
		assertEquals(3, tester.getLastResponseAsString().split(facet).length - 1);
		tester.assertContains("<details [^>]*open=\"\"");
		tester.assertContains("Year of birth");
	}

	@Test
	void onAPhoneTheFiltersGoAboveTheTableWhoseColumnsKeepAWidth()
	{
		SplitPanel split = find(SplitPanel.class, component -> true);
		assertEquals(ContactsPage.STACK_BELOW, split.getStackBelow());
		tester.assertContains("\"stackBelow\":" + ContactsPage.STACK_BELOW);
		tester.assertContains("\"stackedCollapseFirstLabel\":\"Hide the top pane\"");

		assertEquals(table.getColumns().size(), table.getColumnMinWidths().length);
		tester.assertContains("<th [^>]*data-min-width=\"160\"");
	}

	@Test
	void aCheckBoxFiltersTheContactsAndTheOtherFacetsCountThem()
	{
		long spaniards = count(contact -> "ES".equals(contact.getCountry()));
		List<FacetValue> countries = Facet.COUNTRY.values(page.getFilter(), Locale.ENGLISH);

		check(Facet.COUNTRY, "Spain", true);

		assertEquals(Set.of("ES"), page.getFilter().get(Facet.COUNTRY));
		assertEquals(spaniards, table.getItemCount());
		tester.assertContains(spaniards + " of 2,500 contacts");
		tester.assertContains("Country \\(1\\)");
		// faceted: the countries are counted as before, the professions in Spain only
		assertEquals(countries, Facet.COUNTRY.values(page.getFilter(), Locale.ENGLISH));
		assertEquals(spaniards, Facet.PROFESSION.values(page.getFilter(), Locale.ENGLISH)
			.stream().mapToInt(FacetValue::count).sum());

		check(Facet.COUNTRY, "Spain", false);

		assertTrue(page.getFilter().isEmpty());
		assertEquals(ContactsDatabase.SIZE, table.getItemCount());
	}

	@Test
	void theFindBarPicksAnyValueAsACheckedBoxAndLeavesItOut()
	{
		@SuppressWarnings("unchecked")
		FindAutocomplete<FacetValue> years = find(FindAutocomplete.class,
			search -> facetOf(search) == Facet.BIRTH_YEAR);
		List<FacetValue> found = years.getProvider().search("198", 20);
		assertEquals(10, found.size());
		assertTrue(found.stream().allMatch(value -> value.label().startsWith("198")));

		pick(years, "1980");
		pick(years, "1981");

		assertEquals(Set.of("1980", "1981"), page.getFilter().get(Facet.BIRTH_YEAR));
		assertEquals(count(contact -> contact.getBirthYear() == 1980 ||
			contact.getBirthYear() == 1981), table.getItemCount());
		// picked: checked boxes below the bar, and no longer suggested
		assertTrue(years.getProvider().search("198", 20).stream()
			.noneMatch(value -> value.id().equals("1980") || value.id().equals("1981")));
		AjaxCheckBox box = find(AjaxCheckBox.class, candidate ->
			facetOf(candidate) == Facet.BIRTH_YEAR && "1981".equals(
				candidate.getParent().get("label").getDefaultModelObjectAsString()));
		assertEquals(Boolean.TRUE, box.getModelObject());
		// the other facets are counted again; the bar is left alone while the user is in it
		tester.assertComponentOnAjaxResponse(find(Component.class,
			component -> "summary".equals(component.getId())));
		assertFalse(tester.getLastResponseAsString().contains(years.getMarkupId() + "\""),
			"the find bar is not rendered again while the user is in it");
	}

	@Test
	void theEraserOfAFacetAndTheChipsAndClearAllDeselect()
	{
		check(Facet.COUNTRY, "Spain", true);
		check(Facet.PROFESSION, null, true);
		check(Facet.PROFESSION, null, true);
		assertEquals(2, page.getFilter().get(Facet.PROFESSION).size());

		AjaxActionButton eraser = find(AjaxActionButton.class,
			button -> facetOf(button) == Facet.PROFESSION && button.isVisibleInHierarchy());
		tester.clickLink(eraser);

		assertTrue(page.getFilter().get(Facet.PROFESSION).isEmpty());
		assertEquals(Set.of("ES"), page.getFilter().get(Facet.COUNTRY));

		@SuppressWarnings("rawtypes")
		AjaxLink remove = find(AjaxLink.class, link -> "remove".equals(link.getId()));
		tester.clickLink(remove);

		assertTrue(page.getFilter().isEmpty());

		check(Facet.COUNTRY, "Spain", true);
		check(Facet.BIRTH_YEAR, null, true);
		tester.clickLink(find(AjaxActionButton.class, button -> "clearAll".equals(button.getId())));

		assertTrue(page.getFilter().isEmpty());
		assertEquals(ContactsDatabase.SIZE, table.getItemCount());
	}

	@Test
	void theSearchOfTheNavigationFindsNamesAndEmails()
	{
		@SuppressWarnings("rawtypes")
		TextField text = find(TextField.class, field -> "text".equals(field.getId()));
		tester.getRequest().getPostParameters().setParameterValue(text.getInputName(), "lopez");
		tester.executeAjaxEvent(text, "input");

		long lopez = count(contact -> contact.getLastName().equals("López"));
		assertTrue(lopez > 0);
		assertEquals(lopez, table.getItemCount());
	}

	@Test
	void writesAContactAsAVCard()
	{
		Contact contact = ContactsDatabase.current().get(1);

		String card = VCard.of(contact);

		assertTrue(card.startsWith("BEGIN:VCARD\r\nVERSION:4.0\r\n"), card);
		assertTrue(card.contains("FN:" + contact.getName() + "\r\n"), card);
		assertTrue(card.contains("EMAIL:" + contact.getEmail() + "\r\n"), card);
		assertTrue(card.contains("BDAY:" + contact.getBirthDate().toString().replace("-", "")),
			card);
		assertTrue(card.endsWith("END:VCARD\r\n"), card);
	}

	@Test
	void anAddedContactIsTheSessionsOwnAndCounted()
	{
		// the panel adds its button after the page's toolbar actions
		List<Component> buttons = new ArrayList<>();
		((MarkupContainer)table.get("topNavigation")).visitChildren(Component.class,
			(child, visit) -> {
				if ("button".equals(child.getId()) &&
					"IconToolbarButton".equals(child.getParent().getClass().getSimpleName()))
				{
					buttons.add(child);
				}
			});
		executeAction(BaseDynamicDataTable.TOOLBAR_ACTION + ":" +
			buttons.get(buttons.size() - 1).getMarkupId(), null);
		assertTrue(dialog().isOpen());
		FormTester form = tester.newFormTester(FORM);
		form.setValue("fields:firstName", "Zelda");
		form.setValue("fields:lastName", "Zuse");
		form.setValue("fields:email", "zelda.zuse@example.com");
		form.setValue("fields:phone", "+49 30 1234");
		form.setValue("fields:country", "DE");
		form.setValue("fields:city", "Berlin");
		form.setValue("fields:birthDate", "1990-05-17");
		form.setValue("fields:profession", Profession.PILOT.name());
		tester.executeAjaxEvent(FORM + ":save", "click");

		assertFalse(dialog().isOpen());
		assertEquals(ContactsDatabase.SIZE + 1, ContactsDatabase.current().size());
		assertEquals(ContactsDatabase.SIZE + 1, table.getItemCount());
		tester.assertContains("2,501 of 2,501 contacts");
		tester.assertContains(Pattern.quote("Saved: Zelda Zuse."));
		Contact added = ContactsDatabase.current().all().get(ContactsDatabase.SIZE);
		assertEquals(LocalDate.of(1990, 5, 17), added.getBirthDate());
		assertEquals(Profession.PILOT, added.getProfession());
		assertEquals(ContactsDatabase.SIZE, shared().size(), "other sessions do not see it");
	}

	@Test
	void anEditedContactIsSavedInTheSessionsCopy()
	{
		executeAction("edit", "1");
		assertTrue(dialog().isOpen());
		tester.assertComponent(FORM + ":fields", ContactFieldsPanel.class);

		FormTester form = tester.newFormTester(FORM);
		form.setValue("fields:city", "Gijón");
		tester.executeAjaxEvent(FORM + ":save", "click");

		assertFalse(dialog().isOpen());
		assertEquals("Gijón", ContactsDatabase.current().get(1).getCity());
		assertEquals(1, ContactsDatabase.current().find(1).version());
		assertFalse("Gijón".equals(shared().get(1).getCity()));
	}

	@Test
	void aWrongEmailOrPhoneKeepsTheDialogOpen()
	{
		executeAction("edit", "1");

		FormTester form = tester.newFormTester(FORM);
		form.setValue("fields:email", "nobody");
		form.setValue("fields:phone", "javascript:alert(1)");
		tester.executeAjaxEvent(FORM + ":save", "click");

		assertTrue(dialog().isOpen());
		assertEquals(0, ContactsDatabase.current().find(1).version());
	}

	@Test
	void aContactChangedWhileItWasEditedIsNotSaved()
	{
		executeAction("edit", "1");
		ContactsDatabase own = ContactsDatabase.own();
		Versioned<Contact> read = own.find(1);
		Contact changed = new Contact(read.record());
		changed.setCity("Oviedo");
		assertTrue(own.update(changed, read.version()));

		FormTester form = tester.newFormTester(FORM);
		form.setValue("fields:city", "Gijón");
		tester.executeAjaxEvent(FORM + ":save", "click");

		assertTrue(dialog().isOpen());
		tester.assertContains("Someone changed or deleted this record");
		assertEquals("Oviedo", own.get(1).getCity());
	}

	@Test
	void aDeletedContactLeavesTheTableAndTheCounts()
	{
		executeAction("delete", "2");
		assertTrue(dialog().isOpen());
		String name = ContactsDatabase.current().get(2).getName();
		tester.assertContains(Pattern.quote("Delete " + name + "?"));

		tester.clickLink(CONFIRM);

		assertFalse(dialog().isOpen());
		assertEquals(null, ContactsDatabase.current().get(2));
		assertEquals(ContactsDatabase.SIZE - 1, table.getItemCount());
		tester.assertContains("2,499 of 2,499 contacts");
		assertEquals(ContactsDatabase.SIZE, shared().size());
	}

	@Test
	void aContactChangedWhileTheDeleteAskedIsKept()
	{
		executeAction("delete", "2");
		ContactsDatabase own = ContactsDatabase.own();
		assertTrue(own.update(new Contact(own.get(2)), own.find(2).version()));

		tester.clickLink(CONFIRM);

		assertFalse(dialog().isOpen());
		assertTrue(own.get(2) != null);
	}

	@Test
	void anUnknownOrMalformedIdIsRefused()
	{
		executeAction("edit", "999999");
		assertFalse(dialog().isOpen());
		tester.assertContains("no longer");

		executeAction("delete", "x1");
		assertFalse(dialog().isOpen());
		assertEquals(ContactsDatabase.SIZE, ContactsDatabase.current().size());
	}

	private Modal dialog()
	{
		return (Modal)tester.getComponentFromLastRenderedPage("dialog");
	}

	private static ContactsDatabase shared()
	{
		return ContactsDatabase.shared();
	}

	private void executeAction(String action, String key)
	{
		tester.getRequest().getPostParameters().setParameterValue("action", action);
		tester.getRequest().getPostParameters().setParameterValue("key", key);
		tester.executeBehavior(table.getBehaviors(AbstractDefaultAjaxBehavior.class)
			.stream()
			.filter(behavior -> behavior.getClass().getSimpleName().equals("ActionBehavior"))
			.findFirst()
			.orElseThrow());
	}

	/**
	 * Checks or unchecks the check box of a value of the facet, the first one not checked if no
	 * label is given.
	 */
	private void check(Facet facet, String label, boolean checked)
	{
		AjaxCheckBox box = find(AjaxCheckBox.class, candidate -> facetOf(candidate) == facet &&
			(label != null ? label.equals(candidate.getParent().get("label")
				.getDefaultModelObjectAsString()) : Boolean.FALSE.equals(candidate.getModelObject())));
		tester.getRequest().getPostParameters().setParameterValue(box.getInputName(),
			checked ? "true" : "false");
		tester.executeAjaxEvent(box, "click");
	}

	private void pick(FindAutocomplete<?> search, String id)
	{
		tester.getRequest().getPostParameters().setParameterValue(search.getInputName(),
			"[\"" + id + "\"]");
		tester.executeAjaxEvent(search, "change");
	}

	private static Facet facetOf(Component component)
	{
		FacetPanel panel = component.findParent(FacetPanel.class);
		return panel != null ? panel.getFacet() : null;
	}

	private static long count(Predicate<Contact> predicate)
	{
		return ContactsDatabase.current().all().stream().filter(predicate).count();
	}

	@SuppressWarnings("unchecked")
	private <C extends Component> C find(Class<? super C> type,
		Predicate<C> predicate)
	{
		Component found = tester.getLastRenderedPage().visitChildren(Component.class,
			(component, visit) -> {
				if (type.isInstance(component) && predicate.test((C)component))
				{
					visit.stop(component);
				}
			});
		if (found == null)
		{
			throw new AssertionError("no " + type.getSimpleName() + " found");
		}
		return (C)found;
	}
}
