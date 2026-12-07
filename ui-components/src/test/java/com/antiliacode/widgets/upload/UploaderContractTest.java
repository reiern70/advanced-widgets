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

import java.nio.file.Path;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.function.Consumer;
import java.util.function.Supplier;

import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.upload.resource.FolderUploadsFileManager;
import org.apache.wicket.mock.MockApplication;
import org.apache.wicket.protocol.http.WebApplication;
import org.apache.wicket.util.file.File;
import org.apache.wicket.util.lang.Bytes;
import org.apache.wicket.util.tester.WicketTestCase;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import com.antiliacode.widgets.ContractFixtures;
import com.antiliacode.widgets.ContractFixtures.FixturePage;
import com.antiliacode.widgets.upload.FilePickerBehavior.Design;

/**
 * The markup ResumableUploadField writes is that of the upload fields' contract in
 * {@code @antilia/rendered}: each state the server writes is rendered and compared with the
 * contract's fixtures.
 */
class UploaderContractTest extends WicketTestCase
{
	/** The states only a browser reaches, which no server writes. */
	private static final Set<String> BROWSER = Set.of("ready", "taken", "uploading", "paused",
		"done", "failed", "recalled", "reconnected", "over", "rejected");

	private static final String IMAGES = "image/png,.png,image/jpeg,.jpg,.jpeg";

	/** The page of each fixture the server writes. */
	private static final Map<String, Supplier<? extends WebPage>> PAGES = Map.of(
		"written.html", () -> photos(field -> {
		}),
		"no-script.html", () -> photos(field -> {
		}),
		"written-one.html", () -> notes(true),
		"written-button.html", () -> photos(field -> field.setDesign(Design.BUTTON)),
		"settings.html", () -> photos(field -> {
			field.setFileCountMax(-1);
			field.setParallelUploads(2).setAutoStart(false).setKeepingOnPage(true)
				.setAskingToResume(false).setRemembering(false).setRecalling(false);
		}),
		"disabled.html", () -> notes(false),
		"offering.html", () -> photos(field -> field.offered = List.of(new TrackedUpload(
			"2c95d482b64c6f5505db2b29d2790feb", "owner", null, "photos", "form:photos", "beach.png",
			"image/png", 1, 33, 16, Instant.EPOCH, Instant.EPOCH, null, null))));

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
				mountResource("uploads", new ResumableUploadResourceReference(
					new FolderUploadsFileManager(new File(folder.resolve("stored").toString())),
					folder.resolve("parts").toFile()));
			}
		};
	}

	@Test
	void writesEachStateAServerWritesAsItsFixtures()
	{
		ContractFixtures.checkStates(tester, "uploader", BROWSER, PAGES, Locale.ENGLISH);
	}

	@Test
	void findsMarkupThatBreaksTheContract()
	{
		tester.getSession().setLocale(Locale.ENGLISH);
		tester.startPage(PAGES.get("written.html").get());
		String written = ContractFixtures.rendered(tester.getLastResponseAsString());
		String fixture = ContractFixtures.fixture("uploader", "written.html");

		assertEquals(List.of(), ContractFixtures.check(ContractFixtures.contract("uploader"),
			fixture, written, "written"));
		assertEquals(List.of(
			"written: div has data-antilia-upload=\"https://elsewhere.example/uploads\", not a " +
				"URL of the page's origin",
			"written: div has the attributes [aria-required, data-antilia-upload, " +
				"data-antilia-uploaded, data-chunk-size, data-item-done, data-item-failed, " +
				"data-item-paused, data-locale, data-max-files, data-max-size, data-place, " +
				"data-status-done, data-status-failed, data-zone-invalid, data-zone-over], not " +
				"[aria-required, data-antilia-upload, data-chunk-size, data-item-done, " +
				"data-item-failed, data-item-paused, data-locale, data-max-files, data-max-size, " +
				"data-place, data-status-done, data-status-failed, data-zone-invalid, " +
				"data-zone-over]",
			"written: li says \"Two files at most\", not \"2 files at most: take one out first.\"",
			"div has data-antilia-uploaded, which the contract does not name"),
			ContractFixtures.check(ContractFixtures.contract("uploader"), fixture,
				written.replaceFirst("data-antilia-upload=\"[^\"]*\"",
					"data-antilia-upload=\"https://elsewhere.example/uploads\" " +
						"data-antilia-uploaded=\"x\"")
					.replace(">2 files at most: take one out first.<", ">Two files at most<"),
				"written"));
	}

	/** The field of pictures, of two files at most of 1000 bytes, required. */
	private static TestPage photos(Consumer<TestField> settings)
	{
		TestField field = new TestField("photos");
		field.setFileMaxSize(Bytes.bytes(1000));
		field.setFileCountMax(2);
		field.setChunkSize(Bytes.megabytes(1)).setAccept(IMAGES);
		field.setRequired(true);
		settings.accept(field);
		return new TestPage(field);
	}

	/** The field of one note of 100 MB at most. */
	private static TestPage notes(boolean enabled)
	{
		TestField field = new TestField("notes");
		field.setFileMaxSize(Bytes.megabytes(100));
		field.setChunkSize(Bytes.megabytes(1)).setMultiple(false);
		if (enabled)
		{
			field.setAccept("text/*,.txt,.csv,.md,.json");
		}
		field.setEnabled(enabled);
		return new TestPage(field);
	}

	private static class TestField extends ResumableUploadField
	{
		private static final long serialVersionUID = 1L;

		List<TrackedUpload> offered = List.of();

		TestField(String id)
		{
			super(id);
		}

		@Override
		protected List<TrackedUpload> getRecalledUploads()
		{
			return offered;
		}

		@Override
		protected void onUploadSuccess(AjaxRequestTarget target, List<UploadInfo> infos)
		{
		}
	}

	/** A page of one upload field. */
	public static class TestPage extends FixturePage
	{
		private static final long serialVersionUID = 1L;

		TestPage(ResumableUploadField field)
		{
			super("<input type=\"file\" wicket:id=\"" + field.getId() + "\"/>");
			add(field);
		}
	}
}
