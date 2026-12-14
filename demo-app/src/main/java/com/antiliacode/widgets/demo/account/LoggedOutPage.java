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

import org.apache.wicket.markup.html.link.BookmarkablePageLink;

import com.antiliacode.widgets.demo.BasePage;
import com.antiliacode.widgets.session.SessionGuard;

/**
 * The page a session that ended by its time goes to, which the session guard sends the browser
 * to, with a link to sign in again.
 */
public class LoggedOutPage extends BasePage
{
	private static final long serialVersionUID = 1L;

	public LoggedOutPage()
	{
		SessionGuard.switchOff(this);
		add(new BookmarkablePageLink<>("signIn", SignInPage.class));
	}

	@Override
	public boolean isVersioned()
	{
		return false;
	}

	@Override
	protected String getPageTitle()
	{
		return getString("title") + " · " + super.getPageTitle();
	}
}
