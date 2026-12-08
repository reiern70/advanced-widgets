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
package com.antiliacode.widgets;

import static com.antiliacode.widgets.ContractFixtures.check;
import static com.antiliacode.widgets.ContractFixtures.checkAttributes;
import static com.antiliacode.widgets.ContractFixtures.compare;
import static com.antiliacode.widgets.ContractFixtures.markup;
import static com.antiliacode.widgets.ContractFixtures.parse;
import static com.antiliacode.widgets.ContractFixtures.root;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;

import com.github.openjson.JSONObject;

/**
 * ContractFixtures compares markup as a browser takes it: a boolean attribute's {@code ""} and its
 * name alike, white space folded, void elements without end tags, the ids Wicket generates followed
 * where the markup refers to them, and the attributes the contract allows but does not need left
 * aside where the fixture has none, as are the parts it allows hidden, written hidden, where the
 * fixture has none; and takes the URLs of a server's events, and the values of an attribute's
 * pattern.
 */
class ContractFixturesTest
{
	private static List<String> problems(String expected, String written)
	{
		List<String> problems = new ArrayList<>();
		compare(parse(expected), parse(written), "x", problems);
		return problems;
	}

	@Test
	void takesABooleanAttributesNameAsEmpty()
	{
		assertEquals(List.of(), problems(
			"<select multiple=\"\" disabled=\"\"><option selected=\"\">A</option></select>",
			"<select multiple=\"multiple\" disabled=\"DISABLED\">" +
				"<option selected=\"selected\">A</option></select>"));
		assertEquals(List.of("x: option has the selected yes, not "),
			problems("<option selected=\"\">A</option>", "<option selected=\"yes\">A</option>"));
		assertEquals(List.of("x: option has the value value, not "),
			problems("<option value=\"\">A</option>", "<option value=\"value\">A</option>"));
	}

	@Test
	void foldsWhiteSpace()
	{
		assertEquals(List.of(), problems("<select><option>A  b</option><option>C</option></select>",
			"<select>\n<option>\n A b\t</option>\n<option>C</option>\n</select>"));
		assertEquals(List.of("x: span says \"Ab\", not \"A b\""),
			problems("<span>A b</span>", "<span>Ab</span>"));
		assertEquals(List.of("x: span says \"A b\", not \"A b\""),
			problems("<span>A b</span>", "<span>A b</span>"));
	}

	@Test
	void followsTheIdsWicketGenerates()
	{
		assertEquals(List.of(), problems(
			"<div id=\"a\"><button aria-controls=\"a-list\" aria-describedby=\"help a-list\">" +
				"</button><ul id=\"a-list\"></ul></div>",
			"<div id=\"x1\"><button aria-controls=\"x1-list\" aria-describedby=\"help x1-list\">" +
				"</button><ul id=\"x1-list\"></ul></div>"));
		assertEquals(List.of("x: button has the aria-controls a-toggle, not a-list"),
			problems("<div><button id=\"a-toggle\" aria-controls=\"a-list\"></button>" +
				"<ul id=\"a-list\"></ul></div>",
				"<div><button id=\"x1-toggle\" aria-controls=\"x1-toggle\"></button>" +
				"<ul id=\"x1-list\"></ul></div>"));
	}

	@Test
	void readsVoidElementsWithoutEndTags()
	{
		assertEquals(List.of(), problems("<p><input type=\"search\" placeholder=\"a > b\"><br></p>",
			"<p><input type=\"search\" placeholder=\"a > b\"/><br /></p>"));
	}

	@Test
	void leavesAsideTheAttributesTheContractAllowsButDoesNotNeed()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"selector\": \":scope > select.n\", " +
			"\"attributes\": {\"size\": {\"required\": false}, \"name\": {\"required\": true}}}]}");
		assertEquals(List.of(), check(contract, "<select class=\"n\" name=\"a\"></select>",
			"<select class=\"n\" name=\"a\" size=\"6\"></select>", "x"));
		assertEquals(List.of("x: select has the size 6, not 4"), check(contract,
			"<select class=\"n\" name=\"a\" size=\"4\"></select>",
			"<select class=\"n\" name=\"a\" size=\"6\"></select>", "x"));
		assertEquals(List.of("x: select has the attributes [class, size], not [class]"),
			check(contract, "<select class=\"m\"></select>",
				"<select class=\"m\" size=\"6\"></select>", "x"));
		assertEquals(List.of("x: select has the attributes [class, size], not [class]"),
			problems("<select class=\"n\"></select>", "<select class=\"n\" size=\"6\"></select>"));
	}

	@Test
	void takesAnyTagAPartListsAndNoOther()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"selector\": \"[data-m]\", " +
			"\"classes\": [\"m\"], \"tags\": [\"nav\", \"div\"]}]}");
		String fixture = "<nav class=\"m\" data-m=\"\"><ul></ul></nav>";

		assertEquals(List.of(), check(contract, fixture, "<div class=\"m\" data-m=\"\"><ul></ul></div>",
			"x"));
		assertEquals(List.of("x: span, not nav"), check(contract, fixture,
			"<span class=\"m\" data-m=\"\"><ul></ul></span>", "x"));
		assertEquals(List.of("x: ol, not ul"), check(contract, fixture,
			"<div class=\"m\" data-m=\"\"><ol></ol></div>", "x"));
		assertEquals(List.of("x: div, not nav"), check(contract, fixture,
			"<div class=\"n\" data-m=\"\"><ul></ul></div>", "x"));
		assertEquals(List.of("x: div, not nav"), problems(fixture,
			"<div class=\"m\" data-m=\"\"><ul></ul></div>"));
	}

	@Test
	void takesTheUrlsOfTheContractsEventsAsideAndRefusesOthers()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"name\": \"root\", \"attributes\": " +
			"{\"data-antilia-tabs\": {\"required\": true}}}], " +
			"\"events\": [{\"name\": \"select\", \"part\": \"root\", \"fields\": []}]}");
		String fixture = "<div data-antilia-tabs=\"\"></div>";
		String written = "<div data-antilia-tabs=\"\" data-antilia-on-select=\"./x?1-1.0-\"></div>";

		assertEquals(List.of(), problems(fixture, written));
		assertEquals(List.of(), checkAttributes(contract, parse(written)));
		assertEquals(List.of("div has data-antilia-on-close, which the contract does not name"),
			checkAttributes(contract, parse("<div data-antilia-on-close=\"./x\"></div>")));
		assertEquals(List.of("x: div has the attributes [data-antilia-tabs, title], not " +
			"[data-antilia-tabs]"), problems(fixture, written.replace("<div", "<div title=\"t\"")));
	}

	@Test
	void takesTheValuesOfAnAttributesPattern()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"name\": \"root\", \"attributes\": " +
			"{\"data-antilia-kind\": {\"required\": true, \"values\": [\"x\"], " +
			"\"pattern\": \"^[a-z]+$\"}, \"data-antilia-any\": {\"required\": false}}}]}");

		assertEquals(List.of(), checkAttributes(contract,
			parse("<div data-antilia-kind=\"note\" data-antilia-any=\"Any 1\"></div>")));
		assertEquals(List.of(), checkAttributes(contract, parse("<div data-antilia-kind=\"x\"></div>")));
		assertEquals(List.of("div has data-antilia-kind=\"Note 2\", not one of [x, /^[a-z]+$/]"),
			checkAttributes(contract, parse("<div data-antilia-kind=\"Note 2\"></div>")));
	}

	@Test
	void takesTheValuesOfAnAttributeInEveryPart()
	{
		JSONObject contract = new JSONObject("{\"parts\": [" +
			"{\"name\": \"a\", \"attributes\": {\"data-antilia-x\": {\"required\": true, " +
			"\"values\": [\"a\"]}, \"data-antilia-y\": {\"required\": true, \"values\": [\"a\"]}}}, " +
			"{\"name\": \"b\", \"attributes\": {\"data-antilia-x\": {\"required\": true, " +
			"\"values\": [\"b\"]}, \"data-antilia-y\": {\"required\": true}}}]}");

		assertEquals(List.of(), checkAttributes(contract, parse(
			"<div data-antilia-x=\"a\" data-antilia-y=\"z\"><i data-antilia-x=\"b\"></i></div>")));
		assertEquals(List.of("i has data-antilia-x=\"c\", not one of [a, b]"),
			checkAttributes(contract, parse("<i data-antilia-x=\"c\"></i>")));
	}

	@Test
	void leavesAsideAHiddenPartTheContractAllowsHiddenWhereTheFixtureHasNone()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"selector\": \":scope > p.o\", " +
			"\"attributes\": {\"hidden\": {\"required\": false}}}]}");
		String fixture = "<div><i id=\"a\"></i><b aria-controls=\"a\"></b></div>";

		assertEquals(List.of(), check(contract, fixture,
			"<div><p class=\"o\" hidden=\"\"></p><i id=\"w\"></i><b aria-controls=\"w\"></b>" +
				"<p class=\"o\" hidden></p></div>", "x"));
		assertEquals(List.of(), check(contract,
			"<div><p class=\"o\" hidden=\"\"></p><i></i></div>",
			"<div><p class=\"o\" hidden=\"\"></p><i></i></div>", "x"));
		assertEquals(List.of("x: div has 3 children, not 2"), check(contract, fixture,
			"<div><p class=\"o\"></p><i id=\"w\"></i><b aria-controls=\"w\"></b></div>", "x"));
		assertEquals(List.of("x: div has 3 children, not 2"), check(contract, fixture,
			"<div><p class=\"q\" hidden=\"\"></p><i id=\"w\"></i><b aria-controls=\"w\"></b>" +
				"</div>", "x"));
	}

	@Test
	void leavesTheElementsOfAnotherWidgetToItsContract()
	{
		JSONObject contract = new JSONObject("{\"parts\": [{\"selector\": \"[data-antilia-x]\", " +
			"\"attributes\": {\"data-antilia-x\": {\"required\": true}}}]}");

		assertEquals(List.of(), checkAttributes(contract, parse("<div data-antilia-x=\"\">" +
			"<div data-antilia-dropdown=\"\"><i data-antilia-y=\"\"></i></div></div>")));
		assertEquals(List.of("i has data-antilia-y, which the contract does not name"),
			checkAttributes(contract, parse("<div data-antilia-x=\"\"><i data-antilia-y=\"\"></i>" +
				"</div>")));
	}

	@Test
	void findsTheElementOfAWidgetInAComponentAndWritesItAgain()
	{
		Element component = parse("<div id=\"c\" wicket:id=\"c\"><wicket:panel>" +
			"<section data-antilia-x=\"1\" title=\"&quot;&lt;&amp;\">A &lt;b&gt; <i>c</i></section>" +
			"</wicket:panel></div>");
		Element widget = root(component, "data-antilia-x");

		assertEquals("section", widget.getTagName());
		assertEquals(component, root(component, "id"));
		assertEquals("<section data-antilia-x=\"1\" title=\"&quot;&lt;&amp;\">A &lt;b&gt; <i>c</i>" +
			"</section>", markup(widget));
		assertEquals(List.of(), problems(markup(widget), markup(parse(markup(widget)))));
		assertEquals("<p><input type=\"search\"/><br/></p>",
			markup(parse("<p><input type=\"search\"><br></p>")));
		assertThrows(AssertionError.class, () -> root(component, "data-antilia-y"));
	}
}
