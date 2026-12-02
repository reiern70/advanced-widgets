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
import java.util.function.Supplier;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import org.apache.wicket.Page;
import org.apache.wicket.request.Url;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.resource.AbstractResource;
import org.apache.wicket.request.resource.IResource;
import org.apache.wicket.request.resource.ResourceReference;

import com.antiliacode.widgets.demo.account.SignInPage;
import com.antiliacode.widgets.demo.account.UploadGate;
import com.antiliacode.widgets.demo.admin.AdminPage;
import com.antiliacode.widgets.demo.resumable.DemoResumableUploads;
import com.antiliacode.widgets.demo.richtext.RichTextImages;

/**
 * Tells search engines what there is: {@code robots.txt}, which leaves out what is no page, and
 * {@code sitemap.xml}, the home page and every demo. What they name comes from the mounted pages,
 * so that a new demo is in the sitemap without more ado.
 */
public final class SearchEngines
{
	/** The path of the rules for robots. */
	public static final String ROBOTS_PATH = "robots.txt";

	/** The path of the list of pages. */
	public static final String SITEMAP_PATH = "sitemap.xml";

	/** The rules for robots. */
	public static final ResourceReference ROBOTS = reference("robots", "text/plain",
		SearchEngines::robots);

	/** The list of pages. */
	public static final ResourceReference SITEMAP = reference("sitemap", "application/xml",
		SearchEngines::sitemap);

	private SearchEngines()
	{
	}

	/**
	 * @param page
	 *            a mounted page
	 * @return its address in full, without the page of a session
	 */
	public static String addressOf(Class<? extends Page> page)
	{
		RequestCycle cycle = RequestCycle.get();
		return cycle.getUrlRenderer().renderFullUrl(Url.parse(cycle.urlFor(page, null)));
	}

	private static String robots()
	{
		// the pages may be asked for with the page of a session (?0), which they are redirected to:
		// their canonical address is told by the page
		Stream<String> paths = Stream.concat(Stream.of(AdminPage.class, SignInPage.class)
			.map(page -> RequestCycle.get().mapUrlFor(page, null).getPath()),
			Stream.of("api/", "captcha", "files/", AliveResource.PATH, UploadGate.UPLOADS_PATH + "/",
				RichTextImages.PATH, DemoResumableUploads.PATH));
		return "User-agent: *\n" + paths.map(path -> "Disallow: /" + path + "\n")
			.collect(Collectors.joining()) + "\nSitemap: " +
			RequestCycle.get().getUrlRenderer().renderFullUrl(Url.parse(
				RequestCycle.get().urlFor(SITEMAP, null))) + "\n";
	}

	private static String sitemap()
	{
		List<Class<? extends Page>> pages = Stream.concat(Stream.of(HomePage.class),
			Demos.all().stream().map(Demos.Demo::page)).toList();
		return "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n" +
			"<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">\n" +
			pages.stream().map(page -> "\t<url><loc>" + addressOf(page) + "</loc></url>\n")
				.collect(Collectors.joining()) + "</urlset>\n";
	}

	private static ResourceReference reference(String name, String type, Supplier<String> text)
	{
		return new ResourceReference(SearchEngines.class, name)
		{
			private static final long serialVersionUID = 1L;

			@Override
			public IResource getResource()
			{
				return new AbstractResource()
				{
					private static final long serialVersionUID = 1L;

					@Override
					protected ResourceResponse newResourceResponse(Attributes attributes)
					{
						ResourceResponse response = new ResourceResponse();
						response.setContentType(type);
						response.setTextEncoding("UTF-8");
						response.setCacheDuration(java.time.Duration.ofHours(1));
						String body = text.get();
						response.setWriteCallback(new WriteCallback()
						{
							@Override
							public void writeData(Attributes attributes)
							{
								attributes.getResponse().write(body);
							}
						});
						return response;
					}
				};
			}
		};
	}
}
