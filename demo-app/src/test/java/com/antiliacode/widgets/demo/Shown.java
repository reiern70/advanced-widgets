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
package com.antiliacode.widgets.demo;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * A notification a response wrote for the browser to show, as {@code Notifications} writes it into
 * its stack of the notifications arriving.
 *
 * @param id
 *            its id
 * @param type
 *            its type
 * @param timeout
 *            how long it stays, in milliseconds
 * @param title
 *            its title
 * @param body
 *            its body, as markup; {@code null} for none
 * @param icon
 *            the path of its icon; {@code null} for none
 * @param position
 *            its own place; {@code null} for its notifications'
 */
public record Shown(String id, String type, long timeout, String title, String body, String icon,
	String position)
{
	private static final Pattern NOTIFICATION = Pattern.compile("<div class=\"[^\"]*\" " +
		"id=\"([^\"]*~\\d+)\" aria-labelledby=\"[^\"]*\" role=\"[a-z]+\" aria-atomic=\"true\" " +
		"data-type=\"([^\"]*)\" data-timeout=\"(\\d+)\"(?: data-position=\"([a-z-]+)\")?>(.*?)" +
		"<div class=\"[^\"]*\" hidden=\"\">" +
		"</div></div>", Pattern.DOTALL);

	private static final String BODY =
		"<div class=\"[^\"]*\\bantilia-notification-body\\b[^\"]*\">(.*?)</div>";

	private static final String ICON = "<path d=\"([^\"]*)\">";

	/**
	 * @param response
	 *            a response
	 * @return the notifications it wrote for the browser to show
	 */
	public static List<Shown> in(String response)
	{
		List<Shown> shown = new ArrayList<>();
		Matcher matcher = NOTIFICATION.matcher(response);
		while (matcher.find())
		{
			String inside = matcher.group(5);
			shown.add(new Shown(matcher.group(1), matcher.group(2), Long.parseLong(matcher.group(3)),
				find(inside, "-title\">(.*?)</span>"), find(inside, BODY), find(inside, ICON),
				matcher.group(4)));
		}
		return shown;
	}

	/**
	 * @param response
	 *            a response
	 * @return the notifications it wrote, as their type, title and body
	 */
	public static List<String> textsIn(String response)
	{
		return in(response).stream().map(Shown::text).toList();
	}

	/** @return its type, title and body */
	public String text()
	{
		return type + " " + title + " " + body;
	}

	private static String find(String markup, String regex)
	{
		Matcher matcher = Pattern.compile(regex, Pattern.DOTALL).matcher(markup);
		return matcher.find() ? matcher.group(1) : null;
	}
}
