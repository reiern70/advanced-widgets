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
import static com.antiliacode.widgets.ContractFixtures.compare;
import static com.antiliacode.widgets.ContractFixtures.parse;
import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.ArrayList;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.github.openjson.JSONObject;

/**
 * ContractFixtures compares markup as a browser takes it: a boolean attribute's {@code ""} and its
 * name alike, white space folded, void elements without end tags, the ids Wicket generates followed
 * where the markup refers to them, and the attributes the contract allows but does not need left
 * aside where the fixture has none.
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
}
