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

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.List;

import org.eclipse.jetty.ee10.webapp.WebAppContext;
import org.eclipse.jetty.util.resource.ResourceFactory;

/**
 * The folders of the web application the tests run and read, the first one that has a file
 * winning: src/main/webapp of the module being built, or those of the system property
 * {@value #PROPERTY}, separated by commas. demo-islands sets it to its own folder and demo-app's,
 * as its WAR lays the one over the other, so the tests of demo-app run there too.
 */
public final class Webapp
{
	/** The system property naming the folders. */
	public static final String PROPERTY = "antilia-widgets.webapps";

	private Webapp()
	{
	}

	/**
	 * @return the folders, the first one winning
	 */
	public static List<Path> folders()
	{
		String folders = System.getProperty(PROPERTY, "");
		if (folders.isBlank())
		{
			return List.of(Path.of(System.getProperty("basedir", "."), "src", "main", "webapp"));
		}
		return Arrays.stream(folders.split(","))
			.map(String::strip)
			.filter(folder -> !folder.isEmpty())
			.map(Path::of)
			.toList();
	}

	/**
	 * @param path
	 *            the path of a file in the web application, such as {@code WEB-INF/web.xml}
	 * @return the file, in the first folder that has it, or in the first folder if none has
	 */
	public static Path file(String path)
	{
		List<Path> folders = folders();
		return folders.stream()
			.map(folder -> folder.resolve(path))
			.filter(Files::exists)
			.findFirst()
			.orElse(folders.get(0).resolve(path));
	}

	/**
	 * Serves the folders from a web application of Jetty.
	 *
	 * @param web
	 *            the web application
	 */
	public static void serve(WebAppContext web)
	{
		List<Path> folders = folders();
		if (folders.size() == 1)
		{
			web.setWar(folders.get(0).toString());
		}
		else
		{
			web.setBaseResource(ResourceFactory.combine(folders.stream()
				.map(folder -> ResourceFactory.root().newResource(folder))
				.toList()));
		}
	}
}
