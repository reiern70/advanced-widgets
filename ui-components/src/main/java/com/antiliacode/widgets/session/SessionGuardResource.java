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

import java.net.URI;
import java.net.URISyntaxException;
import java.nio.charset.StandardCharsets;

import org.apache.wicket.Application;
import org.apache.wicket.request.Request;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.http.WebRequest;
import org.apache.wicket.request.resource.AbstractResource;
import org.apache.wicket.request.resource.ResourceReference;

import com.github.openjson.JSONObject;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

/**
 * Answers the pages about their session, at {@link SessionGuard#PATH}: a {@code GET} tells the
 * seconds the session has left, {@code {"left":42}}, or where the page goes once it ended,
 * {@code {"redirect":"/logged-out"}}, which ends it once its time ran out; a {@code POST} keeps
 * the session the request's cookie names, never one the request names otherwise. Only the
 * application's own pages are answered.
 */
final class SessionGuardResource extends AbstractResource
{
	private static final long serialVersionUID = 1L;

	static final ResourceReference REFERENCE = new ResourceReference(SessionGuardResource.class,
		"session")
	{
		private static final long serialVersionUID = 1L;

		@Override
		public SessionGuardResource getResource()
		{
			return new SessionGuardResource();
		}
	};

	@Override
	protected ResourceResponse newResourceResponse(Attributes attributes)
	{
		ResourceResponse response = new ResourceResponse();
		response.disableCaching();
		SessionGuard guard = SessionGuard.get(Application.get());
		HttpServletRequest request = (HttpServletRequest)attributes.getRequest().getContainerRequest();
		String method = request.getMethod();
		boolean keep = "POST".equals(method);
		if (guard == null)
		{
			return response.setError(404);
		}
		if (!keep && !"GET".equals(method))
		{
			response.getHeaders().addHeader("Allow", "GET, POST");
			return response.setError(405);
		}
		if (!sameOrigin((WebRequest)attributes.getRequest(), request, keep))
		{
			return response.setError(403);
		}
		JSONObject answer = new JSONObject();
		SessionActivity activity = guard.activity();
		HttpSession session = request.getSession(false);
		if (session == null)
		{
			if (request.getRequestedSessionId() != null)
			{
				answer.put("redirect", endPage(guard));
			}
			else
			{
				answer.put("left", request.getServletContext().getSessionTimeout() * 60L);
			}
		}
		else
		{
			long now = activity.now();
			SessionActivity.Seen seen = activity.lastSeen(session);
			long left = seen.left(now);
			if (left <= 0)
			{
				session.invalidate();
				answer.put("redirect", endPage(guard));
			}
			else if (keep)
			{
				answer.put("left", activity.seen(session).timeout());
			}
			else
			{
				answer.put("left", (left + 999) / 1000);
			}
		}
		byte[] body = answer.toString().getBytes(StandardCharsets.UTF_8);
		response.setContentType("application/json");
		response.setTextEncoding("UTF-8");
		response.setContentLength(body.length);
		response.setWriteCallback(new WriteCallback()
		{
			@Override
			public void writeData(Attributes attributes)
			{
				attributes.getResponse().write(body);
			}
		});
		return response;
	}

	/**
	 * @return the path of the page a session that ended goes to, from the site's root
	 */
	static String endPage(SessionGuard guard)
	{
		return rooted(RequestCycle.get().mapUrlFor(guard.getPage(), guard.getParameters()).toString());
	}

	/**
	 * @param path a path of the application, from its root
	 * @return the path from the site's root, with the context's and the filter's paths before it
	 */
	static String rooted(String path)
	{
		Request request = RequestCycle.get().getRequest();
		String base = ("/" + request.getContextPath() + "/" + request.getFilterPath() + "/")
			.replaceAll("/+", "/");
		return base + (path.startsWith("/") ? path.substring(1) : path);
	}

	/**
	 * Whether the request comes from a page of the application's own site: its {@code Origin}, or
	 * else its {@code Sec-Fetch-Site}; a {@code POST} must name one.
	 */
	private static boolean sameOrigin(WebRequest webRequest, HttpServletRequest request,
		boolean keep)
	{
		String origin = webRequest.getHeader("Origin");
		if (origin != null)
		{
			try
			{
				URI uri = new URI(origin);
				String host = webRequest.getHeader("Host");
				String authority = uri.getRawAuthority();
				return host != null && authority != null && host.equalsIgnoreCase(authority) &&
					("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()));
			}
			catch (URISyntaxException e)
			{
				return false;
			}
		}
		String site = webRequest.getHeader("Sec-Fetch-Site");
		if (site != null)
		{
			return "same-origin".equals(site);
		}
		return !keep;
	}
}
