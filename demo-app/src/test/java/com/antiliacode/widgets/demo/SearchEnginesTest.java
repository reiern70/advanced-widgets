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

import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.dropdown.DropdownPage;

/**
 * What search engines ask for, which needs no session.
 */
class SearchEnginesTest
{
	private WicketTester tester;

	@BeforeEach
	void start()
	{
		tester = new WicketTester(new WicketApplication());
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	@Test
	void theRobotsAreToldWhatIsNoPage()
	{
		tester.executeUrl(SearchEngines.ROBOTS_PATH);

		assertEquals(200, tester.getLastResponse().getStatus());
		String robots = tester.getLastResponseAsString();
		assertTrue(robots.startsWith("User-agent: *\n"), robots);
		for (String path : new String[] { "/admin", "/sign-in", "/api/", "/uploads/",
			"/rich-text-images", "/resumable-uploads" })
		{
			assertTrue(robots.contains("Disallow: " + path + "\n"), path + " in " + robots);
		}
		assertTrue(Pattern.compile("\nSitemap: http://[^\n]*/sitemap.xml\n").matcher(robots).find(),
			robots);
		// none keeps a page from being found
		for (Demos.Demo demo : Demos.all())
		{
			String path = "/" + tester.getRequestCycle().mapUrlFor(demo.page(), null).getPath();
			assertFalse(robots.lines().filter(line -> line.startsWith("Disallow: "))
				.anyMatch(line -> path.startsWith(line.substring("Disallow: ".length()))), path);
		}
		assertTrue(tester.getSession().isTemporary());
	}

	@Test
	void theSitemapHasTheHomePageAndEveryDemoByItsMount()
	{
		tester.executeUrl(SearchEngines.SITEMAP_PATH);

		assertEquals(200, tester.getLastResponse().getStatus());
		String sitemap = tester.getLastResponseAsString();
		Matcher loc = Pattern.compile("<loc>(http://[^<]*)</loc>").matcher(sitemap);
		int found = 0;
		while (loc.find())
		{
			assertFalse(loc.group(1).contains("?"), loc.group(1));
			found++;
		}
		assertEquals(Demos.all().size() + 1, found, sitemap);
		assertTrue(sitemap.contains("/dropdown</loc>"), sitemap);
		assertTrue(tester.getSession().isTemporary());
	}

	@Test
	void aDemoTellsItsAddressWithoutThePageOfTheSession()
	{
		tester.startPage(DropdownPage.class);

		assertTrue(Pattern.compile("<link rel=\"canonical\" href=\"http://[^\"?]*/dropdown\">")
			.matcher(tester.getLastResponseAsString()).find(), tester.getLastResponseAsString());
		tester.assertContains("navigator.sendBeacon");
	}
}
