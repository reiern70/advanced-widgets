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
package com.antiliacode.widgets;

import org.apache.wicket.request.Url;
import org.apache.wicket.request.mapper.info.PageComponentInfo;

/** Reads what Wicket put into a listener's callback URL. */
public final class CallbackUrls
{
	private CallbackUrls()
	{
	}

	/**
	 * @return the page's render count in the URL, which Wicket checks against the page's, or
	 *         {@code null} when the URL has none
	 */
	public static Integer renderCountOf(CharSequence callbackUrl)
	{
		Url url = Url.parse(callbackUrl.toString());
		PageComponentInfo info = PageComponentInfo.parse(url.getQueryParameters().get(0).getName());
		return info.getComponentInfo().getRenderCount();
	}
}
