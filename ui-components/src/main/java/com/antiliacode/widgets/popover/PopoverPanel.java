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
package com.antiliacode.widgets.popover;

import java.util.regex.Pattern;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.IModel;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;

/**
 * A popover the server writes: a bubble pointing at its trigger, open in the page until closed.
 *
 * @since 11.0.0
 */
public class PopoverPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	/** The id of the component shown in the popover's body, after its text. */
	public static final String CONTENT_ID = "content";

	/** The style sheet of a popover where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(PopoverPanel.class,
		"antilia-popover-server.css");

	/** The field of a close naming the opening it closes: a close of an earlier one is left out. */
	private static final String OPENING_PARAMETER = "opening";

	/** The widths a popover takes: a number and a unit of these. */
	private static final Pattern LENGTH = Pattern
		.compile("^\\d{1,5}(?:\\.\\d{1,4})?(?:px|%|rem|em|vw|ch)$");

	private final WebMarkupContainer bubble;

	private final WebMarkupContainer body;

	private final Component title;

	private IModel<String> titleModel;

	private IModel<String> textModel;

	private PopoverPlacement placement = PopoverPlacement.BOTTOM_CENTER;

	private PopoverVariant variant = PopoverVariant.DEFAULT;

	private PopoverDesign design = PopoverDesign.CARD;

	private boolean closable = true;

	private String maxWidth;

	private boolean open;

	private int opened;

	private String triggerId;

	private final AbstractDefaultAjaxBehavior closer = new AbstractDefaultAjaxBehavior()
	{
		private static final long serialVersionUID = 1L;

		@Override
		protected void respond(AjaxRequestTarget target)
		{
			int opening = getRequest().getRequestParameters()
				.getParameterValue(OPENING_PARAMETER)
				.toInt(-1);
			if (open && opening == opened)
			{
				open = false;
				target.add(PopoverPanel.this);
				onClose(target);
			}
		}
	};

	/**
	 * @param id
	 *            the id of the component
	 */
	public PopoverPanel(String id)
	{
		super(id);
		setOutputMarkupId(true);
		add(closer);
		bubble = new WebMarkupContainer("bubble")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(open);
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.POPOVER, variant.getPart(),
					design.getPart());
				tag.put("data-trigger", triggerId);
				if (title.isVisibleInHierarchy())
				{
					tag.put("aria-labelledby", title.getMarkupId());
				}
			}
		};
		add(bubble);
		bubble.add(part("arrow", LookPart.POPOVER_ARROW));
		WebMarkupContainer header = new WebMarkupContainer("header")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(closable || hasTitle());
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.POPOVER_HEADER);
			}
		};
		bubble.add(header);
		title = new Label("title", () -> titleModel == null ? null : titleModel.getObject())
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(hasTitle());
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.POPOVER_TITLE);
			}
		}.setOutputMarkupId(true);
		header.add(title);
		header.add(new WebMarkupContainer("close")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(closable);
			}

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), LookPart.POPOVER_CLOSE);
				String label = getString("Popover.close", null, "Close");
				tag.put("title", label);
				tag.put("aria-label", label);
			}
		});
		body = part("body", LookPart.POPOVER_BODY);
		bubble.add(body);
		body.add(new Label("text", () -> textModel == null ? null : textModel.getObject())
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(getDefaultModelObject() != null);
			}
		}.setRenderBodyOnly(true));
		body.add(new WebMarkupContainer(CONTENT_ID).setVisible(false));
	}

	private static WebMarkupContainer part(String id, LookPart part)
	{
		return new WebMarkupContainer(id)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				Looks.addClasses(tag, Looks.of(this), part);
			}
		};
	}

	private boolean hasTitle()
	{
		return titleModel != null && Strings.isEmpty(titleModel.getObject()) == false;
	}

	/**
	 * @param title
	 *            the title, in the popover's header; {@code null} for none
	 * @return {@code this}
	 */
	public PopoverPanel setTitle(IModel<String> title)
	{
		titleModel = title;
		return this;
	}

	/**
	 * @param text
	 *            the text of the popover's body, escaped; {@code null} for none
	 * @return {@code this}
	 */
	public PopoverPanel setText(IModel<String> text)
	{
		textModel = text;
		return this;
	}

	/**
	 * @param content
	 *            the component shown in the popover's body, of the id {@link #CONTENT_ID}
	 * @return {@code this}
	 */
	public PopoverPanel setContent(Component content)
	{
		Args.isTrue(CONTENT_ID.equals(content.getId()), "the content's id is {}", CONTENT_ID);
		body.addOrReplace(content);
		return this;
	}

	/**
	 * @param placement
	 *            where the popover opens; {@code null} for {@link PopoverPlacement#BOTTOM_CENTER}
	 * @return {@code this}
	 */
	public PopoverPanel setPlacement(PopoverPlacement placement)
	{
		this.placement = placement == null ? PopoverPlacement.BOTTOM_CENTER : placement;
		return this;
	}

	/**
	 * @param variant
	 *            what the popover stands for; {@code null} for {@link PopoverVariant#DEFAULT}
	 * @return {@code this}
	 */
	public PopoverPanel setVariant(PopoverVariant variant)
	{
		this.variant = variant == null ? PopoverVariant.DEFAULT : variant;
		return this;
	}

	/**
	 * @param design
	 *            the popover's design; {@code null} for {@link PopoverDesign#CARD}
	 * @return {@code this}
	 */
	public PopoverPanel setDesign(PopoverDesign design)
	{
		this.design = design == null ? PopoverDesign.CARD : design;
		return this;
	}

	/**
	 * @param closable
	 *            whether the popover has a close button
	 * @return {@code this}
	 */
	public PopoverPanel setClosable(boolean closable)
	{
		this.closable = closable;
		return this;
	}

	/**
	 * @param maxWidth
	 *            the widest the popover gets, a number and a unit of px, %, rem, em, vw or ch;
	 *            {@code null} for 20rem
	 * @return {@code this}
	 */
	public PopoverPanel setMaxWidth(String maxWidth)
	{
		Args.isTrue(maxWidth == null || LENGTH.matcher(maxWidth).matches(),
			"a width of a number and a unit: {}", maxWidth);
		this.maxWidth = maxWidth;
		return this;
	}

	/**
	 * @return whether the popover is open
	 */
	public boolean isOpen()
	{
		return open;
	}

	/**
	 * Opens the popover pointing at its trigger, on the page's next render.
	 *
	 * @param trigger
	 *            the component the popover points at
	 * @return {@code this}
	 */
	public PopoverPanel open(Component trigger)
	{
		trigger.setOutputMarkupId(true);
		triggerId = trigger.getMarkupId();
		open = true;
		opened++;
		return this;
	}

	/**
	 * Opens the popover pointing at its trigger in the response to an Ajax request.
	 *
	 * @param target
	 *            the Ajax request target
	 * @param trigger
	 *            the component the popover points at
	 * @return {@code this}
	 */
	public PopoverPanel open(AjaxRequestTarget target, Component trigger)
	{
		open(trigger);
		target.add(this);
		return this;
	}

	/**
	 * Closes the popover on the page's next render.
	 *
	 * @return {@code this}
	 */
	public PopoverPanel close()
	{
		open = false;
		return this;
	}

	/**
	 * Closes the popover in the response to an Ajax request.
	 *
	 * @param target
	 *            the Ajax request target
	 * @return {@code this}
	 */
	public PopoverPanel close(AjaxRequestTarget target)
	{
		close();
		target.add(this);
		return this;
	}

	/**
	 * Called once the user closed the popover.
	 *
	 * @param target
	 *            the Ajax request target
	 */
	protected void onClose(AjaxRequestTarget target)
	{
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		super.onComponentTag(tag);
		tag.put("data-antilia-popover", opened);
		if (placement != PopoverPlacement.BOTTOM_CENTER)
		{
			tag.put("data-placement", placement.cssName());
		}
		if (maxWidth != null)
		{
			tag.put("data-max-width", maxWidth);
		}
		if (isEnabledInHierarchy())
		{
			tag.put("data-antilia-on-close", closer.getCallbackUrl());
		}
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(JavaScriptHeaderItem.forReference(Popover.JS));
		response.render(CssHeaderItem.forReference(Popover.CSS));
		response.render(CssHeaderItem.forReference(SERVER_CSS));
	}
}
