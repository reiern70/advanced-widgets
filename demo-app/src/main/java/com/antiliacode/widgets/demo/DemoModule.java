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

import java.util.List;
import java.util.ServiceLoader;

import org.apache.wicket.protocol.http.WebApplication;

/**
 * Demos that a module of their own brings to the demo application, such as those of Wicket Islands
 * in demo-islands, which needs a Wicket the default build does not have. The module names its
 * class in {@code META-INF/services/com.antiliacode.widgets.demo.DemoModule}:
 * <ul>
 * <li>{@link Demos} adds its demos, each after the last demo of its category;</li>
 * <li>{@link WicketApplication} finds their texts in the bundle of its class, such as
 * {@code IslandsDemos.properties.xml}, under the keys {@link Demos.Demo} gives, and calls
 * {@link #init(WebApplication)} as it starts.</li>
 * </ul>
 */
public interface DemoModule
{
	/**
	 * @return the demos of the module, in order
	 */
	List<Demos.Demo> demos();

	/**
	 * Mounts the pages of the module and sets up what they need, as the application starts.
	 *
	 * @param application
	 *            the application starting
	 */
	void init(WebApplication application);

	/**
	 * @return the modules on the class path, new instances: {@link Demos} asks once, and
	 *         {@link WicketApplication} once as it starts
	 */
	static List<DemoModule> all()
	{
		return ServiceLoader.load(DemoModule.class, DemoModule.class.getClassLoader()).stream()
			.map(ServiceLoader.Provider::get)
			.toList();
	}
}
