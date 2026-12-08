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

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.util.List;
import java.util.Locale;
import java.util.function.Consumer;

import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.markup.html.basic.Label;
import org.apache.wicket.model.Model;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.github.openjson.JSONObject;

/**
 * The markup {@link Modal} writes is that of the dialog's contract in {@code @antilia/rendered}.
 */
class DialogContractTest extends WicketTestCase
{
	@BeforeEach
	void stripWicketTags()
	{
		tester.getApplication().getMarkupSettings().setStripWicketTags(true);
		tester.getSession().setLocale(Locale.ENGLISH);
	}

	@Test
	void writesTheContractsStates()
	{
		check("closed", "closed.html", modal -> {});
		check("open", "open-content.html", modal -> modal.setSize(Modal.Size.MEDIUM).open(
			Model.of("New contact"), new Label(Modal.BODY_ID, "Name"), null,
			IModalButtonFactory.close(Model.of("Cancel"))));
		check("untitled", "untitled.html", modal -> modal.setSize(Modal.Size.SMALL)
			.setLabel(Model.of("Delete the contact?")).setDraggable(false).setFoldable(false)
			.open(null, new Label(Modal.BODY_ID, "The contact goes for good."), null,
				IModalButtonFactory.close(Model.of("Keep it"))));
		check("uncrossed", "uncrossed.html", modal -> modal.setSize(Modal.Size.LARGE)
			.setCloseButton(false).setCloseOnEscape(false).setDraggable(false).setFoldable(false)
			.confirmCloseIfModified(Model.of("Lose the changes?"))
			.open(Model.of("Terms"), new Label(Modal.BODY_ID, "I accept them"), null,
				IModalButtonFactory.close(Model.of("Close"))));
	}

	@Test
	void asksInADialogOfItsOwnBeforeLosingChanges()
	{
		check("confirming", "confirming.html", modal -> {
			modal.setSize(Modal.Size.MEDIUM).confirmCloseIfModified(Model.of("The name is not saved."))
				.open(Model.of("New contact"), new Label(Modal.BODY_ID, "Name"), null);
		}, modal -> {
			tester.getRequest().setParameter("event", "closing");
			tester.getRequest().setParameter("modified", "true");
			tester.executeBehavior(modal.getBehaviors(AbstractDefaultAjaxBehavior.class).get(0));
		});
	}

	private void check(String state, String fixture, Consumer<Modal> setUp)
	{
		check(state, fixture, setUp, modal -> {});
	}

	private void check(String state, String fixture, Consumer<Modal> setUp, Consumer<Modal> then)
	{
		FixturePage page = new FixturePage("<div wicket:id=\"modal\"></div>");
		Modal modal = new Modal("modal");
		modal.setMarkupId("edit");
		page.add(modal);
		setUp.accept(modal);
		tester.startPage(page);
		then.accept(modal);
		tester.startPage(page);
		String written = ContractFixtures.rendered(tester.getLastResponseAsString());
		JSONObject contract = ContractFixtures.contract("dialog");
		assertEquals(List.of(), ContractFixtures.check(contract,
			ContractFixtures.fixture("dialog", fixture), written, state + " " + fixture),
			state + " " + fixture + ": " + written);
	}
}
