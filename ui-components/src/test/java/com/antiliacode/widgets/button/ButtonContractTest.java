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
package com.antiliacode.widgets.button;

import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.link.Link;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.button.ButtonBehavior.Size;
import com.antiliacode.widgets.button.ButtonBehavior.Variant;
import com.antiliacode.widgets.icon.FontAwesomeIcon;
import com.antiliacode.widgets.icon.IIcon;

class ButtonContractTest extends WicketTestCase
{
	private static final IIcon SVG = () -> "<svg viewBox=\"0 0 16 16\" aria-hidden=\"true\" " +
		"focusable=\"false\"><path d=\"M2 2h12v12H2z\"></path></svg>";

	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"text.html", () -> new ButtonPage(Variant.SECONDARY, Size.MEDIUM, null, false, false, true),
		"icon-text.html", () -> new ButtonPage(Variant.PRIMARY, Size.SMALL, SVG, false, false, true),
		"icon-only.html", () -> new ButtonPage(Variant.DANGER, Size.LARGE, SVG, true, false, true),
		"font-icon.html",
		() -> new ButtonPage(Variant.GHOST, Size.MEDIUM, FontAwesomeIcon.GEAR, false, false, true),
		"disabled.html",
		() -> new ButtonPage(Variant.SECONDARY, Size.MEDIUM, null, false, false, false),
		"calling.html", () -> new ButtonPage(Variant.SECONDARY, Size.MEDIUM, null, false, true, true),
		"link.html", () -> new LinkPage(true),
		"disabled-link.html", () -> new LinkPage(false));

	@Test
	void writesEachStateAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "button", Set.of("busy"), PAGES, Locale.ENGLISH);
	}

	@Test
	void bringsTheModuleOnlyToAButtonBusyWhileCalling()
	{
		tester.startPage(PAGES.get("calling.html").get());
		assertTrue(tester.getLastResponseAsString().contains("antilia-button.js"));
		tester.startPage(PAGES.get("text.html").get());
		assertTrue(tester.getLastResponseAsString().contains("antilia-button.js") == false);
	}

	/** A page of one button. */
	public static class ButtonPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		ButtonPage(Variant variant, Size size, IIcon icon, boolean iconOnly, boolean busy,
			boolean enabled)
		{
			super("<button wicket:id=\"b\"></button>");
			add(new AjaxActionButton("b", Model.of("Save <&>"))
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick(AjaxRequestTarget target)
				{
				}
			}.setIcon(icon)
				.setVariant(variant)
				.setSize(size)
				.setIconOnly(iconOnly)
				.setBusyWhileCalling(busy)
				.setEnabled(enabled));
		}
	}

	/** A page of one link drawn as a button. */
	public static class LinkPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		LinkPage(boolean enabled)
		{
			super("<a wicket:id=\"b\">As a link</a>");
			add(new Link<Void>("b")
			{
				private static final long serialVersionUID = 1L;

				@Override
				public void onClick()
				{
				}
			}.add(new ButtonBehavior(Variant.GHOST, Size.SMALL)).setEnabled(enabled));
		}
	}
}
