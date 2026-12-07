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
package com.antiliacode.widgets.clipboard;

import static com.antiliacode.widgets.ContractFixtures.checkAttributes;
import static com.antiliacode.widgets.ContractFixtures.checkInline;
import static com.antiliacode.widgets.ContractFixtures.compare;
import static com.antiliacode.widgets.ContractFixtures.parse;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Supplier;

import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.github.openjson.JSONObject;

/**
 * The markup ClipboardCopyBehavior writes is that of the clipboard's contract in
 * {@code @antilia/rendered}: each state the server writes is rendered and compared with the
 * contract's fixtures.
 */
class ClipboardContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("copied");

	/** The markup and the behavior of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"idle.html", () -> new TestPage(
			"<button type=\"button\" wicket:id=\"copy\">Copy</button>",
			new ClipboardCopyBehavior(Model.of("A-1 \"<&>'"))),
		"idle-dblclick.html", () -> new TestPage("<span wicket:id=\"copy\"><b>The order</b></span>",
			new ClipboardCopyBehavior(Model.of("A-1"))
				.setTrigger(ClipboardCopyBehavior.Trigger.DOUBLE_CLICK)),
		"no-script.html", () -> new TestPage(
			"<button type=\"button\" wicket:id=\"copy\">Copy</button>",
			new ClipboardCopyBehavior(Model.of("A-1 \"<&>'"))));

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "clipboard", BROWSER, PAGES, Locale.ENGLISH);
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		JSONObject contract = ContractFixtures.contract("clipboard");
		String idle = ContractFixtures.fixture("clipboard", "idle.html");
		Element expected = parse(idle);

		List<String> problems = new ArrayList<>();
		Element broken = parse(idle.replace("<button", "<button style=\"color: red\" " +
			"data-antilia-copy-on=\"click\" data-antilia-options=\"{}\" onclick=\"x()\""));
		compare(expected, broken, "idle", problems);
		problems.addAll(checkInline(broken));
		problems.addAll(checkAttributes(contract, broken));
		assertEquals(List.of(
			"idle: button has the attributes [data-antilia-copied, data-antilia-copy, " +
				"data-antilia-copy-on, data-antilia-host-class, data-antilia-options, onclick, " +
				"style, type], not [data-antilia-copied, data-antilia-copy, " +
				"data-antilia-host-class, type]",
			"button has the handler onclick", "button has an inline style",
			"button has data-antilia-copy-on=\"click\", not one of [dblclick]",
			"button has data-antilia-options, which the contract does not name"), problems);

		problems.clear();
		compare(expected, parse(idle.replace("class=\"antilia-clipboard-status\"",
			"class=\"x antilia-clipboard-status\"").replace("Copy<template>", "Copy!<template>")),
			"idle", problems);
		assertEquals(List.of("idle: button says \"Copy!\", not \"Copy\"",
			"idle: span has the classes [antilia-clipboard-status, x], " +
				"not [antilia-clipboard-status]"),
			problems);

		problems.clear();
		Element scripted = parse(idle.replace("</template>",
			"<script>x()</script><a href=\"javascript:x()\">x</a></template>"));
		compare(expected, scripted, "idle", problems);
		problems.addAll(checkInline(scripted));
		assertEquals(List.of("idle: template has 4 children, not 2", "<script> in the markup",
			"a has a script in href"), problems);
	}

	/** A page of one element with the behavior. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(String markup, ClipboardCopyBehavior behavior)
		{
			super(markup);
			add(new WebMarkupContainer("copy").add(behavior));
		}
	}
}
