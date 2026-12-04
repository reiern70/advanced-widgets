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
package com.antiliacode.widgets.demo.islands;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Locale;

import org.apache.wicket.Localizer;
import org.apache.wicket.Page;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.DemoModule;
import com.antiliacode.widgets.demo.Demos;
import com.antiliacode.widgets.demo.Demos.Demo;
import com.antiliacode.widgets.demo.WicketApplication;

/**
 * The demos of this module come into the demo application through {@link DemoModule}: in the list,
 * after the address book, the other demo of their category, with their names and their pages.
 */
class IslandsDemosTest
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
	void isTheModuleOnTheClassPath()
	{
		assertEquals(List.of(IslandsDemos.class),
			DemoModule.all().stream().map(Object::getClass).toList());
	}

	@Test
	void followsTheAddressBook()
	{
		assertEquals(List.of("contacts", "islands", "jsonTableIsland", "jsonTable"),
			Demos.all().stream().limit(4).map(Demo::id).toList());
		assertEquals("examples", Demos.of(JsonTableIslandPage.class).orElseThrow().category());
	}

	@Test
	void namesItsDemosInEveryLanguage()
	{
		Localizer localizer = tester.getApplication().getResourceSettings().getLocalizer();
		Demo islands = Demos.of(IslandsPage.class).orElseThrow();
		Demo tables = Demos.of(JsonTableIslandPage.class).orElseThrow();

		assertEquals("Islands", localizer.getString(islands.nameKey(), null, null,
			Locale.ENGLISH, null, ""));
		assertEquals("Inseln", localizer.getString(islands.nameKey(), null, null,
			Locale.GERMAN, null, ""));
		assertEquals("Islas con grid JSON", localizer.getString(tables.nameKey(), null, null,
			Locale.of("es"), null, ""));
	}

	@Test
	void mountsItsPages()
	{
		tester.startPage(IslandsPage.class);
		tester.assertRenderedPage(IslandsPage.class);
		assertEquals("islands", path(IslandsPage.class));
		assertEquals(JsonTableIslandPage.PATH, path(JsonTableIslandPage.class));
	}

	private String path(Class<? extends Page> page)
	{
		return tester.getRequestCycle().urlFor(page, null).toString().replace("./", "");
	}
}
