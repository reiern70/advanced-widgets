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

import org.apache.wicket.Component;
import org.apache.wicket.RestartResponseException;
import org.apache.wicket.Application;
import org.apache.wicket.authorization.Action;
import org.apache.wicket.authorization.IAuthorizationStrategy;
import org.apache.wicket.authorization.IUnauthorizedComponentInstantiationListener;
import org.apache.wicket.request.component.IRequestableComponent;
import org.apache.wicket.request.cycle.RequestCycle;
import org.apache.wicket.request.mapper.parameter.PageParameters;

import com.antiliacode.widgets.demo.DemoSession;
import com.antiliacode.widgets.demo.admin.AdminPage;

/**
 * Keeps the {@link AdminPage} for the administrator; every other page, the demos too, is for
 * everybody. Anybody else opening it is sent to the {@link SignInPage}, the page in its parameter
 * {@value SignInPage#TO} rather than in a session. An administration opened before the session
 * stopped being the administrator's, by signing out say, neither renders again nor answers: Wicket
 * checks a page when it makes one, not when it shows it again.
 */
public class AdminAuthorization extends IAuthorizationStrategy.AllowAllAuthorizationStrategy
	implements IUnauthorizedComponentInstantiationListener
{
	@Override
	public <T extends IRequestableComponent> boolean isInstantiationAuthorized(
		Class<T> componentClass)
	{
		return !AdminPage.class.isAssignableFrom(componentClass) || DemoSession.get().isAdmin();
	}

	@Override
	public boolean isActionAuthorized(Component component, Action action)
	{
		// the page itself: whatever is in it renders and answers only when it does
		return !(component instanceof AdminPage) || DemoSession.get().isAdmin();
	}

	@Override
	public void onUnauthorizedInstantiation(Component component)
	{
		turnAway();
	}

	/**
	 * Sends whoever is not the administrator to the {@link SignInPage}, and back after signing in.
	 */
	public static void turnAway()
	{
		if (DemoSession.get().isSignedIn())
		{
			throw new RestartResponseException(
				Application.get().getApplicationSettings().getAccessDeniedPage());
		}
		// the page asked for goes in a parameter, not in the session, which a visitor who does
		// not sign in never gets
		PageParameters parameters = new PageParameters();
		RequestCycle cycle = RequestCycle.get();
		String path = cycle == null ? "" : cycle.getRequest().getUrl().getPath();
		if (!path.isEmpty())
		{
			parameters.add(SignInPage.TO, path);
		}
		throw new RestartResponseException(SignInPage.class, parameters);
	}
}
