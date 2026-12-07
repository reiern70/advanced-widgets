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
package com.antiliacode.widgets.upload;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

import org.apache.wicket.MarkupContainer;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.IMarkupResourceStreamProvider;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.upload.resource.FolderUploadsFileManager;
import org.apache.wicket.mock.MockApplication;
import org.apache.wicket.protocol.http.WebApplication;
import org.apache.wicket.util.file.File;
import org.apache.wicket.util.lang.Bytes;
import org.apache.wicket.util.resource.IResourceStream;
import org.apache.wicket.util.resource.StringResourceStream;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.antiliacode.widgets.upload.FilePickerBehavior.Design;

/**
 * Tests {@link ResumableUploadField}: the uploader of the theme, its settings and its callback.
 */
class ResumableUploadFieldTest extends WicketTestCase
{
	@TempDir
	static Path folder;

	@Override
	protected WebApplication newApplication()
	{
		return new MockApplication()
		{
			@Override
			protected void init()
			{
				super.init();
				mountResource("resumable-uploads", new ResumableUploadResourceReference(
					new FolderUploadsFileManager(new File(folder.resolve("stored").toString())),
					folder.resolve("parts").toFile()).setMaxFileSize(Bytes.bytes(100))
					.setMaxChunkSize(Bytes.bytes(40)));
			}
		};
	}

	/**
	 * @return the first tag of the page that starts so
	 */
	private static String tagOf(String page, String start)
	{
		int at = page.indexOf(start);
		assertTrue(at >= 0, start + " in " + page);
		return page.substring(at, page.indexOf('>', at) + 1);
	}

	@Test
	void writesTheMarkupOfTheUploaderWithTheSettingsOfWicketsField()
	{
		TestField field = new TestField("files");
		field.setAccept("text/*").setDesign(Design.BUTTON).setMultiple(false).setAutoStart(false)
			.setKeepingOnPage(false);
		field.setChunkSize(Bytes.bytes(100)).setParallelUploads(3).setRemembering(false);
		tester.startPage(new TestPage(field));
		String page = tester.getLastResponseAsString();
		assertFalse(page.contains("new Wicket.ResumableUploadToResourceField("),
			"not the script of Wicket's field");
		assertFalse(page.contains("Wicket.Upload.resumable("), "nor a script of its own");
		assertEquals(field.getMarkupId() + "-upload", field.getUploaderMarkupId());
		String root = tagOf(page, "<div id=\"" + field.getUploaderMarkupId() + "\"");
		assertTrue(root.contains(" data-antilia-upload=\"../resumable-uploads\""), root);
		assertTrue(root.contains(" data-max-files=\"1\""), root);
		assertTrue(root.contains(" data-at-once=\"3\""), root);
		assertTrue(root.contains(" data-auto-start=\"false\""), root);
		assertTrue(root.contains(" data-keep-on-page=\"false\""), root);
		assertTrue(root.contains(" data-ask-to-resume=\"true\""), root);
		assertTrue(root.contains(" data-remember=\"false\""), root);
		assertTrue(root.contains(" data-recall=\"true\""), root);
		assertTrue(root.contains(" data-max-size=\"100\""), root);
		assertTrue(root.contains(" data-chunk-size=\"40\""), "at most what the resource takes");
		assertTrue(root.contains(" data-place=\"" + TestPage.class.getName() + ":" +
			field.getPageRelativePath() + "\""), "the place of the field, the same on every page");
		assertTrue(root.contains(" data-locale=\"en-US\""), root);
		for (String event : List.of("uploaded", "failed", "canceled"))
		{
			assertTrue(root.matches("(?s).* data-antilia-on-" + event + "=\"[^\"]*event=" + event +
				"\".*"), root);
		}
		assertTrue(tagOf(page, "<input type=\"hidden\" name=\"files.grant\"")
			.matches("(?s).* value=\"[^\"]{20,}\".*"), "the grant of the field");
		String input = tagOf(page, "<input type=\"file\"");
		assertTrue(input.contains("accept=\"text/*\""), input);
		assertTrue(input.contains("antilia-file-picker-native"), input);
		assertFalse(input.contains("multiple"), input);
		assertTrue(page.contains("antilia-file-picker-button"), "the design of the picker");
		assertTrue(page.contains("<li data-text=\"pause\">Pause {0}</li>"), page);
		assertTrue(page.contains("<li data-text=\"ready\">"), "a field not starting at once");
		assertTrue(page.contains(
			"<li data-text=\"reconnected\">The connection is back. Resume the uploads?</li>"), page);
		assertTrue(page.contains("<li data-error=\"antilia-upload-too-large\">" +
			"Larger than 100 B, the most for a file.</li>"), page);
		assertTrue(page.contains("<li data-error=\"antilia-upload-too-many\">" +
			"One file at most: take it out first.</li>"), page);
	}

	@Test
	void wordsTheRefusalsInTheLanguageOfTheSession()
	{
		tester.getSession().setLocale(Locale.GERMAN);
		TestField field = new TestField("files");
		tester.startPage(new TestPage(field));
		String page = tester.getLastResponseAsString();
		assertTrue(page.contains("<li data-error=\"antilia-upload-too-many-at-once\">" +
			"Höchstens 10 Uploads zugleich: beenden oder brechen Sie zuerst einen ab.</li>"), page);
		assertTrue(page.contains("<li data-text=\"reconnected\">" +
			"Die Verbindung ist wieder da. Die Uploads fortsetzen?</li>"), page);
		assertTrue(tagOf(page, "<div id=\"" + field.getUploaderMarkupId() + "\"")
			.contains(" data-locale=\"de\""));
	}

	@Test
	void wordsTheErrorsTheUploaderTells()
	{
		TestField field = new TestField("files");
		field.setMultiple(false);
		tester.startPage(new TestPage(field));
		tell(field, "failed", "antilia-upload-no-room");
		tell(field, "failed", "antilia-upload-too-many");
		tell(field, "failed", "server-error");
		assertEquals(List.of("The server has no room for the file now: try again later.",
			"One file at most: take it out first.", "The upload failed."), field.failures);
		tell(field, "canceled", null);
		assertEquals(1, field.canceled);
		tell(field, "unknown", null);
		assertEquals(3, field.failures.size());
		field.setMultiple(true);
		tell(field, "failed", "antilia-upload-too-many");
		assertEquals("The upload failed.", field.failures.get(3), "none when it takes any number");
		assertEquals(1, field.canceled);
	}

	@Test
	void publishesTheCallsOfItsUploader()
	{
		TestField field = new TestField("files");
		tester.startPage(new TestPage(field));
		String id = field.getUploaderMarkupId();
		assertEquals("Wicket.Event.publish(\"/antilia/call/antilia.upload.start\", {\"id\":\"" + id +
			"\"});", field.getTriggerUploadScript());
		assertEquals("Wicket.Event.publish(\"/antilia/call/antilia.upload.cancel\", {\"id\":\"" +
			id + "\"});", field.getTriggerCancelUploadScript());
		assertEquals("Wicket.Event.publish(\"/antilia/call/antilia.upload.pause\", {\"id\":\"" + id +
			"\"});", field.getTriggerPauseUploadScript());
		assertEquals("Wicket.Event.publish(\"/antilia/call/antilia.upload.resume\", {\"id\":\"" +
			id + "\"});", field.getTriggerResumeUploadScript());
	}

	/** Tells the field of an event of its uploader, as the uploader does. */
	private void tell(TestField field, String event, String error)
	{
		tester.getRequest().setParameter("event", event);
		tester.getRequest().setParameter("name", "a.txt");
		if (error != null)
		{
			tester.getRequest().setParameter("error", error);
		}
		tester.executeBehavior(callbackOf(field));
	}

	@Test
	void isAnInputOfFiles()
	{
		assertThrows(Exception.class,
			() -> tester.startPage(new TestPage(new TestField("files"), "<div wicket:id=\"files\"></div>")));
	}

	/**
	 * @return the callback of the field itself, rather than that of Wicket's field it extends
	 */
	static AbstractDefaultAjaxBehavior callbackOf(ResumableUploadField field)
	{
		return field.getBehaviors(AbstractDefaultAjaxBehavior.class)
			.stream()
			.filter(behavior -> behavior.getClass().getName().endsWith("ResumableUploadField$Callback"))
			.findFirst()
			.orElseThrow();
	}

	private static class TestField extends ResumableUploadField
	{
		private static final long serialVersionUID = 1L;

		final List<String> names = new ArrayList<>();

		final List<byte[]> bytes = new ArrayList<>();

		final List<String> failures = new ArrayList<>();

		int canceled;

		TestField(String id)
		{
			super(id);
		}

		@Override
		protected void onUploadCanceled(AjaxRequestTarget target)
		{
			canceled++;
		}

		@Override
		protected void onUploadSuccess(AjaxRequestTarget target, List<UploadInfo> infos)
		{
			infos.forEach(info -> {
				names.add(info.getClientFileName());
				bytes.add(info.get());
			});
		}

		@Override
		protected void onUploadFailure(AjaxRequestTarget target, String errorInfo)
		{
			failures.add(errorInfo);
		}
	}

	public static class TestPage extends WebPage implements IMarkupResourceStreamProvider
	{
		private static final long serialVersionUID = 1L;

		private final String markup;

		TestPage(ResumableUploadField field)
		{
			this(field, "<input type=\"file\" wicket:id=\"files\"/>");
		}

		TestPage(ResumableUploadField field, String markup)
		{
			this.markup = markup;
			add(field);
		}

		@Override
		public IResourceStream getMarkupResourceStream(MarkupContainer container,
			Class<?> containerClass)
		{
			return new StringResourceStream("<html><head></head><body>" + markup +
				"</body></html>");
		}
	}
}
