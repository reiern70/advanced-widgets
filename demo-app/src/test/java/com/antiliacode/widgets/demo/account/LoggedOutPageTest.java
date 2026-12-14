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
package com.antiliacode.widgets.demo.account;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.util.Locale;

import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.HomePage;
import com.antiliacode.widgets.demo.WicketApplication;

/**
 * The session guard of the demos: every page is guarded but the sign-in page and the signed-out
 * page, which links to the sign-in page.
 */
class LoggedOutPageTest extends WicketTestCase
{
	private static final String GUARD = "antilia-session-guard";

	@Override
	protected WicketApplication newApplication()
	{
		return new WicketApplication();
	}

	@Test
	void thePagesAreGuardedButTheSignInAndTheSignedOutPage()
	{
		tester.startPage(HomePage.class);
		assertTrue(tester.getLastResponseAsString().contains(GUARD));
		tester.startPage(SignInPage.class);
		assertFalse(tester.getLastResponseAsString().contains(GUARD));
		tester.startPage(LoggedOutPage.class);
		assertFalse(tester.getLastResponseAsString().contains(GUARD));
	}

	@Test
	void theSignedOutPageLinksToTheSignInPage()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(LoggedOutPage.class);
		tester.assertContains("<h1>Signed out</h1>");
		tester.clickLink("signIn");
		tester.assertRenderedPage(SignInPage.class);
	}
}
