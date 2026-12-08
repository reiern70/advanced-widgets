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
package com.antiliacode.widgets.modal;

import java.util.Arrays;
import java.util.List;
import java.util.regex.Pattern;

import org.apache.wicket.AttributeModifier;
import org.apache.wicket.Application;
import org.apache.wicket.Component;
import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.attributes.AjaxRequestAttributes;
import org.apache.wicket.extensions.ajax.markup.html.modal.ModalDialog;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.markup.html.WebMarkupContainer;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.IModel;
import org.apache.wicket.model.Model;
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.resource.CoreLibrariesContributor;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.visit.IVisit;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.theme.LookBehavior;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.theme.Looks;

/**
 * Wicket's {@link ModalDialog} writing the markup of {@code @antilia/rendered}'s dialog
 * ({@code contract/dialog.json}), run by its module through the Wicket adapter ({@link #JS}):
 * <ul>
 * <li>{@link #open(IModel, Component, AjaxRequestTarget, IModalButtonFactory...)} shows a title
 * in the header, a body, and in the footer the buttons the {@link IModalButtonFactory factories}
 * make, on the right;</li>
 * <li>a button in the header closes the dialog ({@link #setCloseButton(boolean)}), as Escape
 * does ({@link #setCloseOnEscape(boolean)}) and a click around the dialog may
 * ({@link #setCloseOnClick(boolean)}), and a {@link ModalCloseButton} of the footer: the dialog
 * hides at once and the server closes it, or refuses that, and the dialog shows again;</li>
 * <li>{@link #confirmCloseIfModified(IModel)} keeps the dialog shown while the server decides,
 * and asks in a small dialog of its own before losing the changes of its fields;</li>
 * <li>dragging the header moves the dialog ({@link #setDraggable(boolean)}), and a double click
 * on it folds the dialog to the header and back ({@link #setFoldable(boolean)}), in the browser
 * alone;</li>
 * <li>the dialog keeps the focus while it is open ({@link #setTrapFocus(boolean)}) and gives it
 * back when it closes;</li>
 * <li>the dialog fits its content, or comes in a {@link Size} ({@link #setSize(Size)}) or a width
 * of its own ({@link #setWidth(String)});</li>
 * <li>the last dialog opened is over the others, in the browser's top layer, so no element
 * around it, such as a panel of a {@link com.antiliacode.widgets.tabs.TabbedPanel} making a
 * stacking context, covers it or cuts it off.</li>
 * </ul>
 * Unlike in {@link ModalDialog}, Escape, the close button, the focus trap, dragging and folding
 * are on by default; a click around the dialog closes it only when told to. The user closing the
 * dialog calls {@link #onCloseRequest(AjaxRequestTarget)}, which closes it if the server's
 * {@link #canClose(AjaxRequestTarget)} lets it too.
 * <p>
 * The dialog has the classes of {@link ModalDialog}'s default theme without its
 * {@link org.apache.wicket.extensions.ajax.markup.html.modal.theme.DefaultTheme}: its own style
 * sheet, {@link #CSS}, shows it in the colors of the {@link com.antiliacode.widgets.theme.Theme
 * theme}. Contents of its own, given to {@link #open(Component, AjaxRequestTarget)}, use the
 * classes of {@link ModalContent}.
 *
 * @since 11.0.0
 */
public class Modal extends ModalDialog
{
	private static final long serialVersionUID = 1L;

	/** The script of the dialogs: {@code @antilia/rendered}'s module with the Wicket adapter. */
	public static final ResourceReference JS = new JavaScriptResourceReference(Modal.class,
		"antilia-modal.js");

	/** The style sheet of the dialog. */
	public static final ResourceReference CSS = new CssResourceReference(Modal.class,
		"antilia-modal.css");

	/** The class of the default theme of {@link ModalDialog}, styled by {@link #CSS}. */
	public static final String THEME_CLASS = "dialog-theme-default";

	/** The id the body given to {@link #open(IModel, Component, AjaxRequestTarget, IModalButtonFactory...)} must have. */
	public static final String BODY_ID = ModalContent.BODY_ID;

	/** The id of the overlay in the markup of {@link ModalDialog}. */
	private static final String OVERLAY_ID = "overlay";

	/** The id of the dialog in the markup of {@link ModalDialog}. */
	private static final String DIALOG_ID = "dialog";

	private static final String CONFIRM_ID = "confirm";

	private static final String EVENT_PARAMETER = "event";

	private static final String MODIFIED_PARAMETER = "modified";

	private static final String CLOSE = "close";

	private static final String CLOSING = "closing";

	/** The widths the module sets, as its {@code LENGTH} has them. */
	private static final Pattern LENGTH = Pattern.compile(
		"\\d{1,5}(?:\\.\\d{1,4})?(?:px|%|rem|em|vw|ch)");

	/**
	 * How wide a dialog is, never wider than the browser window.
	 */
	public enum Size
	{
		/** For a question or a message: 22em. */
		SMALL,
		/** For a form: 34em. */
		MEDIUM,
		/** For a table or a long text: 52em. */
		LARGE;

		/**
		 * @return the name of the size in the browser, {@code small} for example
		 */
		public String key()
		{
			return name().toLowerCase();
		}
	}

	private boolean closeOnEscape = true;

	private boolean closeOnClick;

	private boolean trapFocus = true;

	private boolean closeButton = true;

	private boolean draggable = true;

	private boolean foldable = true;

	private Size size;

	private String width;

	private IModel<String> discardQuestion;

	private IModel<String> label;

	private int openings;

	private final AbstractDefaultAjaxBehavior closeRequest;

	/**
	 * @param id
	 *            the component id
	 */
	public Modal(String id)
	{
		super(id);
		closeRequest = new AbstractDefaultAjaxBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void respond(AjaxRequestTarget target)
			{
				if (!isOpen())
				{
					return;
				}
				IRequestParameters parameters = getRequest().getRequestParameters();
				if (discardQuestion != null &&
					CLOSING.equals(parameters.getParameterValue(EVENT_PARAMETER).toOptionalString()) &&
					parameters.getParameterValue(MODIFIED_PARAMETER).toBoolean(false))
				{
					confirmDiscard(target);
				}
				else
				{
					onCloseRequest(target);
				}
			}
		};
		add(closeRequest);
		add(new WebMarkupContainer(CONFIRM_ID).setVisible(false));
	}

	@Override
	protected WebMarkupContainer newOverlay(String overlayId)
	{
		// called by the constructor of ModalDialog, before the fields of this class are set
		WebMarkupContainer overlay = super.newOverlay(overlayId);
		overlay.setOutputMarkupId(true);
		overlay.add(new LookBehavior(LookPart.DIALOG_OVERLAY));
		overlay.add(AttributeModifier.replace("popover", "manual"));
		return overlay;
	}

	/**
	 * @return the markup id of the overlay, the backdrop around the dialog
	 */
	public String getOverlayMarkupId()
	{
		return get(OVERLAY_ID).getMarkupId();
	}

	@Override
	protected WebMarkupContainer newDialog(String dialogId)
	{
		WebMarkupContainer dialog = new WebMarkupContainer(dialogId)
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onComponentTag(ComponentTag tag)
			{
				super.onComponentTag(tag);
				tag.put("role", "dialog");
				tag.put("aria-modal", "true");
				tag.put("tabindex", "0");
				Modal modal = (Modal)getParent().getParent();
				Component title = modal.findTitle();
				if (title != null)
				{
					tag.put("aria-labelledby", title.getMarkupId());
				}
				else if (modal.label != null && modal.label.getObject() != null)
				{
					tag.put("aria-label", modal.label.getObject());
				}
				String classes = (modal.draggable ? " modal-dialog-draggable" : "") +
					(modal.foldable ? " modal-dialog-foldable" : "") +
					(modal.size != null || modal.width != null ? " modal-dialog-sized" : "");
				if (!classes.isEmpty())
				{
					tag.append("class", classes.substring(1), " ");
				}
			}
		};
		dialog.add(new LookBehavior()
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected LookPart[] getParts(Component component)
			{
				Size size = ((Modal)component.getParent().getParent()).size;
				return new LookPart[] { LookPart.DIALOG, size == null ? null : switch (size)
				{
					case SMALL -> LookPart.DIALOG_SMALL;
					case MEDIUM -> LookPart.DIALOG_MEDIUM;
					case LARGE -> LookPart.DIALOG_LARGE;
				} };
			}
		});
		return dialog;
	}

	@Override
	public void setContent(Component content)
	{
		super.setContent(content);
		// the element of the content, whatever component it is
		if (content.getBehaviors(ContentLook.class).isEmpty())
		{
			content.add(new ContentLook());
		}
	}

	/**
	 * Opens the dialog with a title, a body and buttons in its footer. The content is removed when
	 * the dialog closes.
	 *
	 * @param title
	 *            the title, in the header; none when {@code null}
	 * @param body
	 *            the body, whose id is {@link #BODY_ID}
	 * @param target
	 *            an optional Ajax target
	 * @param buttons
	 *            the factories of the buttons of the footer, from left to right; no footer without
	 *            any
	 * @return {@code this}
	 */
	public Modal open(IModel<String> title, Component body, AjaxRequestTarget target,
		IModalButtonFactory... buttons)
	{
		return open(title, body, Arrays.asList(buttons), target);
	}

	/**
	 * Opens the dialog with a title, a body and buttons in its footer. The content is removed when
	 * the dialog closes.
	 *
	 * @param title
	 *            the title, in the header; none when {@code null}
	 * @param body
	 *            the body, whose id is {@link #BODY_ID}
	 * @param buttons
	 *            the factories of the buttons of the footer, from left to right; no footer without
	 *            any
	 * @param target
	 *            an optional Ajax target
	 * @return {@code this}
	 */
	public Modal open(IModel<String> title, Component body,
		List<? extends IModalButtonFactory> buttons, AjaxRequestTarget target)
	{
		open(new ModalContent(CONTENT_ID, title, body, buttons), target);
		return this;
	}

	@Override
	public ModalDialog open(Component content, AjaxRequestTarget target)
	{
		openings++;
		return super.open(content, target);
	}

	@Override
	public ModalDialog open(AjaxRequestTarget target)
	{
		openings++;
		return super.open(target);
	}

	/**
	 * Names a dialog without a title, which its title names otherwise.
	 *
	 * @param label
	 *            the name, {@code null} for none
	 * @return {@code this}
	 */
	public Modal setLabel(IModel<String> label)
	{
		this.label = label == null ? null : wrap(label);
		return this;
	}

	/**
	 * @return the name of a dialog without a title, if any
	 */
	public IModel<String> getLabel()
	{
		return label;
	}

	/** @return the visible title of the content, as its look says, if any */
	private Component findTitle()
	{
		if (!(getContent() instanceof MarkupContainer content))
		{
			return null;
		}
		return content.visitChildren(Component.class, (Component component, IVisit<Component> visit) -> {
			if (!component.determineVisibility())
			{
				visit.dontGoDeeper();
				return;
			}
			for (LookBehavior look : component.getBehaviors(LookBehavior.class))
			{
				if (look.isPart(component, LookPart.DIALOG_TITLE))
				{
					component.setOutputMarkupId(true);
					visit.stop(component);
					return;
				}
			}
		});
	}

	/** Asks before losing the changes of the dialog, in a small dialog of its own. */
	private void confirmDiscard(AjaxRequestTarget target)
	{
		Modal confirm = (Modal)get(CONFIRM_ID);
		IModalButtonFactory keep = id -> new ModalCloseButton(id,
			Model.of(getString("Modal.keep", null, "Keep editing")))
				.add(AttributeModifier.replace("data-confirm", "keep"));
		IModalButtonFactory discard = id -> new ModalButton(id,
			Model.of(getString("Modal.discard", null, "Discard")))
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget answer)
			{
				confirm.close(answer);
				onCloseRequest(answer);
			}
		}.setVariant(ButtonBehavior.Variant.DANGER)
			.add(AttributeModifier.replace("data-confirm", "discard"));
		confirm.open(Model.of(getString("Modal.discardTitle", null, "Discard the changes?")),
			new Label(BODY_ID, discardQuestion), target, keep, discard);
	}

	/**
	 * Called when the user asks to close the open dialog, with Escape, the close button, a click
	 * around the dialog or a {@link ModalCloseButton}, or discarding its changes. Closes the dialog
	 * if {@link #canClose(AjaxRequestTarget)} lets it, or hands the request to the content when it
	 * is an {@link IModalCloseRequestHandler}, which decides. A dialog left open shows again.
	 *
	 * @param target
	 *            the Ajax target
	 */
	protected void onCloseRequest(AjaxRequestTarget target)
	{
		if (canClose(target))
		{
			if (getContent() instanceof IModalCloseRequestHandler handler)
			{
				handler.onCloseRequest(this, target);
			}
			else
			{
				close(target);
			}
		}
	}

	/**
	 * @return the content of the dialog, that given to {@link #open(Component, AjaxRequestTarget)}
	 *         while it is open
	 */
	public Component getContent()
	{
		return get(OVERLAY_ID + ":" + DIALOG_ID + ":" + CONTENT_ID);
	}

	/**
	 * Asked on the server before the dialog closes at the user's request; returning {@code false}
	 * keeps the dialog open, and shows it again, when its data cannot be left as it is for
	 * example. It may add feedback to the target.
	 *
	 * @param target
	 *            the Ajax target
	 * @return whether the dialog may close; {@code true} by default
	 */
	protected boolean canClose(AjaxRequestTarget target)
	{
		return true;
	}

	/**
	 * Escape closes the dialog; it does by default.
	 *
	 * @return {@code this}
	 */
	@Override
	public Modal closeOnEscape()
	{
		return setCloseOnEscape(true);
	}

	/**
	 * A click around the dialog closes it; it does not by default.
	 *
	 * @return {@code this}
	 */
	@Override
	public Modal closeOnClick()
	{
		return setCloseOnClick(true);
	}

	/**
	 * The dialog keeps the focus while open; it does by default.
	 *
	 * @return {@code this}
	 */
	@Override
	public Modal trapFocus()
	{
		return setTrapFocus(true);
	}

	/**
	 * @param closeOnEscape
	 *            whether Escape closes the dialog
	 * @return {@code this}
	 */
	public Modal setCloseOnEscape(boolean closeOnEscape)
	{
		this.closeOnEscape = closeOnEscape;
		return this;
	}

	/**
	 * @return whether Escape closes the dialog
	 */
	public boolean isCloseOnEscape()
	{
		return closeOnEscape;
	}

	/**
	 * @param closeOnClick
	 *            whether a click around the dialog closes it
	 * @return {@code this}
	 */
	public Modal setCloseOnClick(boolean closeOnClick)
	{
		this.closeOnClick = closeOnClick;
		return this;
	}

	/**
	 * @return whether a click around the dialog closes it
	 */
	public boolean isCloseOnClick()
	{
		return closeOnClick;
	}

	/**
	 * @param trapFocus
	 *            whether the dialog keeps the focus while open
	 * @return {@code this}
	 */
	public Modal setTrapFocus(boolean trapFocus)
	{
		this.trapFocus = trapFocus;
		return this;
	}

	/**
	 * @return whether the dialog keeps the focus while open
	 */
	public boolean isTrapFocus()
	{
		return trapFocus;
	}

	/**
	 * @param closeButton
	 *            whether the header shows a button closing the dialog
	 * @return {@code this}
	 */
	public Modal setCloseButton(boolean closeButton)
	{
		this.closeButton = closeButton;
		return this;
	}

	/**
	 * @return whether the header shows a button closing the dialog
	 */
	public boolean isCloseButton()
	{
		return closeButton;
	}

	/**
	 * @param draggable
	 *            whether dragging the header moves the dialog
	 * @return {@code this}
	 */
	public Modal setDraggable(boolean draggable)
	{
		this.draggable = draggable;
		return this;
	}

	/**
	 * @return whether dragging the header moves the dialog
	 */
	public boolean isDraggable()
	{
		return draggable;
	}

	/**
	 * @param foldable
	 *            whether a double click on the header folds the dialog to it, and back
	 * @return {@code this}
	 */
	public Modal setFoldable(boolean foldable)
	{
		this.foldable = foldable;
		return this;
	}

	/**
	 * @return whether a double click on the header folds the dialog to it, and back
	 */
	public boolean isFoldable()
	{
		return foldable;
	}

	/**
	 * @param size
	 *            how wide the dialog is; {@code null}, the default, to fit its content
	 * @return {@code this}
	 */
	public Modal setSize(Size size)
	{
		this.size = size;
		return this;
	}

	/**
	 * @return how wide the dialog is, {@code null} when it fits its content
	 */
	public Size getSize()
	{
		return size;
	}

	/**
	 * Gives the dialog a width of its own, set in the browser by the script, so it needs no inline
	 * style under a Content Security Policy.
	 *
	 * @param width
	 *            a CSS length, such as {@code 40em} or {@code 600px}, overriding the width of the
	 *            {@link #setSize(Size) size}; {@code null} for none
	 * @return {@code this}
	 */
	public Modal setWidth(String width)
	{
		if (width != null && !LENGTH.matcher(width).matches())
		{
			throw new IllegalArgumentException("A width of px, %, rem, em, vw or ch: " + width);
		}
		this.width = width;
		return this;
	}

	/**
	 * @return the width of the dialog, if it has one of its own
	 */
	public String getWidth()
	{
		return width;
	}

	/**
	 * Did set a JavaScript function asked in the browser before the user closed the dialog.
	 *
	 * @param canClose
	 *            ignored
	 * @return {@code this}
	 * @deprecated the page runs no script of the server's; {@link #canClose(AjaxRequestTarget)}
	 *             refuses on the server, {@link #confirmCloseIfModified(IModel)} asks first
	 */
	@Deprecated(since = "11.0.0")
	public Modal setCanClose(String canClose)
	{
		return this;
	}

	/**
	 * @return {@code null}
	 * @deprecated see {@link #setCanClose(String)}
	 */
	@Deprecated(since = "11.0.0")
	public String getCanClose()
	{
		return null;
	}

	/**
	 * Asks the user to confirm closing the dialog when a field in it was modified since it was
	 * rendered, or {@code data-modified} in it says so: the dialog stays shown while the server
	 * decides, and the question is asked in a small dialog with Keep and Discard.
	 *
	 * @param question
	 *            the question asked, such as "Discard the changes?"
	 * @return {@code this}
	 */
	public Modal confirmCloseIfModified(IModel<String> question)
	{
		Args.notNull(question, "question");
		this.discardQuestion = wrap(question);
		if (!(get(CONFIRM_ID) instanceof Modal))
		{
			Modal confirm = new Modal(CONFIRM_ID);
			confirm.setSize(Size.SMALL).setFoldable(false);
			addOrReplace(confirm);
		}
		return this;
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		super.onComponentTag(tag);
		Looks.addClasses(tag, Looks.of(this), LookPart.DIALOG_THEME);
		tag.put("data-antilia-dialog", String.valueOf(isOpen() ? Math.max(openings, 1) : openings));
		if (!isOpen())
		{
			return;
		}
		if (closeOnEscape)
		{
			tag.put("data-close-on-escape", "");
		}
		if (closeOnClick)
		{
			tag.put("data-close-on-click", "");
		}
		if (trapFocus)
		{
			tag.put("data-trap-focus", "");
		}
		if (width != null)
		{
			tag.put("data-width", width);
		}
		tag.put("data-close-label", getString("Modal.close", null, "Close"));
		String url = closeRequest.getCallbackUrl() + "&" + EVENT_PARAMETER + "=";
		tag.put("data-antilia-on-" + CLOSE, url + CLOSE);
		if (discardQuestion != null)
		{
			tag.put("data-close-on-request", "");
			tag.put("data-antilia-on-" + CLOSING, url + CLOSING);
		}
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		renderHeadItems(response);
	}

	/**
	 * Not called: the dialog sends its close itself.
	 *
	 * @deprecated the attributes of the close are those of the Wicket adapter
	 */
	@Deprecated(since = "11.0.0")
	@Override
	protected void postProcessCloseBehaviorAjaxAttributes(AjaxRequestAttributes attributes)
	{
		super.postProcessCloseBehaviorAjaxAttributes(attributes);
	}

	@Override
	protected void onDetach()
	{
		super.onDetach();
		if (discardQuestion != null)
		{
			discardQuestion.detach();
		}
		if (label != null)
		{
			label.detach();
		}
	}

	/**
	 * Renders what the dialog needs in the browser: {@link #JS} and {@link #CSS}, and the buttons
	 * of its footer, those of {@link ButtonBehavior}.
	 *
	 * @param response
	 *            the header response
	 */
	public static void renderHeadItems(IHeaderResponse response)
	{
		CoreLibrariesContributor.contributeAjax(Application.get(), response);
		response.render(JavaScriptHeaderItem.forReference(JS));
		response.render(CssHeaderItem.forReference(ButtonBehavior.CSS));
		response.render(CssHeaderItem.forReference(CSS));
	}

	/** The look of the content of the dialog. */
	private static class ContentLook extends LookBehavior
	{
		private static final long serialVersionUID = 1L;

		ContentLook()
		{
			super(LookPart.DIALOG_CONTENT);
		}
	}
}
