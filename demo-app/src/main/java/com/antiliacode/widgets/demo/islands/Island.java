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

import java.security.SecureRandom;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.MarkupStream;
import org.apache.wicket.markup.html.WebComponent;
import org.apache.wicket.markup.parser.XmlTag.TagType;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.RequestHandlerExecutor.ReplaceHandlerException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.antiliacode.widgets.ScriptJson;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONException;
import com.github.openjson.JSONObject;

/**
 * The server half of an island: a component rendered by React, Svelte or any framework in the
 * browser, which keeps its state on the server as any Wicket component. A prototype, for the demo,
 * of the three ideas of Wicket Islands (apache/wicket#1834) that issue #176 proposes for the
 * widgets, on Wicket 11:
 * <ul>
 * <li>its props, the object of its model, go into the markup as JSON data, in a
 * {@code <script type="application/json">} that no browser runs, not into an init script;</li>
 * <li>a key, random and the same for as long as the component lives, tells the browser that the
 * island Wicket renders again is the one it has: adding the island, or one of its ancestors, to an
 * {@link AjaxRequestTarget} gives it new props and keeps what lives only in the browser;</li>
 * <li>its calls, registered with {@link #onCall(String, IslandCall)}, run in an Ajax request of the
 * page, and the promise of a call settles once the browser replaced the components the call added
 * to the target.</li>
 * </ul>
 * The host it renders, an empty element in the markup:
 *
 * <pre>
 * &lt;div id="chat1" data-island="chat-react" data-island-key="k7Hq0Zr8yVh2"&gt;
 *   &lt;script type="application/json" data-island-state&gt;{"props":{...},"calls":["ask"],
 *     "ajax":{"u":"...","m":"POST"}}&lt;/script&gt;
 *   &lt;div data-island-root&gt;&lt;/div&gt;
 * &lt;/div&gt;
 * </pre>
 *
 * The bundle of the island's type, {@code frontend/demo/src/islands}, mounts the island into the
 * root; the page renders the bundle.
 */
public class Island extends WebComponent
{
	private static final long serialVersionUID = 1L;

	private static final Logger LOG = LoggerFactory.getLogger(Island.class);

	private static final SecureRandom KEYS = new SecureRandom();

	/** The parameter naming the call. */
	static final String PARAMETER_CALL = "island-call";

	/** The parameter of the id the browser gave the call, which its answer carries back. */
	static final String PARAMETER_CALL_ID = "island-call-id";

	/** The parameter of the key of the island that calls. */
	static final String PARAMETER_KEY = "island-key";

	/** The parameter of the payload, as JSON. */
	static final String PARAMETER_PAYLOAD = "island-payload";

	private final String type;

	private final String key = newKey();

	private final Map<String, IslandCall> calls = new LinkedHashMap<>();

	private final CallBehavior behavior = new CallBehavior();

	/**
	 * @param id
	 *            the id of the component
	 * @param type
	 *            the type of the island, the name its bundle registers its module under
	 * @param props
	 *            the props, read each time the island renders
	 */
	public Island(String id, String type, IModel<JSONObject> props)
	{
		super(id, props);
		this.type = type;
		setOutputMarkupId(true);
		add(behavior);
	}

	/**
	 * Registers a call the island makes.
	 *
	 * @param name
	 *            the name the island calls it by
	 * @param call
	 *            what answers it
	 * @return this
	 */
	public Island onCall(String name, IslandCall call)
	{
		calls.put(name, call);
		return this;
	}

	/**
	 * @return the type of the island
	 */
	public String getType()
	{
		return type;
	}

	/**
	 * @return the key telling the island apart across its renders; a new component has a new one,
	 *         and the browser mounts its island anew
	 */
	public String getKey()
	{
		return key;
	}

	/**
	 * @return the props, as the model has them
	 */
	@SuppressWarnings("unchecked")
	public IModel<JSONObject> getProps()
	{
		return (IModel<JSONObject>)getDefaultModel();
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		super.onComponentTag(tag);
		if (tag.isOpenClose())
		{
			tag.setType(TagType.OPEN);
		}
		tag.put("data-island", type);
		tag.put("data-island-key", key);
	}

	@Override
	public void onComponentTagBody(MarkupStream markupStream, ComponentTag openTag)
	{
		JSONObject props = getProps().getObject();
		JSONObject state = new JSONObject()
			.put("props", props != null ? props : new JSONObject())
			.put("calls", new JSONArray(calls.keySet()))
			.put("ajax", new JSONObject()
				.put("u", behavior.getCallbackUrl().toString())
				.put("m", "POST"));
		replaceComponentTagBody(markupStream, openTag,
			"<script type=\"application/json\" data-island-state>" + ScriptJson.of(state) +
				"</script><div data-island-root></div>");
	}

	/**
	 * Answers a call; whatever goes wrong rejects its promise rather than failing the request.
	 *
	 * @return the answer, as {@code settle()} of the islands runtime takes it
	 */
	JSONObject answer(IRequestParameters parameters, AjaxRequestTarget target)
	{
		JSONObject envelope = new JSONObject()
			.put("call", parameters.getParameterValue(PARAMETER_CALL_ID).toString(""));
		try
		{
			if (!key.equals(parameters.getParameterValue(PARAMETER_KEY).toOptionalString()))
			{
				// an island of a component the page no longer has, under the same path
				throw new IslandCallException(IslandCallException.Kind.INVALID);
			}
			String name = parameters.getParameterValue(PARAMETER_CALL).toString("");
			IslandCall call = calls.get(name);
			if (call == null)
			{
				throw new IslandCallException(IslandCallException.Kind.INVALID);
			}
			Object value = call.call(payload(parameters), target);
			return envelope.put("ok", true).put("value", value != null ? value : JSONObject.NULL);
		}
		catch (IslandCallException e)
		{
			return envelope.put("ok", false).put("error", new JSONObject()
				.put("kind", e.getKind().id())
				.put("messages", new JSONArray(e.getMessages())));
		}
		catch (ReplaceHandlerException e)
		{
			// a redirect, to the sign-in page for one: the page goes, the call never settles
			throw e;
		}
		catch (RuntimeException e)
		{
			LOG.error("The call of the island {} failed", getPageRelativePath(), e);
			return envelope.put("ok", false).put("error", new JSONObject()
				.put("kind", IslandCallException.Kind.ERROR.id())
				.put("messages", new JSONArray()));
		}
	}

	private static JSONObject payload(IRequestParameters parameters)
	{
		String json = parameters.getParameterValue(PARAMETER_PAYLOAD).toOptionalString();
		if (json == null || json.isBlank() || "null".equals(json))
		{
			return new JSONObject();
		}
		try
		{
			return new JSONObject(json);
		}
		catch (JSONException e)
		{
			throw new IslandCallException(IslandCallException.Kind.INVALID);
		}
	}

	private static String newKey()
	{
		byte[] bytes = new byte[9];
		KEYS.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

	/**
	 * The calls of the island, in Ajax requests of the page. The answer goes to the browser in the
	 * script of the response, which runs after the components were replaced: Wicket 11 has nothing
	 * else for data; Wicket 12 would carry it in the {@code <data>} part of apache/wicket#1907.
	 */
	private final class CallBehavior extends AbstractDefaultAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		@Override
		protected void respond(AjaxRequestTarget target)
		{
			JSONObject envelope = answer(getComponent().getRequest().getRequestParameters(),
				target);
			target.appendJavaScript("AntiliaIslands.settle(" + ScriptJson.of(envelope) + ");");
		}
	}
}
