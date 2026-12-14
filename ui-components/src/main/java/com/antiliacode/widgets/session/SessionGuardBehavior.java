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
package com.antiliacode.widgets.session;


import org.apache.wicket.Component;
import org.apache.wicket.Page;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.core.request.handler.IPartialPageRequestHandler;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.head.MetaDataHeaderItem;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;

import com.github.openjson.JSONObject;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

/**
 * What {@link SessionGuard} gives every page it guards, as the page renders whole: the meta
 * {@value #META} with the guard's settings and texts, as JSON, which its deferred script reads.
 */
final class SessionGuardBehavior extends Behavior
{
	private static final long serialVersionUID = 1L;

	/** The meta whose content is the guard's settings. */
	static final String META = "antilia-session-guard";

	/** The longest text of the warning, in characters. */
	private static final int MAX_TEXT = 500;

	static final ResourceReference JS = new JavaScriptResourceReference(SessionGuard.class,
		"antilia-session-guard.js");

	@Override
	public void renderHead(Component component, IHeaderResponse response)
	{
		super.renderHead(component, response);
		Page page = (Page)component;
		RequestCycle cycle = component.getRequestCycle();
		if (cycle.find(IPartialPageRequestHandler.class).isPresent() || !SessionGuard.guards(page))
		{
			return;
		}
		SessionGuard guard = SessionGuard.get(page.getApplication());
		long timeout = timeout(cycle);
		if (timeout <= 0)
		{
			return;
		}
		JSONObject settings = new JSONObject();
		settings.put("url", SessionGuardResource.rooted(SessionGuard.PATH));
		settings.put("end", SessionGuardResource.endPage(guard));
		settings.put("seconds", timeout);
		long warning = guard.warningSeconds(timeout);
		if (warning > 0)
		{
			JSONObject texts = new JSONObject();
			texts.put("seconds", warning);
			texts.put("title", text(page, "title"));
			texts.put("message", text(page, "message"));
			texts.put("keep", text(page, "keep"));
			settings.put("warning", texts);
		}
		response.render(MetaDataHeaderItem.forMetaTag(META, settings.toString()));
		response.render(JavaScriptHeaderItem.forReference(JS).setDefer(true));
	}

	/** @return the session's timeout in seconds, or the container's for a page without one */
	private static long timeout(RequestCycle cycle)
	{
		HttpServletRequest request = (HttpServletRequest)cycle.getRequest().getContainerRequest();
		HttpSession session = request.getSession(false);
		return session != null ? SessionActivity.timeout(session)
			: Math.max(request.getServletContext().getSessionTimeout(), 0) * 60L;
	}

	private static String text(Page page, String key)
	{
		String text = page.getString("antilia.sessionGuard." + key);
		return text.length() > MAX_TEXT ? text.substring(0, MAX_TEXT) : text;
	}
}
