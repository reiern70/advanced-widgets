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
package com.antiliacode.widgets.dynamicdatatable;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

import java.util.Arrays;
import java.util.List;

import org.junit.jupiter.api.Test;

import com.github.openjson.JSONObject;

class RowTemplateTest
{
	private static String template(String cell)
	{
		RowTemplate row = RowTemplate.of(Arrays.asList(RowTemplate.cell("c", cell)));
		return row == null ? null : row.template();
	}

	private static String row(String cell, String entry)
	{
		StringBuilder written = new StringBuilder();
		RowTemplate.of(List.of(RowTemplate.cell(null, cell))).writeRow(written, new JSONObject(entry), 1,
			List.of("selected", "chosen"));
		return written.toString();
	}

	@Test
	void writesThePlaceholdersAsFieldsAndAttributesToFill()
	{
		assertEquals("<tr><td class=\"c\" data-dt-field=\"name\"></td></tr>", template("{{name}}"));
		assertEquals("<tr><td class=\"c\">Hi <span data-dt-field=\"a.b\"></span> &amp; <span " +
			"data-dt-field=\"@number\"></span>!</td></tr>", template("Hi {{ a.b }} &amp; {{@number}}!"));
		assertEquals("<tr><td class=\"c\"><a href=\"#\" data-dt-attr-title=\"{{name}} &amp; co\" " +
			"data-dt-field=\"name\"></a></td></tr>", template("<a href='#' title=\"{{name}} &amp; co\">{{name}}</a>"));
		assertEquals("<tr><td class=\"c\"><input type=\"checkbox\" data-dt-checked=\"done\"></td></tr>",
			template("<input type=\"checkbox\" data-dt-checked=\"{{done}}\">"));
		assertEquals("<tr><td class=\"c\"><progress max=\"100\" data-dt-attr-value=\"{{p}}\"><span " +
			"data-dt-field=\"p\"></span>%</progress><svg viewBox=\"0 0 1 1\"><title>T</title><path d=\"M0\"/>" +
			"</svg><!-- {{kept}} --><br></td></tr>", template("<progress max=\"100\" value=\"{{p}}\">{{p}}%" +
			"</progress><svg viewBox=\"0 0 1 1\"><title>T</title><path d=\"M0\"/></svg><!-- {{kept}} --><br>"));
	}

	@Test
	void leavesToTheOldScriptWhatItCannotFillSafely()
	{
		for (String cell : List.of("{{{name}}}", "{{#if a}}x{{/if}}", "<link href=\"{{url}}\">",
			"<span href=\"{{url}}\">x</span>", "<b class=\"a{{c}}\">x</b>", "<b class=\"{{c}} {{d}}\">x</b>",
			"<b class=\"{{c}}\" data-dt-class=\"d\">x</b>", "<template>{{a}}</template>",
			"<template><b title=\"{{a}}\"></b></template>", "<template title=\"{{a}}\"></template>",
			"<span value=\"{{v}}\"></span>", "<span alt=\"{{v}}\"></span>",
			"<div data-dt-checked=\"{{v}}\"></div>", "<b>x</i>", "<b>x", "x</b>", "<script>x</script>",
			"<textarea>{{a}}</textarea>", "a <b", "<b title=\"{{{a}}}\">x</b>"))
		{
			assertNull(template(cell), cell);
		}
	}

	@Test
	void fillsARowAsTheModuleDoes()
	{
		String cell = "<span title=\"{{name}}, {{@number}}\">{{name}}</span> {{n}} {{list.1}} " +
			"{{list.length}} {{name.length}} {{@key}} {{@selected}} {{object}} {{none}}<input type=\"checkbox\" " +
			"class=\"x ant-data-table-select\"><input type=\"checkbox\" data-dt-checked=\"{{flag}}\" checked>" +
			"<meter min=\"-5\" max=\"5\" value=\"{{n}}\"></meter><progress value=\"{{p}}\"></progress>";
		assertEquals("<tr data-key=\"k&lt;\" data-number=\"7\" class=\"odd selected chosen\"><td><span " +
			"data-dt-attr-title=\"{{name}}, {{@number}}\" data-dt-field=\"name\" title=\"&lt;b&gt;, 7\">&lt;b&gt;" +
			"</span> <span data-dt-field=\"n\">-1.5</span> <span data-dt-field=\"list.1\">true</span> <span " +
			"data-dt-field=\"list.length\">2</span> <span data-dt-field=\"name.length\"></span> <span " +
			"data-dt-field=\"@key\">k&lt;</span> <span data-dt-field=\"@selected\">true</span> <span " +
			"data-dt-field=\"object\"></span> <span data-dt-field=\"none\"></span><input type=\"checkbox\" " +
			"class=\"x ant-data-table-select\" checked=\"\"><input type=\"checkbox\" data-dt-checked=\"flag\">" +
			"<meter min=\"-5\" max=\"5\" data-dt-attr-value=\"{{n}}\" value=\"-1.5\"></meter><progress " +
			"data-dt-attr-value=\"{{p}}\"></progress></td></tr>",
			row(cell, "{\"key\":\"k<\",\"number\":7,\"selected\":true,\"data\":{\"name\":\"<b>\",\"n\":-1.5," +
				"\"list\":[1,true],\"object\":{},\"flag\":\"true\",\"p\":2}}"));
	}

	@Test
	void writesAClassLinksAndTheClipboardsTextToFillAndATemplateAsItIs()
	{
		assertEquals("<tr><td class=\"c\"><a class=\"mail x\" data-dt-class=\"status\" data-dt-attr-href=" +
			"\"mailto:{{email}}\" data-dt-attr-data-antilia-copy=\"{{phone}}\">@<template><b title=\"t\">" +
			"<i data-dt-field=\"x\"></i></b></template></a><area data-dt-class=\"@key\" " +
			"data-dt-attr-href=\"{{page}}\"></td></tr>", template("<a class=\" mail {{ status }}  x\" " +
			"href=\"mailto:{{email}}\" data-antilia-copy=\"{{phone}}\">@<template><b title=\"t\">" +
			"<i data-dt-field=\"x\"></i></b></template></a><area class=\"{{@key}}\" href=\"{{page}}\">"));
	}

	@Test
	void fillsAClassLinksAndTheClipboardsTextButNothingInATemplate()
	{
		String cell = "<a class=\"m {{tag}}\" href=\"mailto:{{email}}\" data-antilia-copy=\"Call {{phone}}\">" +
			"<template><i data-dt-field=\"tag\" data-dt-action=\"h\"></i></template></a><a href=\"{{page}}\" " +
			"class=\"{{bad}}\">p</a><a href=\"/x\" class=\"{{none}}\">x</a>";
		assertEquals("<tr data-key=\"1\" class=\"odd\"><td><a class=\"m vip\" data-dt-class=\"tag\" " +
			"data-dt-attr-href=\"mailto:{{email}}\" data-dt-attr-data-antilia-copy=\"Call {{phone}}\" " +
			"href=\"mailto:a@b.c\" data-antilia-copy=\"Call 555 &lt;1&gt;\"><template><i data-dt-field=\"tag\" " +
			"data-dt-action=\"h\"></i></template></a><a data-dt-attr-href=\"{{page}}\" data-dt-class=\"bad\">p</a>" +
			"<a href=\"/x\" data-dt-class=\"none\">x</a></td></tr>",
			row(cell, "{\"key\":\"1\",\"data\":{\"tag\":\"vip\",\"email\":\"a@b.c\",\"phone\":\"555 <1>\"," +
				"\"page\":\"javascript:alert(1)\",\"bad\":\"a b\"},\"hiddenActions\":[\"h\"]}"));
	}

	@Test
	void keepsALinkOnlyAsMailtoTelOrRelativeToThePage()
	{
		for (String kept : List.of("mailto:a@b.c", "MAILTO:a", " tel:+1 555", "/people/1?a=b#c", "people/1",
			"?a=b", "#top", "1:2", "/\u2028/x"))
		{
			assertEquals(true, RowTemplate.isLink(kept), kept);
		}
		for (String dropped : List.of("", " ", "javascript:alert(1)", " JavaScript:x", "java\tscript:x",
			"\u0000javascript:x", "data:text/html,x", "https://elsewhere.example/x", "http://localhost/x",
			"//elsewhere.example/x", "/\\elsewhere.example", "\\\\elsewhere.example", "/\t/elsewhere.example",
			"\n//elsewhere.example"))
		{
			assertEquals(false, RowTemplate.isLink(dropped), dropped);
		}
	}

	@Test
	void restrictsTheActionsOfARow()
	{
		String cell = "<button type=\"button\" data-dt-action=\"a\" class=\"b  b\">A</button><a data-dt-action=\"h\">" +
			"H</a><a data-dt-action=\"t\" data-dt-unavailable=\"text\"><b>T</b></a><a data-dt-action=\"e\" title=\"E\">E</a>";
		assertEquals("<tr data-key=\"1\" class=\"odd\"><td><button type=\"button\" data-dt-action=\"a\" " +
			"class=\"b ant-data-table-action-disabled\" aria-disabled=\"true\" title=\"Busy\" aria-description=\"Busy\">" +
			"A</button><b>T</b><a data-dt-action=\"e\" title=\"E\" aria-disabled=\"true\" " +
			"class=\"ant-data-table-action-disabled\">E</a></td></tr>",
			row(cell, "{\"key\":\"1\",\"data\":{},\"hiddenActions\":[\"h\",\"t\"],\"disabledActions\":" +
				"{\"a\":\"Busy\",\"e\":\"\"}}"));
	}

	@Test
	void writesNumbersAndCutsTextsAsJavaScriptDoes()
	{
		assertEquals("0", RowTemplate.jsNumber(-0.0));
		assertEquals("1", RowTemplate.jsNumber(1.0));
		assertEquals("-2.5", RowTemplate.jsNumber(-2.5));
		assertEquals("100", RowTemplate.jsNumber(100));
		assertEquals("0.000001", RowTemplate.jsNumber(1e-6));
		assertEquals("1e-7", RowTemplate.jsNumber(1e-7));
		assertEquals("1.5e-7", RowTemplate.jsNumber(1.5e-7));
		assertEquals("123456789012345680000", RowTemplate.jsNumber(123456789012345678901.0));
		assertEquals("1e+21", RowTemplate.jsNumber(1e21));
		assertEquals("1.2345e+22", RowTemplate.jsNumber(1.2345e22));
		assertEquals("0.1", RowTemplate.jsNumber(0.1));
		assertEquals("9007199254740992", RowTemplate.textOf(9007199254740993L));
		assertEquals("", RowTemplate.textOf(Double.NaN));
		String long1 = "é".repeat(RowTemplate.TEXT_MOST + 3);
		assertEquals("é".repeat(RowTemplate.TEXT_MOST), RowTemplate.cut(long1));
		String astral = "😀".repeat(RowTemplate.TEXT_MOST);
		assertEquals(astral, RowTemplate.cut(astral));
		assertEquals("😀".repeat(RowTemplate.TEXT_MOST), RowTemplate.cut(astral + "x"));
	}
}
