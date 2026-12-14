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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.mock.MockApplication;
import org.apache.wicket.protocol.http.mock.MockServletContext;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.github.openjson.JSONObject;

/**
 * The session guard: every page carries its settings, but those that switch it off and the page a
 * session that ended goes to; the pages' questions are answered in the shared contract, the
 * keep-alive renews the session the cookie names, and a session whose time ran out ends.
 */
class SessionGuardTest
{
	private static final String MARKUP = "<html><head><title>x</title></head><body></body></html>";

	/** A page of the application. */
	public static class DeskPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container, Class<?> type)
		{
			return new StringResourceStream(MARKUP);
		}
	}

	/** A sign-in page, which switches the guard off. */
	public static class SignInPage extends DeskPage
	{
		private static final long serialVersionUID = 1L;

		public SignInPage()
		{
			SessionGuard.switchOff(this);
		}
	}

	/** The page a session that ended goes to. */
	public static class LoggedOutPage extends DeskPage
	{
		private static final long serialVersionUID = 1L;
	}

	private WicketTester tester;

	private SessionGuard guard;

	private Instant now = Instant.parse("2026-12-14T10:00:00Z");

	@BeforeEach
	void setUp()
	{
		guard = SessionGuard.endingAt(LoggedOutPage.class).warning(Duration.ofMinutes(1));
		tester = new WicketTester(new MockApplication()
		{
			@Override
			protected void init()
			{
				super.init();
				guard.install(this);
				mountPage("desk", DeskPage.class);
				mountPage("sign-in", SignInPage.class);
				mountPage("logged-out", LoggedOutPage.class);
			}
		});
		guard.activity().setClock(new Clock()
		{
			@Override
			public ZoneOffset getZone()
			{
				return ZoneOffset.UTC;
			}

			@Override
			public Clock withZone(java.time.ZoneId zone)
			{
				return this;
			}

			@Override
			public Instant instant()
			{
				return now;
			}
		});
		((MockServletContext)tester.getServletContext()).setSessionTimeout(5);
		tester.getSession().bind();
		tester.getHttpSession().setTemporary(false);
	}

	@AfterEach
	void tearDown()
	{
		tester.destroy();
	}

	private JSONObject settings()
	{
		Matcher meta = Pattern.compile("<meta name=\"antilia-session-guard\" content=\"([^\"]*)\"")
			.matcher(tester.getLastResponseAsString());
		if (!meta.find())
		{
			return null;
		}
		return new JSONObject(meta.group(1).replace("&quot;", "\"").replace("&lt;", "<")
			.replace("&gt;", ">").replace("&#039;", "'").replace("&amp;", "&"));
	}

	private JSONObject ask(String method, String origin)
	{
		tester.getRequest().setMethod(method);
		tester.getRequest().setHeader("Host", "localhost");
		if (origin != null)
		{
			tester.getRequest().setHeader("Origin", origin);
		}
		tester.executeUrl(SessionGuard.PATH);
		int status = tester.getLastResponse().getStatus();
		return status == 200 ? new JSONObject(tester.getLastResponseAsString())
			: new JSONObject().put("status", status);
	}

	@Test
	void everyPageCarriesTheSettingsButThoseThatSwitchItOffAndTheEndPage()
	{
		tester.startPage(DeskPage.class);
		JSONObject settings = settings();
		assertEquals(300, settings.getInt("seconds"));
		assertTrue(settings.getString("url").matches("/(.+/)?antilia/session"), settings.toString());
		assertTrue(settings.getString("end").matches("/(.+/)?logged-out"), settings.toString());
		JSONObject warning = settings.getJSONObject("warning");
		assertEquals(60, warning.getInt("seconds"));
		assertEquals("Your session is about to end", warning.getString("title"));
		assertEquals("Keep my session", warning.getString("keep"));
		assertTrue(tester.getLastResponseAsString().contains("antilia-session-guard.js"));
		assertFalse(tester.getLastResponseAsString().contains("<script>"), "no inline script");

		tester.startPage(SignInPage.class);
		assertNull(settings());
		tester.startPage(LoggedOutPage.class);
		assertNull(settings());
	}

	@Test
	void aWarningLongerThanTheTimeoutShowsAtHalfOfIt()
	{
		guard.warning(Duration.ofHours(1));
		tester.startPage(DeskPage.class);
		assertEquals(150, settings().getJSONObject("warning").getInt("seconds"));
		guard.warning(Duration.ZERO);
		tester.startPage(DeskPage.class);
		assertFalse(settings().has("warning"));
	}

	@Test
	void theQuestionTellsTheTimeLeftWithoutRenewingAndEndsTheSessionOnceItRanOut()
	{
		tester.startPage(DeskPage.class);
		now = now.plusSeconds(200);
		assertEquals(100, ask("GET", null).getInt("left"));
		now = now.plusSeconds(50);
		assertEquals(50, ask("GET", "http://localhost").getInt("left"), "the question did not renew");
		now = now.plusSeconds(60);
		assertTrue(ask("GET", null).getString("redirect").matches("/(.+/)?logged-out"));
	}

	@Test
	void theKeepAliveRenewsTheSessionTheCookieNamesFromTheOwnSiteOnly()
	{
		tester.startPage(DeskPage.class);
		now = now.plusSeconds(250);
		assertEquals(403, ask("POST", null).getInt("status"));
		assertEquals(403, ask("POST", "https://evil.example").getInt("status"));
		assertEquals(300, ask("POST", "http://localhost").getInt("left"));
		now = now.plusSeconds(250);
		assertEquals(50, ask("GET", null).getInt("left"));
		assertEquals(405, ask("PUT", "http://localhost").getInt("status"));
	}

	@Test
	void theGuardIsInstalledOnce()
	{
		assertThrows(IllegalStateException.class, () -> SessionGuard.endingAt(LoggedOutPage.class)
			.install(tester.getApplication()));
	}

	@Test
	void theSharedContractIsTheOneTheScriptsRead() throws Exception
	{
		JSONObject fixture = new JSONObject(Files.readString(Path.of("..", "frontend", "core", "src",
			"bails", "fixtures", "session-guard.json")));
		JSONObject answers = fixture.getJSONObject("answers");
		assertEquals(answers.getJSONObject("near").keySet(), java.util.Set.of("left"));
		assertEquals(answers.getJSONObject("ended").keySet(), java.util.Set.of("redirect"));
		tester.startPage(DeskPage.class);
		assertEquals(fixture.getJSONObject("settings").keySet(), settings().keySet());
		assertEquals(fixture.getJSONObject("settings").getJSONObject("warning").keySet(),
			settings().getJSONObject("warning").keySet());
	}
}
