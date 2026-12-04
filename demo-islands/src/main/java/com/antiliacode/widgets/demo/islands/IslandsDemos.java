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

import java.util.List;

import org.apache.wicket.islands.IslandSettings;
import org.apache.wicket.protocol.http.WebApplication;

import com.antiliacode.widgets.demo.DemoModule;
import com.antiliacode.widgets.demo.Demos.Demo;

/**
 * The demos of Wicket Islands (apache/wicket#1834), which Wicket has only from version 12 on: this
 * module is built against our own copy of Wicket with Islands, with the profile islands, and the
 * releases leave it out. Their names and descriptions are in the bundle of this class.
 */
public class IslandsDemos implements DemoModule
{
	@Override
	public List<Demo> demos()
	{
		return List.of(new Demo("islands", "examples", IslandsPage.class, false),
			new Demo("jsonTableIsland", "examples", JsonTableIslandPage.class, false));
	}

	@Override
	public void init(WebApplication application)
	{
		// Wicket Islands serves the modules build.mjs of frontend/islands builds, and the rows the
		// table islands load
		UsersEndpoints.register(IslandSettings.install(application).getPagelessEndpoints());
		application.mountPage("islands", IslandsPage.class);
		application.mountPage(JsonTableIslandPage.PATH, JsonTableIslandPage.class);
	}
}
