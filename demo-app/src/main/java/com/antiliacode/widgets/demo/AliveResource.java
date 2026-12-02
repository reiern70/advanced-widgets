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

import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.OnDomReadyHeaderItem;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.http.WebRequest;
import org.apache.wicket.request.resource.AbstractResource;
import org.apache.wicket.request.resource.IResource;
import org.apache.wicket.request.resource.ResourceReference;

import com.antiliacode.widgets.ScriptJson;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.servlet.http.HttpSession;

/**
 * Hears from the script of a page of a demo that a browser shows it, so that its session lasts, see
 * {@link VisitorSessions}. It answers nothing, and makes no session.
 */
public class AliveResource extends AbstractResource
{
	private static final long serialVersionUID = 1L;

	/** The path the resource is mounted at. */
	public static final String PATH = "alive";

	@Override
	protected ResourceResponse newResourceResponse(Attributes attributes)
	{
		if (attributes.getRequest().getContainerRequest() instanceof HttpServletRequest servlet)
		{
			HttpSession session = servlet.getSession(false);
			if (session != null)
			{
				VisitorSessions.get().seen(session, true);
			}
		}
		ResourceResponse response = new ResourceResponse();
		response.disableCaching();
		response.setStatusCode(HttpServletResponse.SC_NO_CONTENT);
		response.setWriteCallback(new WriteCallback()
		{
			@Override
			public void writeData(Attributes attributes)
			{
				// nothing to answer
			}
		});
		return response;
	}

	/**
	 * Has the page tell that a browser shows it.
	 *
	 * @param response
	 *            the header of the page
	 */
	public static void renderHead(IHeaderResponse response)
	{
		RequestCycle cycle = RequestCycle.get();
		if (cycle.getRequest() instanceof WebRequest request && !request.isAjax())
		{
			String url = cycle.getUrlRenderer().renderContextRelativeUrl(PATH);
			response.render(OnDomReadyHeaderItem.forScript("if (navigator.sendBeacon) { " +
				"navigator.sendBeacon(" + ScriptJson.quote(url) + "); }"));
		}
	}

	/** The reference of the resource. */
	public static final ResourceReference REFERENCE = new ResourceReference(AliveResource.class,
		"alive")
	{
		private static final long serialVersionUID = 1L;

		@Override
		public IResource getResource()
		{
			return new AliveResource();
		}
	};
}
