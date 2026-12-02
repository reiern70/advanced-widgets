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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Duration;
import java.util.ArrayList;
import java.util.List;

import org.apache.wicket.protocol.http.mock.MockHttpSession;
import org.apache.wicket.protocol.http.mock.MockServletContext;
import org.junit.jupiter.api.Test;

/**
 * The sessions of the visitors: so many new ones of an address, so many in all, and short ones until
 * a script answers.
 */
class VisitorSessionsTest
{
	private final TestClock clock = new TestClock();

	private final VisitorSessions sessions = new VisitorSessions(clock);

	private final MockServletContext context = new MockServletContext(null, null);

	/** The sessions that ended. */
	private final List<String> ended = new ArrayList<>();

	private MockHttpSession session(String id)
	{
		return new MockHttpSession(context)
		{
			private static final long serialVersionUID = 1L;

			/** Wicket's mock keeps none. */
			private int interval;

			@Override
			public String getId()
			{
				return id;
			}

			@Override
			public int getMaxInactiveInterval()
			{
				return interval;
			}

			@Override
			public void setMaxInactiveInterval(int interval)
			{
				this.interval = interval;
			}

			@Override
			public void invalidate()
			{
				ended.add(id);
			}
		};
	}

	@Test
	void anAddressGetsSoManyNewSessionsWithinTenMinutes()
	{
		for (int i = 0; i < VisitorSessions.MAXIMUM_NEW; i++)
		{
			assertTrue(sessions.isNewAllowed("203.0.113.7"), "session " + i);
		}
		assertFalse(sessions.isNewAllowed("203.0.113.7"));
		// another address is not limited
		assertTrue(sessions.isNewAllowed("198.51.100.1"));

		clock.advance(VisitorSessions.NEW_WITHIN.plusSeconds(1));
		assertTrue(sessions.isNewAllowed("203.0.113.7"));
	}

	@Test
	void theMachineItselfIsNotLimited()
	{
		for (int i = 0; i < 3 * VisitorSessions.MAXIMUM_NEW; i++)
		{
			assertTrue(sessions.isNewAllowed("127.0.0.1"));
		}
	}

	@Test
	void aSessionLastsAMinuteUntilAScriptAnswers()
	{
		MockHttpSession session = session("one");
		sessions.add(session);
		assertEquals(60, session.getMaxInactiveInterval());

		// a page, as a robot loads it
		sessions.seen(session, false);
		assertEquals(60, session.getMaxInactiveInterval());
		assertEquals(0, sessions.countOfScripts());

		sessions.seen(session, true);
		assertEquals(WicketApplication.SESSION_TIMEOUT.toSeconds(),
			session.getMaxInactiveInterval());
		assertEquals(1, sessions.countOfScripts());
	}

	@Test
	void beyondTheMostTheOneIdleLongestWithoutAScriptEnds()
	{
		MockHttpSession person = session("person");
		sessions.add(person);
		sessions.seen(person, true);
		for (int i = 1; i < VisitorSessions.MAXIMUM; i++)
		{
			clock.advance(Duration.ofMillis(100));
			sessions.add(session("robot-" + i));
		}
		assertEquals(VisitorSessions.MAXIMUM, sessions.count());

		sessions.add(session("new"));

		// the person is idle longer, but a script answered
		assertEquals(List.of("robot-1"), ended);
		assertEquals(VisitorSessions.MAXIMUM, sessions.count());
	}

	@Test
	void aSessionThatEndsIsForgotten()
	{
		sessions.add(session("one"));
		sessions.ended("one");
		assertEquals(0, sessions.count());
	}

	@Test
	void aSessionThatEndedUntoldIsForgottenWithTheNextNewOne()
	{
		sessions.add(session("one"));
		clock.advance(WicketApplication.SESSION_TIMEOUT.plusSeconds(1));
		sessions.add(session("two"));

		assertEquals(1, sessions.count());
	}
}
