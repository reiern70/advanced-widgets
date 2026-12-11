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
package com.antiliacode.widgets.demo.datatable;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.markup.html.AjaxLink;
import org.apache.wicket.ajax.markup.html.form.AjaxButton;
import org.apache.wicket.behavior.AttributeAppender;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.panel.FeedbackPanel;
import org.apache.wicket.markup.html.panel.Panel;

import com.antiliacode.widgets.button.ButtonBehavior;
import com.antiliacode.widgets.button.ButtonBehavior.Size;
import com.antiliacode.widgets.button.ButtonBehavior.Variant;

/**
 * Edits the name and the address of a user, every field required, or enters a new user,
 * one without an id. Shown in the dialog of the infinite list example, it calls
 * {@link #onSaved(User, AjaxRequestTarget)} or {@link #onCancel(AjaxRequestTarget)} when the
 * user is done.
 */
public abstract class UserEditPanel extends Panel
{
	private static final long serialVersionUID = 1L;

	private final Long userId;

	private final User draft;

	/**
	 * @param id
	 *            component id
	 * @param user
	 *            the user to edit, or a new one
	 */
	public UserEditPanel(String id, User user)
	{
		super(id);
		userId = user.getId();
		draft = new User(user);
		Form<Void> form = new Form<>("form");
		form.add(AttributeAppender.replace("data-dt-changed", () -> form.hasError() ? "true" : null));
		add(form);
		FeedbackPanel feedback = new FeedbackPanel("feedback");
		feedback.setOutputMarkupId(true);
		form.add(feedback);
		form.add(new UserFieldsPanel("fields", () -> draft));
		form.add(new AjaxLink<Void>("cancel")
		{
			private static final long serialVersionUID = 1L;

			@Override
			public void onClick(AjaxRequestTarget target)
			{
				onCancel(target);
			}
		}.add(new ButtonBehavior(Variant.SECONDARY, Size.MEDIUM)));
		form.add(new AjaxButton("save")
		{
			private static final long serialVersionUID = 1L;

			@Override
			protected void onSubmit(AjaxRequestTarget target)
			{
				UsersDatabase database = DatabaseLocator.getOwnDatabase();
				User user = userId == null ? new User() : database.get(userId);
				if (user == null)
				{
					error(getString("userGone"));
					target.add(feedback);
					return;
				}
				user.setFirstName(draft.getFirstName());
				user.setLastName(draft.getLastName());
				user.setCountry(draft.getCountry());
				user.setCity(draft.getCity());
				user.setAddress(draft.getAddress());
				if (userId == null)
				{
					try
					{
						database.save(user);
					}
					catch (IllegalStateException full)
					{
						error(getString("usersFull").replace("{0}",
							String.valueOf(UsersDatabase.MAX_USERS)));
						target.add(feedback);
						return;
					}
				}
				else
				{
					database.update(user);
				}
				onSaved(user, target);
			}

			@Override
			protected void onError(AjaxRequestTarget target)
			{
				target.add(form);
			}
		}.add(new ButtonBehavior(Variant.PRIMARY, Size.MEDIUM)));
	}

	/**
	 * Called after the user was saved.
	 *
	 * @param user
	 *            the saved user
	 * @param target
	 *            the Ajax request target
	 */
	protected abstract void onSaved(User user, AjaxRequestTarget target);

	/**
	 * Called when the user cancels editing.
	 *
	 * @param target
	 *            the Ajax request target
	 */
	protected abstract void onCancel(AjaxRequestTarget target);
}
