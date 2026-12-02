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

import java.util.List;
import java.util.Locale;

import org.apache.wicket.Application;
import org.apache.wicket.MetaDataKey;
import org.apache.wicket.RuntimeConfigurationType;
import org.apache.wicket.Session;
import org.apache.wicket.protocol.http.WebApplication;
import org.apache.wicket.request.IRequestHandler;
import org.apache.wicket.request.cycle.IRequestCycleListener;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.http.flow.AbortWithHttpErrorCodeException;

import com.antiliacode.widgets.demo.DemoSession;
import com.antiliacode.widgets.demo.resumable.DemoResumableUploads;
import com.antiliacode.widgets.demo.richtext.RichTextImages;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Takes files only from a session that showed there is a person, by answering the {@link Captcha}
 * of the {@link UploadGatePanel} once; a request with files from any other is answered 403 before
 * its body is read. The demos are open to everybody, so that this, rather than signing in, keeps
 * robots from filling the server: whatever the way of the file, a form, Ajax, a resource or a chunk
 * of a resumable upload.
 * <p>
 * Open to everybody in development, and when the web application has the init parameter
 * {@value #OPEN_PARAMETER} set to {@code true}, as the browser tests have it: they run in
 * deployment, as production does, whose {@code web.xml} never sets it. The system property of that
 * name is ignored in deployment, see {@link com.antiliacode.widgets.demo.DevelopmentSwitches}.
 */
public class UploadGate implements IRequestCycleListener
{
	/** The init parameter of the web application taking uploads without the captcha. */
	public static final String OPEN_PARAMETER = "antilia-widgets.open-uploads";

	/** The path the files of the upload demo are sent to. */
	public static final String UPLOADS_PATH = "uploads";

	/** Where files are sent other than in a multipart body of a page: below these paths. */
	private static final List<String> PATHS = List.of(UPLOADS_PATH, RichTextImages.PATH,
		DemoResumableUploads.PATH);

	/** Whether the request was refused. */
	private static final MetaDataKey<Boolean> REFUSED = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	/** The methods that bring no files, nor change any. */
	private static final List<String> SAFE = List.of("GET", "HEAD", "OPTIONS");

	/**
	 * @return whether the session of the request may send files
	 */
	public static boolean isOpen()
	{
		if (isOpenToEverybody())
		{
			return true;
		}
		return Session.exists() && (DemoSession.get().isPerson() || DemoSession.get().isAdmin());
	}

	/**
	 * @return whether files are taken without the captcha, in development or with the init parameter
	 *         {@value #OPEN_PARAMETER} of the web application
	 */
	public static boolean isOpenToEverybody()
	{
		Application application = Application.get();
		return application.getConfigurationType() == RuntimeConfigurationType.DEVELOPMENT ||
			application instanceof WebApplication web && web.getServletContext() != null &&
				Boolean.parseBoolean(web.getServletContext().getInitParameter(OPEN_PARAMETER));
	}

	@Override
	public void onRequestHandlerResolved(RequestCycle cycle, IRequestHandler handler)
	{
		// the refusal is a handler too: refused again, it would be so for good
		if (cycle.getMetaData(REFUSED) == null &&
			cycle.getRequest().getContainerRequest() instanceof HttpServletRequest request &&
			bringsFiles(request.getMethod(), request.getContentType(),
				cycle.getRequest().getUrl().getPath()) &&
			!isOpen())
		{
			cycle.setMetaData(REFUSED, Boolean.TRUE);
			throw new AbortWithHttpErrorCodeException(HttpServletResponse.SC_FORBIDDEN,
				"Type the letters of the image first");
		}
	}

	/**
	 * @param method
	 *            the method of a request, {@code null} for the message of a websocket
	 * @param contentType
	 *            the type of its body, {@code null} without one
	 * @param path
	 *            its path below the application
	 * @return whether it brings files
	 */
	static boolean bringsFiles(String method, String contentType, String path)
	{
		if (method == null || SAFE.contains(method))
		{
			return false;
		}
		return contentType != null &&
			contentType.strip().toLowerCase(Locale.ROOT).startsWith("multipart/") ||
			PATHS.stream().anyMatch(each -> path.equals(each) || path.startsWith(each + "/"));
	}
}
