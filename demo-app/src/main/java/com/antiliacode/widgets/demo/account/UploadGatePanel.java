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

import java.time.Duration;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.head.JavaScriptHeaderItem;
import org.apache.wicket.feedback.ContainerFeedbackMessageFilter;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.link.AbstractLink;
import org.apache.wicket.markup.html.panel.FeedbackPanel;
import org.apache.wicket.markup.html.panel.Panel;
import org.apache.wicket.model.StringResourceModel;
import org.apache.wicket.request.resource.JavaScriptResourceReference;
import org.apache.wicket.request.resource.ResourceReference;

import com.antiliacode.widgets.demo.DemoSession;

/**
 * Asks the {@link Captcha} on the pages of the demos that take files, until the session answered it
 * once, see {@link UploadGate}; then it goes away. By Ajax, so that what the visitor did in the demo
 * stays. A file refused meanwhile brings the visitor here: {@code upload-gate.js} shows the panel
 * as missing its letters when a request is answered 403.
 * <p>
 * Failed answers count as those of signing in do, see {@link SignInAttempts}: too many block the
 * address for a while.
 */
public class UploadGatePanel extends Panel
{
	private static final long serialVersionUID = 1L;

	private static final ResourceReference JS = new JavaScriptResourceReference(
		UploadGatePanel.class, "upload-gate.js");

	private final Captcha captcha;

	/**
	 * @param id
	 *            component id
	 */
	public UploadGatePanel(String id)
	{
		super(id);
		setOutputMarkupPlaceholderTag(true);
		Form<Void> form = new Form<>("form");
		add(form.setOutputMarkupId(true));
		captcha = new Captcha("captcha")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected AbstractLink newAnotherLink(String id)
			{
				return new AjaxLink<Void>(id)
				{
					private static final long serialVersionUID = 1L;

					@Override
					public void onClick(AjaxRequestTarget target)
					{
						renew();
						target.add(form);
					}
				};
			}
		};
		form.add(new FeedbackPanel("errors", new ContainerFeedbackMessageFilter(this))
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onConfigure()
			{
				super.onConfigure();
				setVisible(anyMessage());
			}
		}, captcha);
		form.add(new AjaxButton("submit")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onSubmit(AjaxRequestTarget target)
			{
				answer();
				target.add(UploadGatePanel.this);
			}

			@Override
			protected void onError(AjaxRequestTarget target)
			{
				target.add(form);
			}
		});
	}

	private void answer()
	{
		SignInAttempts attempts = SignInAttempts.get();
		String address = SignInAttempts.address();
		Duration wait = attempts.retryAfter(address);
		if (wait.isPositive())
		{
			captcha.error(new StringResourceModel("uploadGate.wait", this)
				.setParameters((wait.toSeconds() + 59) / 60).getString());
		}
		else if (captcha.isSolved())
		{
			// the failures of the address stay: letters typed right here are no password
			DemoSession.get().showedAPerson();
		}
		else
		{
			attempts.failed(address);
			captcha.error(captcha.getWrongMessage());
		}
		captcha.renew();
	}

	@Override
	protected void onConfigure()
	{
		super.onConfigure();
		setVisible(!UploadGate.isOpen());
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		super.renderHead(response);
		response.render(JavaScriptHeaderItem.forReference(JS));
	}

	/**
	 * @return the captcha, for tests
	 */
	Captcha getCaptcha()
	{
		return captcha;
	}
}
