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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.IOException;
import java.io.StringReader;
import java.io.UncheckedIOException;
import java.net.URI;
import java.net.URISyntaxException;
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
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.function.Supplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import javax.xml.parsers.DocumentBuilderFactory;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.markup.IMarkupCacheKeyProvider;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.WicketTester;
import org.w3c.dom.Element;
import org.w3c.dom.NamedNodeMap;
import org.w3c.dom.Node;
import org.xml.sax.InputSource;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * Checks the markup a component writes against a widget's contract in {@code @antilia/rendered}
 * ({@code frontend/rendered/contract/<widget>.json} and its fixtures): the tags, any of those a
 * part lists ({@code tags}), the attributes, the classes as a set, those a part may leave out
 * ({@code optional-classes}) aside where the fixture lacks them, and the texts at every depth,
 * Wicket's ids aside but followed where the markup refers to them, the URLs of the events
 * ({@code data-antilia-on-<event>}) aside and the values a server chooses ({@code server})
 * compared by their presence alone, a URL of the page's origin; only the {@code data-antilia-*}
 * attributes the contract names, with the values it allows, and its events; and nothing a strict
 * Content Security Policy refuses.
 */
public final class ContractFixtures
{
	/** The contracts of {@code @antilia/rendered}. */
	public static final Path CONTRACTS = Path.of("..", "frontend", "rendered", "contract");

	/** Wicket's own attributes, left aside: the generated id and, while developing, wicket:id. */
	private static final Set<String> WICKETS = Set.of("id", "wicket:id");

	/** The tag and classes of the element a part's selector ends with. */
	private static final Pattern LAST = Pattern.compile("([a-z][a-z0-9]*)?((?:\\.[\\w-]+)*)$");

	/** The address of the page a fixture is on, which a URL a server chooses has to be of. */
	private static final URI PAGE = URI.create("https://fixture.invalid/");

	/** The start of the attribute holding the URL of a server's event, with the event's name. */
	private static final String EVENT = "data-antilia-on-";

	/** A start tag and its attributes, those written without a value among them. */
	private static final Pattern START = Pattern.compile(
		"<([a-zA-Z][\\w:-]*)((?:\\s+[^\\s=/>]+(?:=\"[^\"]*\")?)*)(\\s*/?)>");

	/** An attribute of a start tag, with its value or without. */
	private static final Pattern ATTRIBUTE = Pattern.compile("(\\s+)([^\\s=/>]+)(=\"[^\"]*\")?");

	/** The simple selectors of the last compound selector of a part: classes and attributes. */
	private static final Pattern SIMPLE = Pattern.compile(
		"\\.([\\w-]+)|\\[([\\w-]+)(?:([$^*]?=)\"([^\"]*)\")?\\]|:[\\w-]+(?:\\([^)]*\\))?");

	/** HTML's void elements, written without their end tag, and their attributes. */
	private static final Pattern VOIDS = Pattern.compile(
		"<(area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr)" +
			"((?:\\s+[^\\s=/>]+(?:=\"[^\"]*\")?)*)\\s*>");

	/** The attributes that name elements by their ids, which follow the ids Wicket generates. */
	private static final Set<String> REFERENCES = Set.of("aria-activedescendant", "aria-controls",
		"aria-describedby", "aria-details", "aria-errormessage", "aria-flowto", "aria-labelledby",
		"aria-owns", "for", "form", "headers", "list", "popovertarget");


	/**
	 * HTML's boolean attributes, whose value {@code ""} and their own name mean the same: Wicket
	 * writes {@code selected="selected"} where a fixture has {@code selected=""}.
	 */
	private static final Set<String> BOOLEANS = Set.of("allowfullscreen", "async", "autofocus",
		"autoplay", "checked", "controls", "default", "defer", "disabled", "formnovalidate", "hidden",
		"inert", "ismap", "itemscope", "loop", "multiple", "muted", "nomodule", "novalidate", "open",
		"playsinline", "readonly", "required", "reversed", "selected");

	/** The attributes of URLs, which may not hold a script. */
	private static final Set<String> URLS = Set.of("href", "src", "action", "formaction",
		"xlink:href", "poster", "data");

	/** The class of the div a {@link FixturePage} writes its markup in. */
	private static final String FIXTURE = "<div class=\"fixture\">";

	private ContractFixtures()
	{
	}

	/**
	 * Renders each fixture of each state of the widget's contract that a server writes and checks
	 * it: the pages have to render every such fixture, but those of the states a server may leave
	 * out, and only those.
	 *
	 * @param tester
	 *            the tester, whose session's locale becomes {@code locale}
	 * @param widget
	 *            the widget, the name of its contract
	 * @param browser
	 *            the states only a browser reaches, which no server writes
	 * @param pages
	 *            the page of each fixture the server writes, by the fixture's name
	 * @param locale
	 *            the locale the fixtures are written in
	 */
	public static void checkStates(WicketTester tester, String widget, Set<String> browser,
		Map<String, Supplier<? extends WebPage>> pages, Locale locale)
	{
		checkStates(tester, widget, browser, pages, locale, null);
	}

	/**
	 * Renders each fixture of each state of the widget's contract that a server writes and checks
	 * the widget's element in it, the root of the fixture, which the component holds: the pages
	 * have to render every such fixture, and only those.
	 *
	 * @param tester
	 *            the tester, whose session's locale becomes {@code locale}
	 * @param widget
	 *            the widget, the name of its contract
	 * @param browser
	 *            the states only a browser reaches, which no server writes
	 * @param pages
	 *            the page of each fixture the server writes, by the fixture's name
	 * @param locale
	 *            the locale the fixtures are written in
	 * @param root
	 *            the attribute of the widget's element, the first in the component's markup
	 *            having it; {@code null} for the component's element
	 */
	public static void checkStates(WicketTester tester, String widget, Set<String> browser,
		Map<String, Supplier<? extends WebPage>> pages, Locale locale, String root)
	{
		JSONObject contract = contract(widget);
		JSONObject states = contract.getJSONObject("states");
		Set<String> covered = new TreeSet<>();
		for (String state : new TreeSet<>(states.keySet()))
		{
			if (browser.contains(state))
			{
				continue;
			}
			JSONArray fixtures = states.getJSONObject(state).getJSONArray("fixtures");
			boolean required = states.getJSONObject(state).optBoolean("required", true);
			for (int i = 0; i < fixtures.length(); i++)
			{
				String name = fixtures.getString(i);
				if (!required && !pages.containsKey(name))
				{
					continue;
				}
				checkFixture(tester, contract, widget, state, name, pages, locale, root);
				covered.add(name);
			}
		}
		assertEquals(new TreeSet<>(pages.keySet()), covered,
			"a fixture rendered is not the contract's");
	}

	public static void checkWrittenStates(WicketTester tester, String widget, List<String> written,
		Map<String, Supplier<? extends WebPage>> pages, Locale locale)
	{
		JSONObject contract = contract(widget);
		JSONObject states = contract.getJSONObject("states");
		Set<String> covered = new TreeSet<>();
		for (String state : written)
		{
			assertTrue(states.has(state), "the contract has no state " + state);
			JSONArray fixtures = states.getJSONObject(state).getJSONArray("fixtures");
			for (int i = 0; i < fixtures.length(); i++)
			{
				String name = fixtures.getString(i);
				checkFixture(tester, contract, widget, state, name, pages, locale, null);
				covered.add(name);
			}
		}
		assertEquals(new TreeSet<>(pages.keySet()), covered,
			"a fixture rendered is not of the states written");
	}

	private static void checkFixture(WicketTester tester, JSONObject contract, String widget,
		String state, String name, Map<String, Supplier<? extends WebPage>> pages, Locale locale,
		String root)
	{
		assertTrue(pages.containsKey(name), "the contract's fixture " + name + " of " + state +
			" is not rendered");
		tester.getSession().setLocale(locale);
		tester.startPage(pages.get(name).get());
		String written = rendered(tester.getLastResponseAsString());
		if (root != null)
		{
			written = markup(root(parse(written), root));
		}
		assertEquals(List.of(), check(contract, fixture(widget, name), written,
			state + " " + name), state + " " + name + ": " + written);
	}

	/**
	 * @param contract
	 *            the contract
	 * @param fixture
	 *            the fixture's markup
	 * @param written
	 *            the markup written
	 * @param where
	 *            what the problems start with
	 * @return the problems of the markup written: how it differs from the fixture, what a strict
	 *         CSP refuses and the {@code data-antilia-*} attributes the contract does not allow
	 */
	public static List<String> check(JSONObject contract, String fixture, String written,
		String where)
	{
		Element element = parse(written);
		List<String> problems = new ArrayList<>();
		Element expected = parse(fixture);
		Map<String, String> ids = new HashMap<>();
		List<Optional> optional = optional(contract);
		ids(expected, element, ids, optional);
		compare(expected, element, where, problems, ids, optional, served(contract),
			tagged(contract), classed(contract));
		problems.addAll(checkInline(element));
		problems.addAll(checkAttributes(contract, element));
		return problems;
	}

	/**
	 * @param widget
	 *            the widget
	 * @return its contract
	 */
	public static JSONObject contract(String widget)
	{
		return new JSONObject(read(CONTRACTS.resolve(widget + ".json")));
	}

	/**
	 * @param widget
	 *            the widget
	 * @param name
	 *            the fixture's file
	 * @return the fixture's markup
	 */
	public static String fixture(String widget, String name)
	{
		return read(CONTRACTS.resolve(widget).resolve(name));
	}

	/**
	 * @param page
	 *            a page a {@link FixturePage} wrote
	 * @return the markup of its component: what its fixture div holds
	 */
	public static String rendered(String page)
	{
		int from = page.indexOf(FIXTURE) + FIXTURE.length();
		return page.substring(from, page.lastIndexOf("</div>"));
	}

	/**
	 * @param element
	 *            an element
	 * @param attribute
	 *            an attribute
	 * @return the element, or the first in it, having the attribute
	 */
	public static Element root(Element element, String attribute)
	{
		List<Element> all = new ArrayList<>(List.of(element));
		for (int i = 0; i < all.size(); i++)
		{
			if (all.get(i).hasAttribute(attribute))
			{
				return all.get(i);
			}
			all.addAll(elements(all.get(i)));
		}
		throw new AssertionError("no element having " + attribute);
	}

	/**
	 * @param element
	 *            an element
	 * @return its markup, as {@link #parse(String)} reads it
	 */
	public static String markup(Element element)
	{
		StringBuilder markup = new StringBuilder("<").append(element.getTagName());
		NamedNodeMap attributes = element.getAttributes();
		for (int i = 0; i < attributes.getLength(); i++)
		{
			markup.append(' ').append(attributes.item(i).getNodeName()).append("=\"")
				.append(escape(attributes.item(i).getNodeValue())).append('"');
		}
		if (element.getFirstChild() == null &&
			VOIDS.matcher("<" + element.getTagName() + ">").matches())
		{
			return markup.append("/>").toString();
		}
		markup.append('>');
		for (Node child = element.getFirstChild(); child != null; child = child.getNextSibling())
		{
			if (child instanceof Element each)
			{
				markup.append(markup(each));
			}
			else if (child.getNodeType() == Node.TEXT_NODE ||
				child.getNodeType() == Node.CDATA_SECTION_NODE)
			{
				markup.append(escape(child.getNodeValue()));
			}
		}
		return markup.append("</").append(element.getTagName()).append('>').toString();
	}

	/** @return the text escaped for XML */
	private static String escape(String text)
	{
		return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
			.replace("\"", "&quot;");
	}

	private static String read(Path path)
	{
		try
		{
			return Files.readString(path, StandardCharsets.UTF_8);
		}
		catch (IOException e)
		{
			throw new UncheckedIOException(e);
		}
	}

	/**
	 * @param markup
	 *            the markup of one element, as XML, which the fixtures and Wicket's are but for
	 *            HTML's void elements, which need no end tag
	 * @return the element
	 */
	public static Element parse(String markup)
	{
		String xml = VOIDS.matcher(valued(markup.trim())).replaceAll("<$1$2/>");
		Element root;
		try
		{
			DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
			factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
			root = factory.newDocumentBuilder()
				.parse(new InputSource(new StringReader("<root>" + xml + "</root>")))
				.getDocumentElement();
		}
		catch (Exception e)
		{
			throw new IllegalArgumentException("not one element of XML: " + markup, e);
		}
		List<Element> elements = elements(root);
		assertEquals(1, elements.size(), "one element: " + markup);
		return elements.get(0);
	}

	/**
	 * @return the markup with a value for each attribute written without, as HTML allows:
	 *         {@code hidden} as {@code hidden=""}
	 */
	private static String valued(String markup)
	{
		Matcher start = START.matcher(markup);
		StringBuilder valued = new StringBuilder(markup.length() + 64);
		while (start.find())
		{
			Matcher attribute = ATTRIBUTE.matcher(start.group(2));
			StringBuilder attributes = new StringBuilder();
			while (attribute.find())
			{
				attributes.append(attribute.group(1)).append(attribute.group(2))
					.append(attribute.group(3) != null ? attribute.group(3) : "=\"\"");
			}
			start.appendReplacement(valued, Matcher.quoteReplacement(
				"<" + start.group(1) + attributes + start.group(3) + ">"));
		}
		start.appendTail(valued);
		return valued.toString();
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
			// Wicket's own, and the URLs of a server's events, which the fixtures have not
			if (WICKETS.contains(attribute.getNodeName()) == false &&
				attribute.getNodeName().startsWith(EVENT) == false)
			{
				String name = attribute.getNodeName();
				String value = attribute.getNodeValue();
				if (name.equals("class"))
				{
					attributes.put(name, new TreeSet<>(Arrays.asList(value.trim().split("\\s+"))));
				}
				else if (BOOLEANS.contains(name) && value.equalsIgnoreCase(name))
				{
					attributes.put(name, "");
				}
				else
				{
					attributes.put(name, value);
				}
			}
		}
		return attributes;
	}

	/**
	 * Compares the tags, the attributes, the classes as a set, and the texts, at every depth.
	 *
	 * @param expected
	 *            the fixture's element
	 * @param written
	 *            the element written
	 * @param where
	 *            what the problems start with
	 * @param problems
	 *            where the differences go
	 */
	public static void compare(Element expected, Element written, String where,
		List<String> problems)
	{
		Map<String, String> ids = new HashMap<>();
		ids(expected, written, ids, List.of());
		compare(expected, written, where, problems, ids, List.of(), List.of(), List.of(),
			List.of());
	}

	/**
	 * @param contract
	 *            the contract
	 * @return the attributes the contract allows but does not need, by the tag and classes of
	 *         their part
	 */
	private static List<Optional> optional(JSONObject contract)
	{
		List<Optional> optional = new ArrayList<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject part = parts.getJSONObject(i);
			JSONObject attributes = part.optJSONObject("attributes");
			String selector = part.optString("selector", "").trim();
			Matcher last = LAST.matcher(selector.substring(selector.lastIndexOf(' ') + 1));
			if (attributes == null || last.find() == false)
			{
				continue;
			}
			Set<String> classes = new TreeSet<>(Arrays.asList(last.group(2).split("\\.")));
			classes.remove("");
			for (String attribute : attributes.keySet())
			{
				if (attributes.getJSONObject(attribute).optBoolean("required", false) == false)
				{
					optional.add(new Optional(last.group(1), classes, attribute));
				}
			}
		}
		return optional;
	}

	/**
	 * An attribute a part may leave out.
	 *
	 * @param tag
	 *            the part's tag, or null for any
	 * @param classes
	 *            the part's classes
	 * @param attribute
	 *            the attribute
	 */
	private record Optional(String tag, Set<String> classes, String attribute)
	{
		boolean of(Element element)
		{
			Set<String> has = new HashSet<>(
				Arrays.asList(element.getAttribute("class").trim().split("\\s+")));
			return (tag == null || tag.equals(element.getTagName())) && has.containsAll(classes);
		}
	}

	/**
	 * @param contract
	 *            the contract
	 * @return the attributes whose value a server chooses, by their part's last compound selector
	 */
	private static List<Served> served(JSONObject contract)
	{
		List<Served> served = new ArrayList<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject part = parts.getJSONObject(i);
			JSONObject attributes = part.optJSONObject("attributes");
			String selector = part.optString("selector", "").trim();
			String compound = selector.substring(selector.lastIndexOf(' ') + 1);
			for (String attribute : attributes == null ? Set.<String> of() : attributes.keySet())
			{
				String server = attributes.getJSONObject(attribute).optString("server", null);
				if (server != null)
				{
					served.add(new Served(compound, attribute, server.equals("url")));
				}
			}
		}
		return served;
	}

	/**
	 * @param contract
	 *            the contract
	 * @return the parts whose tags the contract lists
	 */
	private static List<Tagged> tagged(JSONObject contract)
	{
		List<Tagged> tagged = new ArrayList<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject part = parts.getJSONObject(i);
			JSONArray tags = part.optJSONArray("tags");
			if (tags == null)
			{
				continue;
			}
			Set<String> names = new HashSet<>();
			for (int t = 0; t < tags.length(); t++)
			{
				names.add(tags.getString(t));
			}
			Set<String> classes = new HashSet<>();
			JSONArray own = part.optJSONArray("classes");
			for (int c = 0; own != null && c < own.length(); c++)
			{
				classes.add(own.getString(c));
			}
			String selector = part.optString("selector", "").trim();
			String compound = selector.substring(selector.lastIndexOf(' ') + 1);
			tagged.add(new Tagged(compound, classes, names));
		}
		return tagged;
	}

	/**
	 * @param contract
	 *            the contract
	 * @return the parts that list the classes they may leave out
	 */
	private static List<Classed> classed(JSONObject contract)
	{
		List<Classed> classed = new ArrayList<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject part = parts.getJSONObject(i);
			JSONArray optional = part.optJSONArray("optional-classes");
			if (optional == null)
			{
				continue;
			}
			Set<String> classes = new HashSet<>();
			for (int c = 0; c < optional.length(); c++)
			{
				classes.add(optional.getString(c));
			}
			String selector = part.optString("selector", "").trim();
			classed.add(new Classed(selector.substring(selector.lastIndexOf(' ') + 1), classes));
		}
		return classed;
	}

	/**
	 * A part listing the classes it may leave out, which the element written may have though the
	 * fixture's has not.
	 *
	 * @param compound
	 *            the last compound selector of the part
	 * @param optional
	 *            the classes it may leave out
	 */
	private record Classed(String compound, Set<String> optional)
	{
		/** @return the classes written, less those the part may leave out and the fixture lacks */
		Object of(Element written, Object wanted, Object got)
		{
			if (got instanceof Set<?> has && wanted instanceof Set<?> fixture &&
				new Served(compound, null, false).of(written))
			{
				Set<Object> kept = new TreeSet<>(has);
				kept.removeIf(name -> optional.contains(name) && fixture.contains(name) == false);
				return kept;
			}
			return got;
		}
	}

	/**
	 * A part whose tags the contract lists, so that the element written may have another of them
	 * than the fixture's.
	 *
	 * @param compound
	 *            the last compound selector of the part
	 * @param classes
	 *            the classes it has in every state
	 * @param tags
	 *            the tags it may have
	 */
	private record Tagged(String compound, Set<String> classes, Set<String> tags)
	{
		boolean allows(Element expected, Element written)
		{
			return tags.contains(expected.getTagName()) && tags.contains(written.getTagName()) &&
				is(expected) && is(written);
		}

		private boolean is(Element element)
		{
			Set<String> has = new HashSet<>(
				Arrays.asList(element.getAttribute("class").trim().split("\\s+")));
			return has.containsAll(classes) && new Served(compound, null, false).of(element);
		}
	}

	/**
	 * An attribute whose value a server chooses: not compared, but a URL has to be of the page's
	 * origin.
	 *
	 * @param compound
	 *            the last compound selector of its part
	 * @param attribute
	 *            the attribute
	 * @param url
	 *            whether its value is a URL
	 */
	private record Served(String compound, String attribute, boolean url)
	{
		boolean of(Element element)
		{
			Matcher tag = Pattern.compile("^([a-zA-Z][\\w-]*)").matcher(compound);
			if (tag.find() && tag.group(1).equals(element.getTagName()) == false)
			{
				return false;
			}
			Set<String> has = new HashSet<>(
				Arrays.asList(element.getAttribute("class").trim().split("\\s+")));
			Matcher simple = SIMPLE.matcher(compound);
			while (simple.find())
			{
				if (simple.group(1) != null && has.contains(simple.group(1)) == false)
				{
					return false;
				}
				if (simple.group(2) != null && holds(element, simple.group(2), simple.group(3),
					simple.group(4)) == false)
				{
					return false;
				}
			}
			return true;
		}

		private static boolean holds(Element element, String name, String operator, String value)
		{
			if (element.hasAttribute(name) == false)
			{
				return false;
			}
			String has = element.getAttribute(name);
			return operator == null || switch (operator)
			{
				case "$=" -> has.endsWith(value);
				case "^=" -> has.startsWith(value);
				case "*=" -> has.contains(value);
				default -> has.equals(value);
			};
		}
	}

	/**
	 * @param value
	 *            the value of an attribute
	 * @return whether it is a URL of the page's origin once resolved against the page's address,
	 *         as a browser does, which leaves out the controls and spaces at its ends and tabs and
	 *         line breaks anywhere, and takes a backslash for a slash
	 */
	static boolean ofPageOrigin(String value)
	{
		String url = value.replaceAll("^[\\x00-\\x20]+|[\\x00-\\x20]+$", "")
			.replaceAll("[\\t\\n\\r]", "").replace('\\', '/');
		try
		{
			URI resolved = PAGE.resolve(new URI(url));
			return PAGE.getScheme().equals(resolved.getScheme()) &&
				PAGE.getHost().equals(resolved.getHost()) && resolved.getPort() == -1 &&
				resolved.getRawUserInfo() == null;
		}
		catch (URISyntaxException e)
		{
			return false;
		}
	}

	/**
	 * Pairs the ids written with the fixture's, element by element.
	 *
	 * @param expected
	 *            the fixture's element
	 * @param written
	 *            the element written
	 * @param ids
	 *            the fixture's id of each id written
	 * @param optional
	 *            the attributes the contract allows but does not need
	 */
	private static void ids(Element expected, Element written, Map<String, String> ids,
		List<Optional> optional)
	{
		if (expected.hasAttribute("id") && written.hasAttribute("id"))
		{
			ids.put(written.getAttribute("id"), expected.getAttribute("id"));
		}
		List<Element> wantedChildren = elements(expected);
		List<Element> gotChildren = shown(wantedChildren, elements(written), optional);
		for (int i = 0; i < Math.min(wantedChildren.size(), gotChildren.size()); i++)
		{
			ids(wantedChildren.get(i), gotChildren.get(i), ids, optional);
		}
	}

	private static void compare(Element expected, Element written, String where,
		List<String> problems, Map<String, String> ids, List<Optional> optional,
		List<Served> served, List<Tagged> tagged, List<Classed> classed)
	{
		String name = expected.getTagName();
		if (name.equals(written.getTagName()) == false &&
			tagged.stream().noneMatch(part -> part.allows(expected, written)))
		{
			problems.add(where + ": " + written.getTagName() + ", not " + name);
			return;
		}
		Map<String, Object> wanted = attributes(expected);
		Map<String, Object> got = attributes(written);
		for (Optional allowed : optional)
		{
			if (wanted.containsKey(allowed.attribute()) == false && allowed.of(written))
			{
				got.remove(allowed.attribute());
			}
		}
		for (Classed part : classed)
		{
			got.computeIfPresent("class", (key, has) -> part.of(written, wanted.get(key), has));
		}
		for (String reference : REFERENCES)
		{
			if (got.get(reference) instanceof String value)
			{
				got.put(reference, Arrays.stream(value.trim().split("\\s+"))
					.map(id -> ids.getOrDefault(id, id))
					.collect(Collectors.joining(" ")));
			}
		}
		for (Served server : served)
		{
			if (wanted.containsKey(server.attribute()) &&
				got.get(server.attribute()) instanceof String value && server.of(written))
			{
				if (server.url() && ofPageOrigin(value) == false)
				{
					problems.add(where + ": " + name + " has " + server.attribute() + "=\"" + value +
						"\", not a URL of the page's origin");
				}
				got.put(server.attribute(), wanted.get(server.attribute()));
			}
		}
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
		List<Element> gotChildren = shown(wantedChildren, elements(written), optional);
		if (wantedChildren.size() != gotChildren.size())
		{
			problems.add(where + ": " + name + " has " + gotChildren.size() + " children, not " +
				wantedChildren.size());
			return;
		}
		for (int i = 0; i < wantedChildren.size(); i++)
		{
			compare(wantedChildren.get(i), gotChildren.get(i), where, problems, ids, optional,
				served, tagged, classed);
		}
	}

	/** @return the children written, less the hidden optional parts the fixture lacks */
	private static List<Element> shown(List<Element> wanted, List<Element> written,
		List<Optional> optional)
	{
		List<Element> shown = new ArrayList<>();
		for (Element each : written)
		{
			boolean alike = shown.size() < wanted.size() && alike(wanted.get(shown.size()), each);
			if (alike || each.hasAttribute("hidden") == false || optional.stream()
				.noneMatch(allowed -> allowed.attribute().equals("hidden") &&
					allowed.tag() != null && allowed.of(each)))
			{
				shown.add(each);
			}
		}
		return shown;
	}

	/** @return whether the elements have the same tag and classes */
	private static boolean alike(Element one, Element other)
	{
		return one.getTagName().equals(other.getTagName()) &&
			Objects.equals(attributes(one).get("class"), attributes(other).get("class"));
	}

	/**
	 * @return the element's own text, without its children's, its runs of white space one space
	 *         and none at its ends, as a browser shows it: Wicket writes a line before each
	 *         {@code <option>}
	 */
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
		return text.toString().replaceAll("[ \\t\\n\\f\\r]+", " ").strip();
	}

	/**
	 * @param root
	 *            an element
	 * @return what a strict CSP refuses in it: inline styles and scripts, handlers, script URLs
	 */
	public static List<String> checkInline(Element root)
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
	 * @param contract
	 *            the contract
	 * @param root
	 *            an element
	 * @return the data-antilia-* attributes in it the contract does not name, or of a value it
	 *         does not allow, by its values or its pattern; the contract's events,
	 *         {@code data-antilia-on-<event>}, aside
	 */
	public static List<String> checkAttributes(JSONObject contract, Element root)
	{
		// the values of an attribute in any part; none for any value
		Map<String, Set<String>> named = new HashMap<>();
		Map<String, List<Pattern>> patterns = new HashMap<>();
		Set<String> free = new HashSet<>();
		JSONArray parts = contract.getJSONArray("parts");
		for (int i = 0; i < parts.length(); i++)
		{
			JSONObject attributes = parts.getJSONObject(i).optJSONObject("attributes");
			for (String attribute : attributes == null ? Set.<String> of() : attributes.keySet())
			{
				JSONObject rule = attributes.getJSONObject(attribute);
				JSONArray values = rule.optJSONArray("values");
				Set<String> allowed = named.computeIfAbsent(attribute, name -> new HashSet<>());
				for (int v = 0; values != null && v < values.length(); v++)
				{
					allowed.add(values.getString(v));
				}
				if (rule.has("pattern"))
				{
					patterns.computeIfAbsent(attribute, name -> new ArrayList<>())
						.add(Pattern.compile(rule.getString("pattern")));
				}
				else if (values == null)
				{
					free.add(attribute);
				}
			}
		}
		JSONArray events = contract.optJSONArray("events");
		for (int i = 0; events != null && i < events.length(); i++)
		{
			named.put(EVENT + events.getJSONObject(i).getString("name"), Set.of());
			free.add(EVENT + events.getJSONObject(i).getString("name"));
		}
		List<String> problems = new ArrayList<>();
		Set<String> others = otherRoots(contract);
		List<Element> all = new ArrayList<>(List.of(root));
		for (int i = 0; i < all.size(); i++)
		{
			Element element = all.get(i);
			if (element != root && others.stream().anyMatch(element::hasAttribute))
			{
				continue;
			}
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
				Set<String> allowed = named.get(attribute);
				List<Pattern> matching = patterns.getOrDefault(attribute, List.of());
				if (allowed == null)
				{
					problems.add(element.getTagName() + " has " + attribute +
						", which the contract does not name");
				}
				else if (free.contains(attribute) == false && allowed.contains(value) == false &&
					matching.stream().noneMatch(pattern -> pattern.matcher(value).find()))
				{
					List<String> may = new ArrayList<>(new TreeSet<>(allowed));
					matching.forEach(pattern -> may.add("/" + pattern.pattern() + "/"));
					problems.add(element.getTagName() + " has " + attribute + "=\"" + value +
						"\", not one of " + may);
				}
			}
		}
		return problems;
	}

	/** @return the attributes of the roots of the other widgets, whose contracts check them */
	private static Set<String> otherRoots(JSONObject contract)
	{
		JSONArray parts = contract.getJSONArray("parts");
		String own = parts.length() > 0 ? parts.getJSONObject(0).optString("selector") : "";
		Pattern attribute = Pattern.compile("\\[(data-antilia-[a-z-]+)\\]");
		Set<String> roots = new HashSet<>();
		try (var files = Files.list(CONTRACTS))
		{
			files.filter(file -> file.toString().endsWith(".json")).forEach(file -> {
				String selector = new JSONObject(read(file)).getJSONArray("parts").getJSONObject(0)
					.getString("selector");
				Matcher root = attribute.matcher(selector);
				if (selector.equals(own) == false && root.find())
				{
					roots.add(root.group(1));
				}
			});
		}
		catch (IOException e)
		{
			throw new UncheckedIOException(e);
		}
		return roots;
	}

	/**
	 * A page of the markup given, in a div of the class fixture, whose markup is not cached, so
	 * each page of a test has its own: its subclasses add the components of the markup.
	 */
	public static class FixturePage extends WebPage
		implements
			IMarkupResourceStreamProvider,
			IMarkupCacheKeyProvider
	{
		private static final long serialVersionUID = 1L;

		private final String markup;

		/**
		 * @param markup
		 *            the markup of the fixture's component
		 */
		public FixturePage(String markup)
		{
			this.markup = markup;
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" + FIXTURE + markup +
				"</div></body></html>");
		}

		@Override
		public String getCacheKey(MarkupContainer container, Class<?> containerClass)
		{
			return null;
		}
	}
}
