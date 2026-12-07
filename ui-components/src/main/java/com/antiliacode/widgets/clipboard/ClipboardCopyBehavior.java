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
package com.antiliacode.widgets.clipboard;

import java.util.ArrayList;
import java.util.List;

import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.behavior.Behavior;
import org.apache.wicket.core.request.handler.IPartialPageRequestHandler;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.HeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.transformer.AbstractTransformerBehavior;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.ScriptJson;
import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;
import com.github.openjson.JSONObject;

/**
 * Copies a text to the clipboard when the user clicks, or double clicks, the component, and
 * briefly shows a check mark in it; screen readers announce the copy.
 * <p>
 * The component is written as the markup contract of {@code @antilia/rendered}'s clipboard
 * ({@code frontend/rendered/contract/clipboard.json}) says: the text in its
 * {@code data-antilia-copy} attribute, escaped like any attribute value, and a {@code <template>}
 * of the check mark and of the status before its closing tag, so its tag needs a body. The
 * browser copies with that package's clipboard module, from {@link #JS}, for every element of the
 * page carrying {@code data-antilia-copy}: a page showing HTML a user wrote must strip its
 * {@code data-antilia-*} attributes. The browser lets a page write to the clipboard only in a
 * secure context (HTTPS or localhost) and in response to a user action.
 *
 * @since 11.0.0
 */
public class ClipboardCopyBehavior extends AbstractTransformerBehavior
{
	private static final long serialVersionUID = 1L;

	/** The script copying to the clipboard, after Wicket's Ajax. */
	public static final ResourceReference JS = new JavaScriptResourceReference(
		ClipboardCopyBehavior.class, "antilia-clipboard.js")
	{
		private static final long serialVersionUID = 1L;

		@Override
		public List<HeaderItem> getDependencies()
		{
			List<HeaderItem> dependencies = new ArrayList<>(super.getDependencies());
			dependencies.add(JavaScriptHeaderItem.forReference(
				Application.get().getJavaScriptLibrarySettings().getWicketAjaxReference()));
			return dependencies;
		}
	};

	/** The style sheet of the check mark. */
	public static final ResourceReference CSS = new CssResourceReference(
		ClipboardCopyBehavior.class, "antilia-clipboard.css");

	/** The longest text {@link #copy(IPartialPageRequestHandler, String)} copies, in characters. */
	public static final int MAX_TEXT = 64 * 1024;

	/** The topic of Wicket's events of the function an answer calls to copy a text. */
	static final String COPY_CALL = "/antilia/call/antilia.clipboard.copy";

	/** The check mark of the contract's template. */
	private static final String CHECK = "<svg viewBox=\"0 0 24 24\"><path d=\"M4 12l5 5L20 6\" " +
		"fill=\"none\" stroke=\"currentColor\" stroke-width=\"3\" stroke-linecap=\"round\" " +
		"stroke-linejoin=\"round\"></path></svg>";

	/**
	 * What makes the component copy.
	 */
	public enum Trigger
	{
		/** A click. */
		CLICK("click"),

		/** A double click, leaving single clicks to select text. */
		DOUBLE_CLICK("dblclick");

		private final String event;

		Trigger(String event)
		{
			this.event = event;
		}

		/**
		 * @return the name of the DOM event
		 */
		public String getEvent()
		{
			return event;
		}
	}

	private final IModel<String> text;

	private Trigger trigger = Trigger.CLICK;

	/**
	 * @param text
	 *            the text to copy
	 */
	public ClipboardCopyBehavior(IModel<String> text)
	{
		this.text = Args.notNull(text, "text");
	}

	/**
	 * @param trigger
	 *            what makes the component copy, a click by default
	 * @return {@code this}
	 */
	public ClipboardCopyBehavior setTrigger(Trigger trigger)
	{
		this.trigger = Args.notNull(trigger, "trigger");
		return this;
	}

	/**
	 * @return what makes the component copy
	 */
	public Trigger getTrigger()
	{
		return trigger;
	}

	/**
	 * @return a behavior rendering what copying needs in the browser, as
	 *         {@link #renderHeadItems(IHeaderResponse)} does
	 * @deprecated every element carrying {@code data-antilia-copy} copies once the page has
	 *             {@link #JS}
	 */
	@Deprecated(since = "11.0.0")
	public static Behavior within()
	{
		return new Behavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void renderHead(Component component, IHeaderResponse response)
			{
				super.renderHead(component, response);
				renderHeadItems(response);
			}
		};
	}

	/**
	 * Copies a text to the clipboard from an Ajax answer, without a check mark; the browser may
	 * refuse it long after the user's action.
	 *
	 * @param target
	 *            the answer
	 * @param text
	 *            the text, of {@link #MAX_TEXT} characters at most
	 */
	public static void copy(IPartialPageRequestHandler target, String text)
	{
		Args.notNull(target, "target");
		Args.notNull(text, "text");
		Args.isTrue(text.length() <= MAX_TEXT, "a text of %d characters at most", MAX_TEXT);
		renderHeadItems(target.getHeaderResponse());
		target.appendJavaScript("Wicket.Event.publish(" + ScriptJson.quote(COPY_CALL) + ", " +
			ScriptJson.of(new JSONObject().put("text", text)) + ");");
	}

	@Override
	public void onComponentTag(Component component, ComponentTag tag)
	{
		super.onComponentTag(component, tag);
		String value = text.getObject();
		tag.put("data-antilia-copy", value != null ? value : "");
		if (trigger == Trigger.DOUBLE_CLICK)
		{
			tag.put("data-antilia-copy-on", trigger.getEvent());
		}
		else
		{
			tag.remove("data-antilia-copy-on");
		}
		tag.put("data-antilia-copied", component.getString("ClipboardCopyBehavior.copied", null,
			"Copied"));
		tag.put("data-antilia-host-class",
			Looks.of(component).getPartClasses(LookPart.CLIPBOARD_HOST));
	}

	/**
	 * Puts the template of the check mark and of the status before the component's closing tag;
	 * nothing for a tag without a body.
	 */
	@Override
	public CharSequence transform(Component component, CharSequence output)
	{
		String markup = output.toString();
		int end = markup.lastIndexOf("</");
		if (end < 0)
		{
			return output;
		}
		return markup.substring(0, end) + template(Looks.of(component)) + markup.substring(end);
	}

	/**
	 * @param look
	 *            the look the component is in
	 * @return the contract's template: the check mark and the status, of the look's classes
	 */
	private static String template(ILook look)
	{
		return "<template><span class=\"" +
			Strings.escapeMarkup(look.getPartClasses(LookPart.CLIPBOARD_COPIED)) +
			"\" aria-hidden=\"true\">" + CHECK + "</span><span class=\"" +
			Strings.escapeMarkup(look.getPartClasses(LookPart.CLIPBOARD_STATUS)) +
			"\" role=\"status\"></span></template>";
	}

	@Override
	public void renderHead(Component component, IHeaderResponse response)
	{
		super.renderHead(component, response);
		renderHeadItems(response);
	}

	/**
	 * Renders what copying needs in the browser: {@link #JS} and {@link #CSS}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(CSS));
	}

	@Override
	public void detach(Component component)
	{
		text.detach();
		super.detach(component);
	}
}
