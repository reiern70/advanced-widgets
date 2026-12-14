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

import java.time.Duration;
import java.util.Objects;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.MetaDataKey;
import org.apache.wicket.Page;
import org.apache.wicket.protocol.http.WebApplication;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.util.io.IClusterable;
import org.apache.wicket.util.lang.Args;

/**
 * Guards the sessions of every page of an application, installed once on the application: the
 * end of a session is pushed over the pages' web sockets, or found by the pages, and the browser
 * goes to the application's page for it, a page of its own or its sign-in page with a parameter it
 * shows a message for. A while before the end, the page shows a warning over itself with a
 * count-down and a button that keeps the session; while files go, the page keeps the session and
 * does not warn. A page switches the guard off with {@link #switchOff(Page)}.
 *
 * <pre>
 * SessionGuard.endingAt(LoggedOutPage.class).warning(Duration.ofMinutes(1)).install(this);
 * </pre>
 *
 * The warning's texts are the strings {@code antilia.sessionGuard.title},
 * {@code antilia.sessionGuard.message} and {@code antilia.sessionGuard.keep}, which the
 * application's own properties replace.
 */
public final class SessionGuard implements IClusterable
{
	private static final long serialVersionUID = 1L;

	/** Where the pages ask about their session, and keep it. */
	public static final String PATH = "antilia/session";

	private static final MetaDataKey<SessionGuard> GUARD = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	private static final MetaDataKey<Boolean> OFF = new MetaDataKey<>()
	{
		private static final long serialVersionUID = 1L;
	};

	private final Class<? extends Page> page;

	private final PageParameters parameters;

	private Duration warning = Duration.ofMinutes(2);

	private transient SessionActivity activity;

	private SessionGuard(Class<? extends Page> page, PageParameters parameters)
	{
		this.page = Args.notNull(page, "page");
		this.parameters = parameters;
	}

	/**
	 * @param page the page the browser goes to once the session ended
	 * @return a guard that warns two minutes before the end
	 */
	public static SessionGuard endingAt(Class<? extends Page> page)
	{
		return new SessionGuard(page, null);
	}

	/**
	 * @param page the page the browser goes to once the session ended, such as the sign-in page
	 * @param parameters its parameters, such as one it shows a message for
	 * @return a guard that warns two minutes before the end
	 */
	public static SessionGuard endingAt(Class<? extends Page> page, PageParameters parameters)
	{
		return new SessionGuard(page, parameters);
	}

	/**
	 * @param warning how long before the end the warning shows; none when zero. One as long as the
	 *            session's timeout or longer shows at half of it.
	 * @return this guard
	 */
	public SessionGuard warning(Duration warning)
	{
		Args.notNull(warning, "warning");
		Args.isFalse(warning.isNegative(), "the warning cannot be negative");
		this.warning = warning;
		return this;
	}

	/**
	 * Installs the guard on {@code application}: every page it renders whole gets it, and
	 * {@link #PATH} answers the pages.
	 *
	 * @param application the application, in its {@code init()}
	 */
	public void install(WebApplication application)
	{
		Args.notNull(application, "application");
		if (application.getMetaData(GUARD) != null)
		{
			throw new IllegalStateException("the session guard is installed already");
		}
		activity = new SessionActivity(application);
		application.setMetaData(GUARD, this);
		application.getRequestCycleListeners().add(activity);
		application.getSessionStore().registerUnboundListener(activity::ended);
		application.getComponentInstantiationListeners().add(SessionGuard::guard);
		application.mountResource(PATH, SessionGuardResource.REFERENCE);
	}

	/**
	 * Switches the guard off for {@code page}, as a sign-in page or the page a session that ended
	 * goes to: it neither warns, nor watches its session, nor follows the push of its end.
	 *
	 * @param page the page
	 */
	public static void switchOff(Page page)
	{
		Args.notNull(page, "page").setMetaData(OFF, Boolean.TRUE);
	}

	/**
	 * @param page a page
	 * @return whether the guard watches {@code page}: it is installed, and the page is not the one
	 *         a session that ended goes to, nor did it switch the guard off
	 */
	public static boolean guards(Page page)
	{
		SessionGuard guard = get(page.getApplication());
		return guard != null && !Boolean.TRUE.equals(page.getMetaData(OFF)) &&
			!guard.page.equals(page.getClass());
	}

	/**
	 * @param application an application
	 * @return its guard, {@code null} when none is installed
	 */
	public static SessionGuard get(Application application)
	{
		return application.getMetaData(GUARD);
	}

	Class<? extends Page> getPage()
	{
		return page;
	}

	PageParameters getParameters()
	{
		return parameters;
	}

	/**
	 * @param timeout the session's timeout, in seconds
	 * @return the seconds before the end the warning shows, zero for none
	 */
	long warningSeconds(long timeout)
	{
		long seconds = warning.toSeconds();
		return seconds >= timeout ? timeout / 2 : seconds;
	}

	SessionActivity activity()
	{
		return Objects.requireNonNull(activity, "the session guard is not installed");
	}

	private static void guard(Component component)
	{
		if (component instanceof Page page)
		{
			page.add(new SessionGuardBehavior());
		}
	}
}
