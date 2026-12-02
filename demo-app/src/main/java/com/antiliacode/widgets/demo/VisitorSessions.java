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

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Comparator;
import java.util.Deque;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

import org.apache.wicket.Application;
import org.apache.wicket.Session;
import org.apache.wicket.protocol.http.servlet.ServletWebRequest;
import org.apache.wicket.request.Request;
import org.apache.wicket.request.cycle.IRequestCycleListener;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.http.WebResponse;
import org.apache.wicket.request.http.flow.AbortWithHttpErrorCodeException;
import org.apache.wicket.session.ISessionStore;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;

/**
 * Keeps the sessions of the visitors within what the server holds, now that a demo opens without
 * signing in: a robot keeping no cookies gets a new session with every demo it asks for.
 * <ul>
 * <li>An address gets {@value #MAXIMUM_NEW} new sessions within {@link #NEW_WITHIN}; more are
 * answered 429, and it goes on with those it has.</li>
 * <li>A session lasts {@link #UNSEEN_TIMEOUT} without a request until a script of its page
 * answered, see {@link AliveResource}, or sent an Ajax request: a robot that only loads pages leaves
 * it soon. Then it lasts {@link WicketApplication#SESSION_TIMEOUT}.</li>
 * <li>{@value #MAXIMUM} sessions at most: a new one takes the place of one no script answered from,
 * else of any, the one idle longest, which ends.</li>
 * </ul>
 * The machine itself (loopback), as in development and the browser tests, is not limited. Kept in
 * memory only; an address is forgotten {@link #NEW_WITHIN} after its last new session.
 */
public class VisitorSessions implements ISessionStore.BindListener, IRequestCycleListener
{
	/** The most sessions at once. */
	public static final int MAXIMUM = 100;

	/** The new sessions an address gets within {@link #NEW_WITHIN}. */
	public static final int MAXIMUM_NEW = 20;

	/** The time the new sessions of an address are counted in. */
	public static final Duration NEW_WITHIN = Duration.ofMinutes(10);

	/** How long a session lasts without a request until a script of its page answered. */
	public static final Duration UNSEEN_TIMEOUT = Duration.ofMinutes(1);

	/** The most addresses remembered, the ones with a new session least recently going first. */
	static final int MAXIMUM_ADDRESSES = 10_000;

	/** A session: its last request, and whether a script of its page answered. */
	private record Visitor(HttpSession session, Instant seen, boolean script)
	{
	}

	private final Map<String, Visitor> visitors = new HashMap<>();

	/** When the sessions of each address were new. */
	private final Map<String, Deque<Instant>> addresses = new LinkedHashMap<>(16, 0.75f, true)
	{
		private static final long serialVersionUID = 1L;

		@Override
		protected boolean removeEldestEntry(Map.Entry<String, Deque<Instant>> eldest)
		{
			return size() > MAXIMUM_ADDRESSES;
		}
	};

	private final Clock clock;

	public VisitorSessions()
	{
		this(Clock.systemUTC());
	}

	/**
	 * @param clock
	 *            the clock of the requests, which tests move on
	 */
	VisitorSessions(Clock clock)
	{
		this.clock = clock;
	}

	/**
	 * @return the sessions of the running application
	 */
	public static VisitorSessions get()
	{
		return ((WicketApplication)Application.get()).getVisitorSessions();
	}

	@Override
	public void bindingSession(Request request, Session newSession)
	{
		if (!(request.getContainerRequest() instanceof HttpServletRequest servlet))
		{
			return;
		}
		HttpSession session = servlet.getSession(false);
		if (session == null)
		{
			return;
		}
		if (!isNewAllowed(servlet.getRemoteAddr()))
		{
			session.invalidate();
			RequestCycle cycle = RequestCycle.get();
			if (cycle != null && cycle.getResponse() instanceof WebResponse response)
			{
				response.setHeader("Retry-After", String.valueOf(NEW_WITHIN.toSeconds()));
			}
			throw new AbortWithHttpErrorCodeException(429, "Too many sessions");
		}
		add(session);
	}

	/**
	 * Counts a new session of an address, if it may have one.
	 *
	 * @param address
	 *            the address of the client, {@code null} if unknown
	 * @return whether it may
	 */
	synchronized boolean isNewAllowed(String address)
	{
		if (address == null || RequestLimitFilter.isLoopback(address))
		{
			return true;
		}
		Instant now = clock.instant();
		Instant from = now.minus(NEW_WITHIN);
		// those of long ago are forgotten, the ones least recently counted come first
		addresses.values().removeIf(times -> times.getLast().isBefore(from));
		Deque<Instant> times = addresses.computeIfAbsent(address, key -> new ArrayDeque<>());
		times.removeIf(time -> time.isBefore(from));
		if (times.size() >= MAXIMUM_NEW)
		{
			return false;
		}
		times.addLast(now);
		return true;
	}

	/**
	 * Takes a new session, another one ending when there are {@value #MAXIMUM}.
	 *
	 * @param session
	 *            the session
	 */
	void add(HttpSession session)
	{
		HttpSession ended = null;
		synchronized (this)
		{
			// those that ended without being told
			Instant old = clock.instant().minus(WicketApplication.SESSION_TIMEOUT);
			visitors.values().removeIf(each -> each.seen().isBefore(old));
			if (visitors.size() >= MAXIMUM)
			{
				Optional<Map.Entry<String, Visitor>> idle = visitors.entrySet().stream()
					.min(Comparator.comparing((Map.Entry<String, Visitor> each) -> each.getValue()
						.script()).thenComparing(each -> each.getValue().seen()));
				ended = idle.map(each -> visitors.remove(each.getKey())).orElseThrow().session();
			}
			visitors.put(session.getId(), new Visitor(session, clock.instant(), false));
		}
		session.setMaxInactiveInterval((int)UNSEEN_TIMEOUT.toSeconds());
		if (ended != null)
		{
			// outside of the lock: the end of a session is told, see ended()
			try
			{
				ended.invalidate();
			}
			catch (IllegalStateException e)
			{
				// it ended meanwhile
			}
		}
	}

	/**
	 * Counts a request of a session.
	 *
	 * @param session
	 *            the session
	 * @param script
	 *            whether a script of its page sent it
	 */
	void seen(HttpSession session, boolean script)
	{
		boolean first;
		synchronized (this)
		{
			Visitor before = visitors.get(session.getId());
			first = script && (before == null || !before.script());
			// under its id of now, which signing in changes
			visitors.values().removeIf(each -> each.session() == session);
			visitors.put(session.getId(), new Visitor(session, clock.instant(),
				script || before != null && before.script()));
		}
		if (first)
		{
			session.setMaxInactiveInterval((int)WicketApplication.SESSION_TIMEOUT.toSeconds());
		}
	}

	/**
	 * Forgets a session that ended.
	 *
	 * @param id
	 *            its id
	 */
	public synchronized void ended(String id)
	{
		visitors.remove(id);
	}

	/**
	 * @return how many sessions there are now
	 */
	public synchronized int count()
	{
		return visitors.size();
	}

	/**
	 * @return how many of them a script of their page answered from
	 */
	public synchronized int countOfScripts()
	{
		return (int)visitors.values().stream().filter(Visitor::script).count();
	}

	@Override
	public void onBeginRequest(RequestCycle cycle)
	{
		// not the messages of a websocket, whose session may have ended
		if (cycle.getRequest() instanceof ServletWebRequest request)
		{
			HttpSession session = request.getContainerRequest().getSession(false);
			if (session != null)
			{
				seen(session, request.isAjax());
			}
		}
	}
}
