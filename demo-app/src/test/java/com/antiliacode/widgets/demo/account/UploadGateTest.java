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

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.time.Instant;
import java.util.Locale;

import org.apache.wicket.RuntimeConfigurationType;
import org.apache.wicket.Session;
import org.apache.wicket.protocol.http.mock.MockServletContext;
import org.apache.wicket.util.tester.FormTester;
import org.apache.wicket.util.tester.WicketTester;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.antiliacode.widgets.demo.DemoSession;
import com.antiliacode.widgets.demo.WicketApplication;
import com.antiliacode.widgets.demo.dropdown.DropdownPage;
import com.antiliacode.widgets.demo.upload.UploadPage;

/**
 * Files are taken only from a session that showed there is a person, see {@link UploadGate}.
 */
class UploadGateTest
{
	private WicketTester tester;

	@BeforeEach
	void start()
	{
		tester = new WicketTester(new WicketApplication()
		{
			@Override
			public RuntimeConfigurationType getConfigurationType()
			{
				return RuntimeConfigurationType.DEPLOYMENT;
			}
		});
		tester.getSession().setLocale(Locale.ENGLISH);
	}

	@AfterEach
	void stop()
	{
		tester.destroy();
	}

	private int status(String method, String path, String contentType)
	{
		tester.getRequest().setMethod(method);
		if (contentType != null)
		{
			// the mock tells the type of a multipart body only so
			tester.getRequest().setHeader("Content-Type", contentType);
			tester.getRequest().setUseMultiPartContentType(contentType.startsWith("multipart/"));
		}
		tester.executeUrl(path);
		return tester.getLastResponse().getStatus();
	}

	private void answer(String letters)
	{
		// the tester keeps the messages shown, which a browser's next request finds gone
		tester.cleanupFeedbackMessages();
		FormTester form = tester.newFormTester("uploadGate:form");
		form.setValue("captcha:answer", letters);
		tester.executeAjaxEvent("uploadGate:form:submit", "click");
	}

	private Captcha captcha()
	{
		return ((UploadGatePanel)tester.getComponentFromLastRenderedPage("uploadGate")).getCaptcha();
	}

	private String letters()
	{
		return CaptchaToken.letters(captcha().getToken(), Instant.now()).orElseThrow();
	}

	@Test
	void tellsWhatBringsFiles()
	{
		assertTrue(UploadGate.bringsFiles("POST", "multipart/form-data; boundary=x", "wizard"));
		assertTrue(UploadGate.bringsFiles("POST", " Multipart/Form-Data", "any/page"));
		assertTrue(UploadGate.bringsFiles("POST", null, "uploads"));
		assertTrue(UploadGate.bringsFiles("PATCH", "application/offset+octet-stream",
			"resumable-uploads/abc"));
		assertTrue(UploadGate.bringsFiles("DELETE", null, "resumable-uploads/abc"));
		assertTrue(UploadGate.bringsFiles("POST", "application/octet-stream", "rich-text-images"));
		assertFalse(UploadGate.bringsFiles("GET", null, "rich-text-images/a.png"));
		// the message of a websocket
		assertFalse(UploadGate.bringsFiles(null, null, "wicket/websocket"));
		assertFalse(UploadGate.bringsFiles("POST", "application/x-www-form-urlencoded", "dropdown"));
		assertFalse(UploadGate.bringsFiles("POST", null, "uploads-of-another-kind"));
	}

	@Test
	void aVisitorSendsNoFiles()
	{
		for (String path : new String[] { "uploads", "rich-text-images", "resumable-uploads", "upload" })
		{
			assertEquals(403, status("POST", path, "multipart/form-data; boundary=x"), path);
		}
		assertEquals(403, status("PATCH", "resumable-uploads/abc",
			"application/offset+octet-stream"));
	}

	@Test
	void theLettersAreAskedWhereFilesAreSentOnly()
	{
		tester.startPage(UploadPage.class);
		tester.assertVisible("uploadGate");
		// its own texts, not those of the same key of the page
		tester.assertContains("The file was not sent: type the letters of the image first.");
		tester.startPage(DropdownPage.class);
		tester.assertInvisible("uploadGate");
	}

	@Test
	void theLettersTypedRightLetTheSessionSendFiles()
	{
		tester.startPage(UploadPage.class);
		answer(letters());

		assertTrue(DemoSession.get().isPerson());
		tester.assertInvisible("uploadGate");
		assertNotEquals(403, status("POST", "uploads", "multipart/form-data; boundary=x"));
	}

	@Test
	void theLettersTypedWrongDoNot()
	{
		tester.startPage(UploadPage.class);
		String before = captcha().getToken();
		answer("WRONG");

		assertFalse(DemoSession.get().isPerson());
		tester.assertVisible("uploadGate");
		assertTrue(tester.getLastResponseAsString().contains(
			"The letters are not those of the image."), tester.getLastResponseAsString());
		assertNotEquals(before, captcha().getToken(), "other letters");
	}

	@Test
	void tooManyWrongAnswersBlockTheAddress()
	{
		tester.startPage(UploadPage.class);
		for (int i = 0; i < SignInAttempts.MAXIMUM_FAILURES; i++)
		{
			answer("WRONG");
		}
		answer(letters());

		assertFalse(DemoSession.get().isPerson());
		assertTrue(tester.getLastResponseAsString().contains("Too many failed attempts"),
			tester.getLastResponseAsString());
	}

	@Test
	void otherLettersAreShownWithoutLoadingThePage()
	{
		tester.startPage(UploadPage.class);
		String before = captcha().getToken();
		tester.clickLink("uploadGate:form:captcha:another", true);

		assertNotEquals(before, captcha().getToken());
	}

	@Test
	void theAdministratorAndTheInitParameterNeedNoLetters()
	{
		tester.startPage(UploadPage.class);
		assertFalse(UploadGate.isOpen());

		((MockServletContext)tester.getServletContext()).addInitParameter(
			UploadGate.OPEN_PARAMETER, "true");
		assertTrue(UploadGate.isOpen());
		((MockServletContext)tester.getServletContext()).addInitParameter(
			UploadGate.OPEN_PARAMETER, "false");

		DemoSession.get().signIn(Accounts.ADMIN, Role.ADMIN);
		assertTrue(Session.exists() && UploadGate.isOpen());
	}
}
