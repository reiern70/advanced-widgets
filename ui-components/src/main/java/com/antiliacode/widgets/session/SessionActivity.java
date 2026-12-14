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

import java.io.IOException;
import java.time.Clock;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

import org.apache.wicket.Application;
import org.apache.wicket.MetaDataKey;
import org.apache.wicket.protocol.ws.WebSocketSettings;
import org.apache.wicket.protocol.ws.api.IWebSocketConnection;
import org.apache.wicket.protocol.ws.api.WebSocketRequest;
import org.apache.wicket.request.cycle.IRequestCycleListener;
import org.apache.wicket.request.cycle.RequestCycle;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

/**
 * When each session's last request came, other than the guard's own and the web sockets'
 * messages, which do not keep a session in the servlet container: the guard's clock of the
 * sessions' ends. Once a session that ended by its time goes, its end is pushed to the web sockets
 * of its pages.
 */
final class SessionActivity implements IRequestCycleListener
{
	private static final Logger LOG = LoggerFactory.getLogger(SessionActivity.class);

	/** The push of a session's end, which the page's script knows. */
	static final String ENDED = "{\"antiliaSession\":\"ended\"}";

	private static final MetaDataKey<String> BEGUN = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	/** When a session was last seen, in milliseconds, and its timeout, in seconds. */
	record Seen(long at, int timeout)
	{
		long left(long now)
		{
			return at + timeout * 1000L - now;
		}
	}

	private final Application application;

	private final Map<String, Seen> sessions = new ConcurrentHashMap<>();

	private Clock clock = Clock.systemUTC();

	SessionActivity(Application application)
	{
		this.application = application;
	}

	void setClock(Clock clock)
	{
		this.clock = clock;
	}

	long now()
	{
		return clock.millis();
	}

	@Override
	public void onBeginRequest(RequestCycle cycle)
	{
		if (counts(cycle))
		{
			HttpSession session = session(cycle);
			if (session != null)
			{
				cycle.setMetaData(BEGUN, session.getId());
				seen(session);
			}
		}
	}

	@Override
	public void onEndRequest(RequestCycle cycle)
	{
		if (counts(cycle))
		{
			HttpSession session = session(cycle);
			String begun = cycle.getMetaData(BEGUN);
			// a sign-in gives the session a new id
			if (begun != null && (session == null || !begun.equals(session.getId())))
			{
				sessions.remove(begun);
			}
			if (session != null)
			{
				seen(session);
			}
		}
	}

	/**
	 * @param session a session that lives
	 * @return when it was last seen, now if it never was
	 */
	Seen seen(HttpSession session)
	{
		Seen seen = new Seen(now(), timeout(session));
		sessions.put(session.getId(), seen);
		return seen;
	}

	/**
	 * @param session a session that lives
	 * @return when it was last seen; now, the first time
	 */
	Seen lastSeen(HttpSession session)
	{
		Seen seen = sessions.get(session.getId());
		return seen != null ? seen : seen(session);
	}

	/**
	 * The session of {@code id} went: when its time ran out, its end is pushed to its pages.
	 *
	 * @param id the session's id
	 */
	void ended(String id)
	{
		Seen seen = sessions.remove(id);
		if (seen == null || seen.timeout() <= 0 || seen.left(now()) > 1000)
		{
			return;
		}
		WebSocketSettings settings = WebSocketSettings.Holder.get(application);
		for (IWebSocketConnection connection : settings.getConnectionRegistry()
			.getConnections(application, id))
		{
			if (connection.isOpen())
			{
				try
				{
					connection.sendMessage(ENDED);
				}
				catch (IOException | RuntimeException e)
				{
					LOG.debug("the end of a session was not pushed to one of its pages", e);
				}
			}
		}
	}

	/**
	 * @param session a session
	 * @return its timeout in seconds: its own, or the container's when it has none of its own
	 *         (zero); zero when it never ends
	 */
	static int timeout(HttpSession session)
	{
		int own = session.getMaxInactiveInterval();
		return own != 0 ? Math.max(own, 0) : Math.max(session.getServletContext().getSessionTimeout(), 0) * 60;
	}

	int size()
	{
		return sessions.size();
	}

	private static boolean counts(RequestCycle cycle)
	{
		if (cycle.getRequest() instanceof WebSocketRequest)
		{
			return false;
		}
		String path = cycle.getRequest().getUrl().getPath();
		return !path.equals(SessionGuard.PATH) && !path.endsWith("/" + SessionGuard.PATH);
	}

	private static HttpSession session(RequestCycle cycle)
	{
		Object request = cycle.getRequest().getContainerRequest();
		return request instanceof HttpServletRequest servlet ? servlet.getSession(false) : null;
	}
}
