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
package com.antiliacode.widgets.demo.popover;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.TagTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.DemoCases;
import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.popover.PopoverDesign;
import com.antiliacode.widgets.popover.PopoverPanel;
import com.antiliacode.widgets.popover.PopoverPlacement;
import com.antiliacode.widgets.popover.PopoverVariant;
import com.antiliacode.widgets.theme.Look;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONObject;

/**
 * Checks {@link PopoversPage}: the popovers around the target in the design and the variant chosen,
 * the gallery following the variant, the facts the server renders as their popover opens, the
 * project renamed in a form in a popover, the help on the fields and the rows of the table, and
 * the configuration of the React and Svelte apps.
 */
class PopoversPageTest
{
	private WicketTester tester;

	private PopoversPage page;

	/**
	 * @return the path of a component of a case
	 */
	private static String inCase(String name, String path)
	{
		return "themed:cases:" + DemoCases.pathOf(name) + ":" + path;
	}

	@BeforeEach
	void startPage()
	{
		tester = new WicketTester(new WicketApplication());
		page = tester.startPage(PopoversPage.class);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	/** What the last response opens a popover panel with, pointing at a component. */
	private record Shown(TagTester host, TagTester bubble, String title, String text)
	{
		String placement()
		{
			String placement = host.getAttribute("data-placement");
			return placement == null ? "bottom-center" : placement;
		}

		boolean is(String part)
		{
			return bubble.getAttributeContains("class", "antilia-popover-" + part);
		}
	}

	/** @return the popover panel of the path the last response opens at a component */
	private Shown shown(String panel, String trigger)
	{
		tester.assertComponentOnAjaxResponse(panel);
		String response = tester.getLastResponseAsString();
		String id = tester.getComponentFromLastRenderedPage(panel).getMarkupId();
		int start = response.indexOf("<![CDATA[", response.indexOf("<component id=\"" + id + "\"")) + 9;
		String markup = response.substring(start, response.indexOf("]]>", start));
		TagTester bubble = TagTester.createTagByAttribute(markup, "data-trigger",
			tester.getComponentFromLastRenderedPage(trigger).getMarkupId());
		assertTrue(bubble != null, markup);
		TagTester host = TagTester.createTagByAttribute(markup, "id", id);
		TagTester title = bubble.getChild("class", "antilia-popover-title");
		TagTester body = bubble.getChild("class", "antilia-popover-body");
		return new Shown(host, bubble, title == null ? null : title.getValue(), body.getValue());
	}

	@Test
	void opensAPopoverOnEachSideInTheDesignAndTheVariantChosen()
	{
		tester.assertContains("antilia-popover.*\\.js");
		tester.assertContains("antilia-popover-server.*\\.css");
		tester.assertContains("popovers-demo__place popovers-demo__place--top-left");
		tester.assertContains("popovers-demo__place popovers-demo__place--auto");

		String topLeft = inCase("placementsTitle", "placements:0:button");
		tester.executeAjaxEvent(topLeft, "click");
		Shown shown = shown("popover", topLeft);
		assertEquals("top-left", shown.placement());
		assertEquals("16rem", shown.host().getAttribute("data-max-width"));
		assertEquals("Top left", shown.title());
		assertTrue(shown.is("card"));
		assertTrue(shown.is("default"));
		assertTrue(shown.text().startsWith("Opened Top left,"), shown.text());

		FormTester form = tester.newFormTester(inCase("placementsTitle", "controls"));
		form.select("design", PopoverDesign.NEON.ordinal());
		tester.executeAjaxEvent(inCase("placementsTitle", "controls:design"), "change");
		form = tester.newFormTester(inCase("placementsTitle", "controls"));
		form.select("variant", PopoverVariant.SUCCESS.ordinal());
		tester.executeAjaxEvent(inCase("placementsTitle", "controls:variant"), "change");
		assertEquals(PopoverDesign.NEON, page.getDesign());
		assertEquals(PopoverVariant.SUCCESS, page.getVariant());
		// the gallery in the variant chosen
		tester.assertContains("antilia-popover antilia-popover-success antilia-popover-comic");

		String auto = inCase("placementsTitle", "placements:" + PopoverPlacement.AUTO.ordinal() +
			":button");
		tester.executeAjaxEvent(auto, "click");
		shown = shown("popover", auto);
		assertEquals("auto", shown.placement());
		assertTrue(shown.is("neon"));
		assertTrue(shown.is("success"));

		// closed as the browser says, which names the opening
		Matcher opening = Pattern.compile("data-antilia-popover=\"(\\d+)\"")
			.matcher(tester.getLastResponseAsString());
		assertTrue(opening.find());
		tester.getRequest().setParameter("opening", opening.group(1));
		tester.executeBehavior(page.get("popover").getBehaviors(AbstractDefaultAjaxBehavior.class)
			.get(0));
		tester.assertComponentOnAjaxResponse("popover");
		assertTrue(!tester.getLastResponseAsString().contains("data-trigger"));
	}

	/** The classes of the glass popover of the gallery, in the default variant and look. */
	private static final String GLASS = "antilia-popover antilia-popover-default " +
		"antilia-popover-glass antilia-look-antilia";

	@Test
	void drawsTheGalleryInTheLookOfTheSession()
	{
		Looks.setSessionLook(Look.BOOTSTRAP);
		tester.startPage(PopoversPage.class);

		String html = tester.getLastResponseAsString();
		TagTester preview = TagTester.createTagByAttribute(html, "class", "antilia-popover " +
			"antilia-popover-default antilia-popover-card antilia-look-bootstrap");
		assertTrue(preview != null);
		assertTrue(html.contains("class=\"antilia-popover-header popover-header\""));
		assertTrue(html.contains("class=\"antilia-popover-body popover-body\""));
		assertTrue(html.contains("class=\"antilia-popover-close btn-close\""));
	}

	@Test
	void opensEachDesignOfTheGallery()
	{
		tester.assertContains(GLASS);
		TagTester preview = TagTester.createTagByAttribute(tester.getLastResponseAsString(), "class",
			GLASS);
		assertEquals("bottom", preview.getAttribute("data-side"));
		assertEquals("center", preview.getAttribute("data-align"));
		String glass = inCase("galleryTitle", "gallery:designs:" + PopoverDesign.GLASS.ordinal() +
			":try");
		tester.executeAjaxEvent(glass, "click");
		Shown shown = shown("popover", glass);
		assertTrue(shown.is("glass"));
		assertEquals("Glass", shown.title());
		assertEquals("bottom-center", shown.placement());
		assertEquals("14rem", shown.host().getAttribute("data-max-width"));

		// the gallery and what it opens where the drop-down says
		FormTester form = tester.newFormTester(inCase("galleryTitle", "galleryControls"));
		form.select("position", PopoversPage.POSITIONS.indexOf(PopoverPlacement.LEFT_TOP));
		tester.executeAjaxEvent(inCase("galleryTitle", "galleryControls:position"), "change");
		assertEquals(PopoverPlacement.LEFT_TOP, page.getPosition());
		preview = TagTester.createTagByAttribute(tester.getLastResponseAsString(), "class",
			GLASS);
		assertEquals("left", preview.getAttribute("data-side"));
		assertEquals("start", preview.getAttribute("data-align"));
		tester.executeAjaxEvent(glass, "click");
		assertEquals("left-top", shown("popover", glass).placement());
		assertEquals(12, PopoversPage.POSITIONS.size());
		assertEquals("end", PopoversPage.alignmentOf(PopoverPlacement.BOTTOM_RIGHT));
		assertEquals("right", PopoversPage.sideOf(PopoverPlacement.RIGHT_CENTER));
	}

	@Test
	void rendersTheFactsAsTheirPopoverOpens()
	{
		assertTrue(!tester.getLastResponseAsString().contains("popovers-demo__facts"));

		tester.executeAjaxEvent(inCase("richTitle", "status"), "click");

		Shown shown = shown("statusPopover", inCase("richTitle", "status"));
		assertEquals("How it is now", shown.title());
		assertEquals("bottom-left", shown.placement());
		assertEquals("24rem", shown.host().getAttribute("data-max-width"));
		assertTrue(shown.text().contains("popovers-demo__facts"), shown.text());
		tester.assertContains("<dt>Java</dt><dd>" + System.getProperty("java.version") + "</dd>");
	}

	@Test
	void renamesTheProjectInAFormInAPopover()
	{
		tester.executeAjaxEvent(inCase("richTitle", "rename"), "click");
		Shown shown = shown("renamePopover", inCase("richTitle", "rename"));
		assertTrue(shown.is("aurora"));
		assertEquals("right-top", shown.placement());
		assertEquals("Rename the project", shown.title());
		assertEquals("Apollo", page.getDraft());
		PopoverPanel popover = (PopoverPanel)page.get("renamePopover");
		String renameForm = "renamePopover:bubble:body:content:renameForm";

		// no name: the form says so, in the popover
		FormTester form = tester.newFormTester(renameForm);
		form.setValue("name", "  ");
		tester.executeAjaxEvent(renameForm + ":save", "click");
		assertEquals("Apollo", page.getProject());
		tester.assertComponentOnAjaxResponse("renamePopover:bubble:body:content");
		tester.assertContains("Give the project a name.");
		assertTrue(popover.isOpen());

		form = tester.newFormTester(renameForm);
		form.setValue("name", " Artemis ");
		tester.executeAjaxEvent(renameForm + ":save", "click");
		assertEquals("Artemis", page.getProject());
		tester.assertComponentOnAjaxResponse(inCase("richTitle", "project"));
		tester.assertComponentOnAjaxResponse(popover);
		assertTrue(!popover.isOpen());

		tester.executeAjaxEvent(inCase("richTitle", "rename"), "click");
		assertTrue(popover.isOpen());
		tester.executeAjaxEvent(renameForm + ":cancel", "click");
		tester.assertComponentOnAjaxResponse(popover);
		assertTrue(!popover.isOpen());
	}

	@Test
	void helpsOnTheFieldsAndTellsMoreOfTheRows()
	{
		String password = inCase("fieldsTitle", "fields:field:1:help");
		TagTester help = TagTester.createTagByAttribute(tester.getLastResponseAsString(), "id",
			tester.getComponentFromLastRenderedPage(inCase("fieldsTitle", "fields:field:0:help"))
				.getMarkupId());
		assertEquals("Help on User name", help.getAttribute("aria-label"));
		tester.executeAjaxEvent(password, "click");
		Shown shown = shown("popover", password);
		assertEquals("Password", shown.title());
		assertTrue(shown.is("inverse"));
		assertTrue(shown.is("default"));
		assertEquals("right-center", shown.placement());
		assertEquals(null, shown.host().getAttribute("data-max-width"));

		String japan = inCase("tableTitle", "countries:2:about");
		tester.executeAjaxEvent(japan, "click");
		shown = shown("popover", japan);
		assertEquals("Japan", shown.title());
		assertEquals("In its own language: 日本. ISO codes JP / JPN; it pays in ￥ JPY.",
			shown.text());
		assertTrue(shown.is("callout"));
		assertEquals("left-center", shown.placement());
	}

	@Test
	void givesTheAppsThePlacementsTheDesignsAndTheTexts()
	{
		JSONObject config = new JSONObject(TagTester.createTagByAttribute(
			tester.getLastResponseAsString(), "data-framework-app", "react")
			.getAttribute("data-config"));

		assertEquals(13, config.getJSONArray("placements").length());
		assertEquals("top-left", config.getJSONArray("placements").getString(0));
		assertEquals(9, config.getJSONArray("designs").length());
		assertEquals(5, config.getJSONArray("variants").length());
		assertEquals("card", config.getString("design"));
		assertEquals(12, config.getJSONArray("positions").length());
		assertEquals("bottom-center", config.getString("position"));
		assertEquals("Position", config.getJSONObject("texts").getString("position"));
		assertEquals("Apollo", config.getString("project"));
		JSONObject texts = config.getJSONObject("texts");
		assertEquals("Left bottom", texts.getString("placement.LEFT_BOTTOM"));
		assertEquals("Top center", texts.getString("placement.TOP_CENTER"));
		assertEquals("Neon", texts.getString("design.NEON"));
		assertEquals("Warning", texts.getString("variant.WARNING"));
		assertEquals("Close", texts.getString("close"));
		assertEquals("password", config.getJSONArray("fields").getJSONObject(1).getString("key"));
		assertEquals("Germany", config.getJSONArray("countries").getJSONObject(0)
			.getString("name"));
		assertTrue(config.getJSONObject("icons").getString("rename").contains("<svg"));
	}

	@Test
	void speaksGermanAndSpanish()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		tester.startPage(PopoversPage.class);
		tester.assertContains("Wo es sich öffnet");
		tester.assertContains("Deutschland");

		tester.getSession().setLocale(Locale.of("es"));
		tester.startPage(PopoversPage.class);
		tester.assertContains("Dónde se abre");
		tester.assertContains("Japón");
	}
}
