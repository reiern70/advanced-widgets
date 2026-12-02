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

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.util.io.IClusterable;

import com.github.openjson.JSONObject;

/**
 * A call an {@link Island} answers, by its name: it runs in the Ajax request of the call, with the
 * page and its models at hand, and may add components to the target, which the browser replaces
 * before the promise of the call settles.
 */
@FunctionalInterface
public interface IslandCall extends IClusterable
{
	/**
	 * @param payload
	 *            what the island sent, an empty object for nothing
	 * @param target
	 *            the target of the Ajax request
	 * @return the value the promise resolves with: a {@link JSONObject}, a
	 *         {@link com.github.openjson.JSONArray}, a text, a number, a boolean or {@code null}
	 * @throws IslandCallException
	 *             to reject the promise with a kind and messages
	 */
	Object call(JSONObject payload, AjaxRequestTarget target);
}
