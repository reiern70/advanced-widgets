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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.function.Supplier;

import javax.xml.parsers.DocumentBuilderFactory;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.markup.IMarkupCacheKeyProvider;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.w3c.dom.Element;
import org.w3c.dom.NamedNodeMap;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * The markup ClipboardCopyBehavior writes is that of the clipboard's contract in
 * {@code @antilia/rendered}: each state the server writes is rendered and compared with the
 * contract's fixtures.
 */
class ClipboardContractTest extends WicketTestCase
{
	/** The contracts of {@code @antilia/rendered}. */
	private static final Path CONTRACTS = Path.of("..", "frontend", "rendered", "contract");

	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("copied");

	/** Wicket's own attributes, left aside: the generated id and, while developing, wicket:id. */
	private static final Set<String> WICKETS = Set.of("id", "wicket:id");

	/** The attributes of URLs, which may not hold a script. */
	private static final Set<String> URLS = Set.of("href", "src", "action", "formaction",
		"xlink:href", "poster", "data");

	/** The markup and the behavior of each fixture the server writes. */
	private static final Map<String, Supplier<WebPage>> PAGES = Map.of(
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
	void writesEachStateAServerWritesAsItsFixtures() throws Exception
	{
		JSONObject contract = new JSONObject(read(CONTRACTS.resolve("clipboard.json")));
		JSONObject states = contract.getJSONObject("states");
		Set<String> covered = new TreeSet<>();
		for (String state : new TreeSet<>(states.keySet()))
		{
			if (BROWSER.contains(state))
			{
				continue;
			}
			JSONArray fixtures = states.getJSONObject(state).getJSONArray("fixtures");
			for (int i = 0; i < fixtures.length(); i++)
			{
				String name = fixtures.getString(i);
				assertTrue(PAGES.containsKey(name), "the contract's fixture " + name + " of " +
					state + " is not rendered");
				tester.getSession().setLocale(Locale.ENGLISH);
				tester.startPage(PAGES.get(name).get());
				Element written = parse(rendered(tester.getLastResponseAsString()));
				Element expected = parse(read(CONTRACTS.resolve("clipboard").resolve(name)));
				List<String> problems = new ArrayList<>();
				compare(expected, written, state + " " + name, problems);
				problems.addAll(checkInline(written));
				problems.addAll(checkAttributes(contract, written));
				assertEquals(List.of(), problems, state + " " + name + ": " + rendered(
					tester.getLastResponseAsString()));
				covered.add(name);
			}
		}
		assertEquals(new TreeSet<>(PAGES.keySet()), covered,
			"a fixture rendered is not the contract's");
	}

	@Test
	void findsMarkupThatBreaksTheContract() throws Exception
	{
		JSONObject contract = new JSONObject(read(CONTRACTS.resolve("clipboard.json")));
		String idle = read(CONTRACTS.resolve("clipboard").resolve("idle.html"));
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

	/** @return the markup of the component of the page: what its fixture div holds */
	private static String rendered(String page)
	{
		String start = "<div class=\"fixture\">";
		int from = page.indexOf(start) + start.length();
		return page.substring(from, page.lastIndexOf("</div>"));
	}

	private static String read(Path path) throws IOException
	{
		return Files.readString(path, StandardCharsets.UTF_8);
	}

	/** @return the element of the markup, parsed as XML, which the fixtures and Wicket's are */
	private static Element parse(String markup) throws Exception
	{
		DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
		factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
		Element root = factory.newDocumentBuilder()
			.parse(new InputSource(new StringReader("<root>" + markup.trim() + "</root>")))
			.getDocumentElement();
		List<Element> elements = elements(root);
		assertEquals(1, elements.size(), "one element: " + markup);
		return elements.get(0);
	}

	private static List<Element> elements(Node parent)
	{
		List<Element> found = new ArrayList<>();
		for (Node child = parent.getFirstChild(); child != null; child = child.getNextSibling())
		{
			if (child instanceof Element element)
			{
				found.add(element);
			}
		}
		return found;
	}

	/** @return the attributes of the element but Wicket's own, the classes as a set */
	private static Map<String, Object> attributes(Element element)
	{
		Map<String, Object> attributes = new TreeMap<>();
		NamedNodeMap all = element.getAttributes();
		for (int i = 0; i < all.getLength(); i++)
		{
			Node attribute = all.item(i);
			if (WICKETS.contains(attribute.getNodeName()) == false)
			{
				attributes.put(attribute.getNodeName(), attribute.getNodeName().equals("class")
					? new TreeSet<>(Arrays.asList(attribute.getNodeValue().trim().split("\\s+")))
					: attribute.getNodeValue());
			}
		}
		return attributes;
	}

	/** Compares the tags, the attributes, the classes as a set, and the texts, at every depth. */
	private static void compare(Element expected, Element written, String where,
		List<String> problems)
	{
		String name = expected.getTagName();
		if (name.equals(written.getTagName()) == false)
		{
			problems.add(where + ": " + written.getTagName() + ", not " + name);
			return;
		}
		Map<String, Object> wanted = attributes(expected);
		Map<String, Object> got = attributes(written);
		if (wanted.keySet().equals(got.keySet()) == false)
		{
			problems.add(where + ": " + name + " has the attributes " + got.keySet() + ", not " +
				wanted.keySet());
		}
		else
		{
			for (String attribute : wanted.keySet())
			{
				if (wanted.get(attribute).equals(got.get(attribute)) == false)
				{
					problems.add(where + ": " + name + " has the " +
						(attribute.equals("class") ? "classes " : attribute + " ") +
						got.get(attribute) + ", not " + wanted.get(attribute));
				}
			}
		}
		String wantedText = text(expected);
		String gotText = text(written);
		if (wantedText.equals(gotText) == false)
		{
			problems.add(where + ": " + name + " says \"" + gotText + "\", not \"" + wantedText +
				"\"");
		}
		List<Element> wantedChildren = elements(expected);
		List<Element> gotChildren = elements(written);
		if (wantedChildren.size() != gotChildren.size())
		{
			problems.add(where + ": " + name + " has " + gotChildren.size() + " children, not " +
				wantedChildren.size());
			return;
		}
		for (int i = 0; i < wantedChildren.size(); i++)
		{
			compare(wantedChildren.get(i), gotChildren.get(i), where, problems);
		}
	}

	/** @return the element's own text, without its children's */
	private static String text(Element element)
	{
		StringBuilder text = new StringBuilder();
		for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling())
		{
			if (child.getNodeType() == Node.TEXT_NODE ||
				child.getNodeType() == Node.CDATA_SECTION_NODE)
			{
				text.append(child.getNodeValue());
			}
		}
		return text.toString();
	}

	/** @return what a strict CSP refuses: inline styles and scripts, handlers, script URLs */
	private static List<String> checkInline(Element root)
	{
		List<String> problems = new ArrayList<>();
		List<Element> all = new ArrayList<>(List.of(root));
		for (int i = 0; i < all.size(); i++)
		{
			Element element = all.get(i);
			all.addAll(elements(element));
			String name = element.getTagName();
			if (name.equals("script") || name.equals("style"))
			{
				problems.add("<" + name + "> in the markup");
			}
			NamedNodeMap attributes = element.getAttributes();
			for (int a = 0; a < attributes.getLength(); a++)
			{
				String attribute = attributes.item(a).getNodeName().toLowerCase(Locale.ROOT);
				String value = attributes.item(a).getNodeValue();
				if (attribute.equals("style"))
				{
					problems.add(name + " has an inline style");
				}
				else if (attribute.startsWith("on"))
				{
					problems.add(name + " has the handler " + attribute);
				}
				else if (URLS.contains(attribute) &&
					value.trim().toLowerCase(Locale.ROOT).startsWith("javascript:"))
				{
					problems.add(name + " has a script in " + attribute);
				}
			}
		}
		return problems;
	}

	/**
	 * @return the data-antilia-* attributes the contract does not name, or of a value it does not
	 *         allow
	 */
	private static List<String> checkAttributes(JSONObject contract, Element root)
	{
		Map<String, Set<String>> named = new HashMap<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject attributes = parts.getJSONObject(i).optJSONObject("attributes");
			for (String attribute : attributes == null ? Set.<String> of() : attributes.keySet())
			{
				JSONArray values = attributes.getJSONObject(attribute).optJSONArray("values");
				Set<String> allowed = new HashSet<>();
				for (int v = 0; values != null && v < values.length(); v++)
				{
					allowed.add(values.getString(v));
				}
				named.put(attribute, allowed);
			}
		}
		List<String> problems = new ArrayList<>();
		List<Element> all = new ArrayList<>(List.of(root));
		for (int i = 0; i < all.size(); i++)
		{
			Element element = all.get(i);
			all.addAll(elements(element));
			NamedNodeMap attributes = element.getAttributes();
			for (int a = 0; a < attributes.getLength(); a++)
			{
				String attribute = attributes.item(a).getNodeName();
				String value = attributes.item(a).getNodeValue();
				if (attribute.startsWith("data-antilia") == false)
				{
					continue;
				}
				if (named.containsKey(attribute) == false)
				{
					problems.add(element.getTagName() + " has " + attribute +
						", which the contract does not name");
				}
				else if (named.get(attribute).isEmpty() == false &&
					named.get(attribute).contains(value) == false)
				{
					problems.add(element.getTagName() + " has " + attribute + "=\"" + value +
						"\", not one of " + new TreeSet<>(named.get(attribute)));
				}
			}
		}
		return problems;
	}

	/** A page of one element with the behavior, in a div of the class fixture. */
	public static class TestPage extends WebPage
		implements
			IMarkupResourceStreamProvider,
			IMarkupCacheKeyProvider
	{
		private static final long serialVersionUID = 1L;

		private final String markup;

		TestPage(String markup, ClipboardCopyBehavior behavior)
		{
			this.markup = markup;
			add(new WebMarkupContainer("copy").add(behavior));
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body><div class=\"fixture\">" +
				markup + "</div></body></html>");
		}

		@Override
		public String getCacheKey(MarkupContainer container, Class<?> containerClass)
		{
			return null;
		}
	}
}
