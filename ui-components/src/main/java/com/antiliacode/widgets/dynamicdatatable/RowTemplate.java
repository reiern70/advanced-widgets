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

import java.math.BigDecimal;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.util.string.Strings;

import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

final class RowTemplate
{
	static final int TEXT_MOST = 1000;

	static final String FIELD = "data-dt-field";

	private static final String CHECKED = "data-dt-checked";

	private static final String CLASS = "data-dt-class";

	private static final String FILLS = "data-dt-attr-";

	private static final String ACTION = "data-dt-action";

	private static final String UNAVAILABLE = "data-dt-unavailable";

	private static final String ROW_BOX = "ant-data-table-select";

	private static final Map<String, Set<String>> FILLED = filled();

	private static final Pattern TOKEN = Pattern.compile("<!--.*?-->|</([a-zA-Z][a-zA-Z0-9-]*)\\s*>|" +
		"<([a-zA-Z][a-zA-Z0-9-]*)((?:\\s+[^\\s=/>]+(?:\\s*=\\s*(?:\"[^\"]*\"|'[^']*'|[^\\s\"'>]+))?)*)" +
		"\\s*(/?)>", Pattern.DOTALL);

	private static final Pattern ATTRIBUTE = Pattern
		.compile("([^\\s=/>]+)(?:\\s*=\\s*(?:\"([^\"]*)\"|'([^']*)'|([^\\s\"'>]+)))?");

	private static final Pattern TAG_START = Pattern.compile("<[a-zA-Z/!?]");

	private static final Pattern PLACEHOLDER = Pattern.compile("\\{\\{\\s*(@?[\\w$.]+)\\s*\\}\\}");

	private static final Pattern FILLING = Pattern.compile("\\{\\{\\s*([^{}\\s]+)\\s*\\}\\}");

	private static final Pattern CLASS_TOKEN = Pattern.compile("[A-Za-z][A-Za-z0-9_-]{0,63}");

	private static final Pattern SCHEME = Pattern.compile("([A-Za-z][A-Za-z0-9+.-]*):.*", Pattern.DOTALL);

	private static final Set<String> LINK_SCHEMES = Set.of("mailto", "tel");

	private static final Pattern DECIMAL = Pattern.compile("-?\\d+(\\.\\d+)?");

	private static final Pattern INDEX = Pattern.compile("0|[1-9]\\d{0,8}");

	private static final Set<String> VOIDS = Set.of("area", "base", "br", "col", "embed", "hr",
		"img", "input", "link", "meta", "source", "track", "wbr");

	private static final Set<String> RAW = Set.of("script", "style", "textarea",
		"iframe", "noscript", "noembed", "noframes", "xmp", "plaintext", "title");

	private final Element row;

	private RowTemplate(Element row)
	{
		this.row = row;
	}

	private static Map<String, Set<String>> filled()
	{
		Map<String, Set<String>> filled = new LinkedHashMap<>();
		filled.put("aria-label", null);
		filled.put("aria-description", null);
		filled.put("title", null);
		filled.put("alt", Set.of("img", "area", "input"));
		filled.put("value", Set.of("input", "option", "button", "progress", "meter"));
		filled.put("href", Set.of("a", "area"));
		filled.put("data-antilia-copy", null);
		return filled;
	}

	static RowTemplate of(List<Element> cells)
	{
		if (cells.stream().anyMatch(Objects::isNull))
		{
			return null;
		}
		Element row = new Element("tr", false);
		row.children.addAll(cells);
		return new RowTemplate(row);
	}

	static Element cell(String cssClass, String template)
	{
		Element cell = new Element("td", false);
		if (Strings.isEmpty(cssClass) == false)
		{
			cell.attributes.put("class", cssClass);
		}
		if (template != null && (parse(template, cell) == false || convert(cell) == false))
		{
			return null;
		}
		return cell;
	}

	static Element filler(String cssClass)
	{
		Element filler = new Element("td", false);
		filler.attributes.put("class", cssClass);
		filler.attributes.put("aria-hidden", "true");
		return filler;
	}

	String template()
	{
		StringBuilder written = new StringBuilder();
		write(written, row);
		return written.toString();
	}

	void writeRow(StringBuilder written, JSONObject entry, int index, Collection<String> selected)
	{
		Element copy = row.copy();
		String key = entry.optString("key");
		Object number = entry.opt("number");
		boolean chosen = entry.optBoolean("selected");
		Object data = entry.opt("data");
		copy.attributes.put("data-key", key);
		if (number instanceof Number each)
		{
			copy.attributes.put("data-number", jsNumber(each.doubleValue()));
		}
		fill(copy, path -> switch (path)
		{
			case "@number" -> number;
			case "@key" -> key;
			case "@selected" -> chosen;
			default -> valueAt(data, path);
		});
		restrict(copy, strings(entry.optJSONArray("hiddenActions")),
			reasons(entry.optJSONObject("disabledActions")));
		addClass(copy, index % 2 == 0 ? "even" : "odd");
		Element box = boxOf(copy);
		if (box != null)
		{
			check(box, chosen);
		}
		for (String name : selected)
		{
			if (chosen)
			{
				addClass(copy, name);
			}
			else
			{
				removeClass(copy, name);
			}
		}
		write(written, copy);
	}

	static Element fillFooter(Element cell, Object footer)
	{
		Element row = new Element("tr", false);
		Element copy = cell.copy();
		row.children.add(copy);
		fill(row, path -> valueAt(footer, path));
		return copy;
	}

	static String field(Element cell)
	{
		return cell.attributes.get(FIELD);
	}

	static String content(Element cell)
	{
		StringBuilder written = new StringBuilder();
		for (Object child : cell.children)
		{
			write(written, child);
		}
		return written.toString();
	}

	private static boolean parse(String markup, Element root)
	{
		Deque<Element> open = new ArrayDeque<>();
		open.push(root);
		Matcher token = TOKEN.matcher(markup);
		int at = 0;
		while (token.find())
		{
			if (text(markup.substring(at, token.start()), open.peek()) == false)
			{
				return false;
			}
			at = token.end();
			if (token.group().startsWith("<!--"))
			{
				open.peek().children.add(new Text(token.group(), true));
			}
			else if (token.group(1) != null)
			{
				if (open.size() == 1 || open.peek().name.equalsIgnoreCase(token.group(1)) == false)
				{
					return false;
				}
				open.pop();
			}
			else
			{
				String name = token.group(2);
				String lower = name.toLowerCase(Locale.ROOT);
				if (RAW.contains(lower) &&
					(lower.equals("title") == false || open.stream().noneMatch(each -> each.is("svg"))))
				{
					return false;
				}
				boolean closed = token.group(4).isEmpty() == false;
				Element element = new Element(name, closed || VOIDS.contains(lower));
				element.selfClosed = closed;
				Matcher attribute = ATTRIBUTE.matcher(token.group(3));
				while (attribute.find())
				{
					element.attributes.putIfAbsent(attribute.group(1),
						Strings.unescapeMarkup(value(attribute)).toString());
				}
				open.peek().children.add(element);
				if (element.leaf == false)
				{
					open.push(element);
				}
			}
		}
		return text(markup.substring(at), open.peek()) && open.size() == 1;
	}

	private static String value(Matcher attribute)
	{
		for (int group = 2; group <= 4; group++)
		{
			if (attribute.group(group) != null)
			{
				return attribute.group(group);
			}
		}
		return "";
	}

	private static boolean text(String text, Element parent)
	{
		if (text.isEmpty())
		{
			return true;
		}
		if (TAG_START.matcher(text).find())
		{
			return false;
		}
		parent.children.add(new Text(text, false));
		return true;
	}

	private static boolean convert(Element element)
	{
		if (element.is("template"))
		{
			return fills(element) == false;
		}
		for (Map.Entry<String, String> attribute : new ArrayList<>(element.attributes.entrySet()))
		{
			String name = attribute.getKey();
			String value = attribute.getValue();
			if (value.contains("{{") == false)
			{
				continue;
			}
			if (unsupported(value))
			{
				return false;
			}
			Matcher one = PLACEHOLDER.matcher(value);
			if (CHECKED.equals(name) && one.matches() && element.is("input"))
			{
				element.attributes.put(CHECKED, one.group(1));
			}
			else if (fills(element, name))
			{
				element.attributes.remove(name);
				element.attributes.put(FILLS + name, value);
			}
			else if ("class".equals(name) && classFill(element, value))
			{
				continue;
			}
			else
			{
				return false;
			}
		}
		if (element.children.size() == 1 && element.children.get(0) instanceof Text text &&
			text.comment == false && element.attributes.containsKey(FIELD) == false)
		{
			Matcher whole = PLACEHOLDER.matcher(text.markup);
			if (whole.matches())
			{
				element.children.clear();
				element.attributes.put(FIELD, whole.group(1));
				return true;
			}
		}
		List<Object> children = new ArrayList<>();
		for (Object child : element.children)
		{
			if (child instanceof Element each)
			{
				if (convert(each) == false)
				{
					return false;
				}
				children.add(each);
			}
			else if (child instanceof Text text && text.comment == false &&
				text.markup.contains("{{"))
			{
				if (unsupported(text.markup))
				{
					return false;
				}
				Matcher placeholder = PLACEHOLDER.matcher(text.markup);
				int at = 0;
				while (placeholder.find())
				{
					if (placeholder.start() > at)
					{
						children.add(new Text(text.markup.substring(at, placeholder.start()), false));
					}
					Element span = new Element("span", false);
					span.attributes.put(FIELD, placeholder.group(1));
					children.add(span);
					at = placeholder.end();
				}
				if (at < text.markup.length())
				{
					children.add(new Text(text.markup.substring(at), false));
				}
			}
			else
			{
				children.add(child);
			}
		}
		element.children = children;
		return true;
	}

	/** Whether there is a placeholder in the element, its attributes or anything it holds. */
	private static boolean fills(Element element)
	{
		if (element.attributes.values().stream().anyMatch(value -> value.contains("{{")))
		{
			return true;
		}
		return element.children.stream().anyMatch(child -> child instanceof Element each ? fills(each)
			: ((Text)child).markup.contains("{{"));
	}

	/** Takes a placeholder that is a class of its own as the class the row's value adds. */
	private static boolean classFill(Element element, String value)
	{
		Matcher one = PLACEHOLDER.matcher(value);
		if (one.find() == false || element.attributes.containsKey(CLASS))
		{
			return false;
		}
		String path = one.group(1);
		String before = value.substring(0, one.start());
		String after = value.substring(one.end());
		if (one.find() || before.matches("(?s)(.*[ \\t\\n\\f\\r])?") == false ||
			after.matches("(?s)([ \\t\\n\\f\\r].*)?") == false)
		{
			return false;
		}
		element.attributes.put("class", before + " " + after);
		List<String> kept = classes(element);
		if (kept.isEmpty())
		{
			element.attributes.remove("class");
		}
		else
		{
			element.attributes.put("class", String.join(" ", kept));
		}
		element.attributes.put(CLASS, path);
		return true;
	}

	private static boolean unsupported(String text)
	{
		return text.contains("{{{") || PLACEHOLDER.matcher(text).replaceAll("").contains("{{");
	}

	private static boolean fills(Element element, String name)
	{
		if (FILLED.containsKey(name) == false)
		{
			return false;
		}
		Set<String> on = FILLED.get(name);
		return on == null || on.contains(element.tag());
	}

	private static void fill(Element root, Function<String, Object> of)
	{
		fillFields(root, of);
		fillClasses(root, of);
		fillAttributes(root, of);
		fillChecks(root, of);
	}

	private static void fillClasses(Element parent, Function<String, Object> of)
	{
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.is("template") == false)
			{
				String path = element.attributes.get(CLASS);
				String token = path != null ? textOf(of.apply(path)) : "";
				if (CLASS_TOKEN.matcher(token).matches())
				{
					addClass(element, token);
				}
				fillClasses(element, of);
			}
		}
	}

	private static void fillFields(Element parent, Function<String, Object> of)
	{
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.is("template") == false)
			{
				String path = element.attributes.get(FIELD);
				if (path != null)
				{
					element.children = new ArrayList<>(
						List.of(new Text(Strings.escapeMarkup(textOf(of.apply(path))).toString(),
							false)));
				}
				else
				{
					fillFields(element, of);
				}
			}
		}
	}

	private static void fillAttributes(Element parent, Function<String, Object> of)
	{
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.is("template") == false)
			{
				for (String name : FILLED.keySet())
				{
					String pattern = element.attributes.get(FILLS + name);
					if (pattern != null)
					{
						setFilled(element, name, cut(FILLING.matcher(pattern)
							.replaceAll(found -> Matcher.quoteReplacement(textOf(of.apply(found.group(1)))))));
					}
				}
				fillAttributes(element, of);
			}
		}
	}

	private static void fillChecks(Element parent, Function<String, Object> of)
	{
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.is("template") == false)
			{
				String path = element.attributes.get(CHECKED);
				if (path != null && element.is("input"))
				{
					check(element, Boolean.TRUE.equals(of.apply(path)));
				}
				fillChecks(element, of);
			}
		}
	}

	private static void setFilled(Element element, String name, String text)
	{
		if (fills(element, name) == false)
		{
			return;
		}
		if (name.equals("href"))
		{
			if (isLink(text))
			{
				element.attributes.put(name, text);
			}
			else
			{
				element.attributes.remove(name);
			}
			return;
		}
		if (name.equals("value") && (element.is("progress") || element.is("meter")))
		{
			double value = numberOr(text, Double.NaN);
			double least = element.is("meter") ? numberOr(element.attributes.get("min"), 0) : 0;
			if (value >= least && value <= numberOr(element.attributes.get("max"), 1))
			{
				element.attributes.put(name, text);
			}
			else
			{
				element.attributes.remove(name);
			}
			return;
		}
		element.attributes.put(name, text);
	}

	/** Whether a filled link is kept: mailto:, tel: or relative to the page, as the server knows no origin. */
	static boolean isLink(String url)
	{
		String bare = url.replaceAll("[\\t\\n\\r]", "").replaceFirst("^[\\x00-\\x20]+", "");
		Matcher scheme = SCHEME.matcher(bare);
		if (scheme.matches())
		{
			return LINK_SCHEMES.contains(scheme.group(1).toLowerCase(Locale.ROOT));
		}
		return bare.isEmpty() == false && (bare.length() < 2 || "/\\".indexOf(bare.charAt(0)) < 0 ||
			"/\\".indexOf(bare.charAt(1)) < 0);
	}

	private static double numberOr(String value, double otherwise)
	{
		return value != null && DECIMAL.matcher(value).matches() ? Double.parseDouble(value)
			: otherwise;
	}

	private static void check(Element box, boolean checked)
	{
		if (checked)
		{
			box.attributes.put("checked", "");
		}
		else
		{
			box.attributes.remove("checked");
		}
	}

	private static void restrict(Element parent, List<String> hidden, Map<String, String> disabled)
	{
		List<Object> children = new ArrayList<>();
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.attributes.get(ACTION) != null)
			{
				String action = element.attributes.get(ACTION);
				boolean gone = hidden.contains(action);
				String reason = disabled.get(action);
				if (gone || reason != null)
				{
					if ("text".equals(element.attributes.get(UNAVAILABLE)))
					{
						restrict(element, hidden, disabled);
						children.addAll(element.children);
						continue;
					}
					if (gone)
					{
						continue;
					}
					element.attributes.put("aria-disabled", "true");
					addClass(element, BaseDynamicDataTable.DISABLED_ACTION_CSS_CLASS);
					if (reason.isEmpty() == false)
					{
						element.attributes.put("title", reason);
						element.attributes.put("aria-description", reason);
					}
				}
			}
			if (child instanceof Element element && element.is("template") == false)
			{
				restrict(element, hidden, disabled);
			}
			children.add(child);
		}
		parent.children = children;
	}

	private static Element boxOf(Element parent)
	{
		for (Object child : parent.children)
		{
			if (child instanceof Element element && element.is("tr") == false && element.is("template") == false)
			{
				if (element.is("input") && classes(element).contains(ROW_BOX))
				{
					return element;
				}
				Element box = boxOf(element);
				if (box != null)
				{
					return box;
				}
			}
		}
		return null;
	}

	private static List<String> classes(Element element)
	{
		String value = element.attributes.get("class");
		List<String> classes = new ArrayList<>();
		if (value != null)
		{
			for (String each : value.split("[ \\t\\n\\f\\r]+"))
			{
				if (each.isEmpty() == false && classes.contains(each) == false)
				{
					classes.add(each);
				}
			}
		}
		return classes;
	}

	private static void addClass(Element element, String name)
	{
		List<String> classes = classes(element);
		if (classes.contains(name) == false)
		{
			classes.add(name);
		}
		element.attributes.put("class", String.join(" ", classes));
	}

	private static void removeClass(Element element, String name)
	{
		if (element.attributes.containsKey("class"))
		{
			List<String> classes = classes(element);
			classes.remove(name);
			element.attributes.put("class", String.join(" ", classes));
		}
	}

	private static List<String> strings(JSONArray array)
	{
		List<String> strings = new ArrayList<>();
		for (int i = 0; array != null && i < array.length(); i++)
		{
			if (array.opt(i) instanceof String each)
			{
				strings.add(each);
			}
		}
		return strings;
	}

	private static Map<String, String> reasons(JSONObject object)
	{
		Map<String, String> reasons = new LinkedHashMap<>();
		if (object != null)
		{
			for (String name : object.keySet())
			{
				if (object.opt(name) instanceof String reason)
				{
					reasons.put(name, cut(reason));
				}
			}
		}
		return reasons;
	}

	static Object valueAt(Object data, String path)
	{
		Object value = data;
		for (String name : path.split("\\.", -1))
		{
			if (value instanceof JSONObject object && object.has(name))
			{
				value = object.opt(name);
			}
			else if (value instanceof JSONArray array && "length".equals(name))
			{
				value = array.length();
			}
			else if (value instanceof JSONArray array && INDEX.matcher(name).matches() &&
				Integer.parseInt(name) < array.length())
			{
				value = array.opt(Integer.parseInt(name));
			}
			else
			{
				return null;
			}
		}
		return value;
	}

	static String textOf(Object value)
	{
		if (value instanceof String text)
		{
			return cut(text);
		}
		if (value instanceof Number number)
		{
			double each = number.doubleValue();
			return Double.isFinite(each) ? jsNumber(each) : "";
		}
		return value instanceof Boolean each ? each.toString() : "";
	}

	static String cut(String text)
	{
		if (text.length() <= TEXT_MOST || text.codePointCount(0, text.length()) <= TEXT_MOST)
		{
			return text;
		}
		return text.substring(0, text.offsetByCodePoints(0, TEXT_MOST));
	}

	static String jsNumber(double number)
	{
		if (number == 0)
		{
			return "0";
		}
		BigDecimal decimal = new BigDecimal(Double.toString(Math.abs(number))).stripTrailingZeros();
		String digits = decimal.unscaledValue().toString();
		int length = digits.length();
		int point = length - decimal.scale();
		String sign = number < 0 ? "-" : "";
		if (length <= point && point <= 21)
		{
			return sign + digits + "0".repeat(point - length);
		}
		if (0 < point && point <= 21)
		{
			return sign + digits.substring(0, point) + "." + digits.substring(point);
		}
		if (-6 < point && point <= 0)
		{
			return sign + "0." + "0".repeat(-point) + digits;
		}
		int exponent = point - 1;
		return sign + digits.charAt(0) + (length > 1 ? "." + digits.substring(1) : "") + "e" +
			(exponent < 0 ? "-" : "+") + Math.abs(exponent);
	}

	private static void write(StringBuilder written, Object node)
	{
		if (node instanceof Text text)
		{
			written.append(text.markup);
			return;
		}
		Element element = (Element)node;
		written.append('<').append(element.name);
		for (Map.Entry<String, String> attribute : element.attributes.entrySet())
		{
			written.append(' ').append(attribute.getKey()).append("=\"")
				.append(Strings.escapeMarkup(attribute.getValue())).append('"');
		}
		if (element.selfClosed)
		{
			written.append("/>");
			return;
		}
		written.append('>');
		if (element.leaf)
		{
			return;
		}
		for (Object child : element.children)
		{
			write(written, child);
		}
		written.append("</").append(element.name).append('>');
	}

	private record Text(String markup, boolean comment)
	{
	}

	static final class Element
	{
		private final String name;

		private final boolean leaf;

		private boolean selfClosed;

		private final Map<String, String> attributes = new LinkedHashMap<>();

		private List<Object> children = new ArrayList<>();

		private Element(String name, boolean leaf)
		{
			this.name = name;
			this.leaf = leaf;
		}

		private String tag()
		{
			return name.toLowerCase(Locale.ROOT);
		}

		private boolean is(String tag)
		{
			return name.equalsIgnoreCase(tag);
		}

		private Element copy()
		{
			Element copy = new Element(name, leaf);
			copy.selfClosed = selfClosed;
			copy.attributes.putAll(attributes);
			for (Object child : children)
			{
				copy.children.add(child instanceof Element element ? element.copy() : child);
			}
			return copy;
		}
	}
}
