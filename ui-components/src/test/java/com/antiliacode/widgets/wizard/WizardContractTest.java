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
package com.antiliacode.widgets.wizard;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.Component;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;

class WizardContractTest extends WicketTestCase
{
	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		ContractFixtures.checkStates(tester, "wizard", Set.of(), pages(), Locale.ENGLISH, "class");
	}

	@Test
	void writesADivInAForm()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		tester.getSession().setLocale(Locale.ENGLISH);
		Wizard<String> wizard = wizard(true, each -> {
		});
		FixturePage page = new FixturePage(
			"<form wicket:id=\"outer\"><div wicket:id=\"wizard\"></div></form>");
		page.add(new Form<Void>("outer").add(wizard));
		tester.startPage(page);
		wizard.next(null);
		tester.startPage(page);
		Element root = root(ContractFixtures.parse(
			ContractFixtures.rendered(tester.getLastResponseAsString())));
		assertEquals(List.of(), ContractFixtures.check(ContractFixtures.contract("wizard"),
			ContractFixtures.fixture("wizard", "nested.html"), ContractFixtures.markup(root),
			"nested"));
	}

	/** @return the wizard's element, the first having its class */
	private static Element root(Element element)
	{
		NodeList all = element.getElementsByTagName("*");
		for (int i = 0; i < all.getLength(); i++)
		{
			Element each = (Element)all.item(i);
			if (Arrays.asList(each.getAttribute("class").split(" ")).contains("antilia-wizard"))
			{
				return each;
			}
		}
		throw new AssertionError("no wizard");
	}

	private Map<String, Supplier<? extends WebPage>> pages()
	{
		Map<String, Supplier<? extends WebPage>> pages = new HashMap<>();
		pages.put("first.html", () -> page(true, 0, wizard -> {
		}));
		pages.put("middle.html", () -> page(true, 1, wizard -> {
		}));
		pages.put("last.html", () -> page(true, 2, wizard -> {
		}));
		pages.put("full-first.html", () -> page(false, 0, wizard -> {
		}));
		pages.put("full-middle.html", () -> page(false, 1, wizard -> {
		}));
		pages.put("full-last.html", () -> page(false, 2, wizard -> {
		}));
		pages.put("top.html",
			() -> page(true, 1, wizard -> wizard.setButtonsPosition(WizardButtonsPosition.TOP)));
		pages.put("trail-in-title.html", () -> page(true, 1,
			wizard -> wizard.setBreadcrumbPosition(WizardBreadcrumbPosition.IN_TITLE)));
		pages.put("trail-below.html", () -> page(true, 1,
			wizard -> wizard.setBreadcrumbPosition(WizardBreadcrumbPosition.BELOW_TITLE)));
		return pages;
	}

	/** @return a page with a wizard on its step of the index */
	private WebPage page(boolean plain, int step, Consumer<Wizard<String>> setUp)
	{
		Wizard<String> wizard = wizard(plain, setUp);
		FixturePage page = new FixturePage("<div wicket:id=\"wizard\"></div>");
		page.add(wizard);
		tester.startPage(page);
		for (int i = 0; i < step; i++)
		{
			wizard.next(null);
		}
		return page;
	}

	/**
	 * @return a wizard of three steps, plain with no trail, Cancel, First, Last nor icons, as the
	 *         contract's required states
	 */
	private static Wizard<String> wizard(boolean plain, Consumer<Wizard<String>> setUp)
	{
		Step review = new Step("Review", "All is ready.", null, plain);
		Step plan = new Step("Plan", "What you take.", review, plain);
		Wizard<String> wizard = new Wizard<>("wizard", Model.of("plan"),
			new Step("Account", "Who you are.", plan, plain));
		if (plain)
		{
			wizard.setBreadcrumbPosition(WizardBreadcrumbPosition.NONE);
		}
		setUp.accept(wizard);
		return wizard;
	}

	/** A step saying a sentence. */
	private static final class Step implements IWizardStep<String>
	{
		private static final long serialVersionUID = 1L;

		private final String title;

		private final String text;

		private final Step next;

		private final boolean plain;

		private final boolean first;

		Step(String title, String text, Step next, boolean plain)
		{
			this.title = title;
			this.text = text;
			this.next = next;
			this.plain = plain;
			first = "Account".equals(title);
		}

		@Override
		public IModel<String> getTitle(IModel<String> model)
		{
			return Model.of(title);
		}

		@Override
		public Component newBody(String id, IModel<String> model)
		{
			return new Label(id, "<p>" + text + "</p>").setEscapeModelStrings(false);
		}

		@Override
		public IWizardStep<String> getNextStep(IModel<String> model)
		{
			return next;
		}

		@Override
		public boolean hasFirst(IModel<String> model)
		{
			return !plain;
		}

		@Override
		public boolean hasPrevious(IModel<String> model)
		{
			return !plain || !first;
		}

		@Override
		public boolean hasNext(IModel<String> model)
		{
			return !plain || next != null;
		}

		@Override
		public boolean hasLast(IModel<String> model)
		{
			return !plain;
		}

		@Override
		public boolean canCancel(IModel<String> model)
		{
			return !plain;
		}

		@Override
		public List<IWizardButtonFactory<String>> getButtons()
		{
			return plain ? List.of(plain(IWizardButtonFactory.previous()),
				plain(IWizardButtonFactory.next()), plain(IWizardButtonFactory.finish())) :
				IWizardStep.super.getButtons();
		}

		/** @return the button with no icon */
		private static IWizardButtonFactory<String> plain(IWizardButtonFactory<String> factory)
		{
			return (id, wizard) -> ((WizardSubmitButton)factory.createButton(id, wizard))
				.setIcon(null);
		}
	}
}
