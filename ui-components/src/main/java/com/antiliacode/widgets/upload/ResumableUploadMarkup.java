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

import java.text.NumberFormat;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TreeMap;

import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.theme.ILook;
import com.antiliacode.widgets.theme.LookPart;
import com.antiliacode.widgets.upload.FilePickerBehavior.Design;

/**
 * Writes the markup of the upload fields' contract in {@code @antilia/rendered} around the input
 * of a {@link ResumableUploadField}: its element with the settings, the grant, the picker, the
 * toolbar, the list with the uploads the field offers to go on with, and the template of the rows
 * with the texts and the refusals.
 */
final class ResumableUploadMarkup
{
	/** The icon of the zone files are dropped on. */
	private static final String CLOUD = "M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 " +
		"5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-" +
		"4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z";

	/** The icon of the button choosing files. */
	private static final String UPLOAD = "M9 16h6v-6h4l-7-7-7 7h4zm-4 2h14v2H5z";

	private static final String PLAY = "M8 5v14l11-7z";

	private static final String PAUSE = "M6 19h4V5H6v14zm8-14v14h4V5h-4z";

	private static final String CLEAR = "M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 " +
		"17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z";

	/** The texts of the uploader the markup itself shows rather than the template. */
	private static final List<String> SHOWN = List.of("list", "pauseAll", "resumeAll",
		"clearFinished");

	/** The texts only a field whose files wait to be started shows. */
	private static final List<String> STARTED = List.of("ready", "start");

	/** The units of the sizes, each 1024 times the one before. */
	private static final String[] UNITS = { "B", "KB", "MB", "GB", "TB" };

	/** What the markup is written of: the field's settings, its texts and its uploads. */
	record Field(String id, String rootId, ILook look, Locale locale, String resourceUrl,
		Map<String, String> events, String grantName, String grant, int maxFiles, int atOnce,
		boolean autoStart, boolean keepOnPage, boolean askToResume, boolean remember,
		boolean recall, long maxSize, long chunkSize, String place, boolean required,
		boolean disabled, Design design, boolean multiple, Map<String, String> texts,
		Map<String, String> pickerTexts, Map<String, String> errors, List<TrackedUpload> offered)
	{
	}

	private final Field field;

	private final StringBuilder markup;

	private ResumableUploadMarkup(Field field, int length)
	{
		this.field = field;
		markup = new StringBuilder(length + 12000);
	}

	/**
	 * @param field
	 *            what the markup is written of
	 * @param input
	 *            the markup of the field's input
	 * @return the markup of the field around its input
	 */
	static CharSequence write(Field field, CharSequence input)
	{
		ResumableUploadMarkup writer = new ResumableUploadMarkup(field, input.length());
		writer.root(input);
		return writer.markup;
	}

	/**
	 * @param bytes
	 *            a size
	 * @param locale
	 *            the language
	 * @return the size as people read it: 512 B, 1.5 KB, 20 MB
	 */
	static String sizeText(long bytes, Locale locale)
	{
		double value = bytes;
		int unit = 0;
		while (value >= 1024 && unit < UNITS.length - 1)
		{
			value /= 1024;
			unit++;
		}
		NumberFormat format = NumberFormat.getNumberInstance(locale);
		format.setGroupingUsed(false);
		format.setMaximumFractionDigits(unit == 0 || value >= 10 ? 0 : 1);
		return format.format(value) + " " + UNITS[unit];
	}

	/**
	 * @return the text with its placeholders, {0} and on, replaced by the values
	 */
	static String fill(String text, String... values)
	{
		String filled = text;
		for (int i = 0; i < values.length; i++)
		{
			filled = filled.replace("{" + i + "}", values[i]);
		}
		return filled;
	}

	/** @return the name of a text as the template holds it: serverError as server-error */
	static String dashed(String name)
	{
		return name.replaceAll("([A-Z])", "-$1").toLowerCase(Locale.ROOT);
	}

	private void root(CharSequence input)
	{
		markup.append("<div id=\"").append(escape(field.rootId()))
			.append("\" data-antilia-upload=\"").append(escape(field.resourceUrl())).append('"');
		field.events()
			.forEach((event, url) -> attribute("data-antilia-on-" + event, url));
		attribute("data-max-files", String.valueOf(field.maxFiles()));
		attribute("data-at-once", String.valueOf(field.atOnce()));
		attribute("data-auto-start", String.valueOf(field.autoStart()));
		attribute("data-keep-on-page", String.valueOf(field.keepOnPage()));
		attribute("data-ask-to-resume", String.valueOf(field.askToResume()));
		attribute("data-remember", String.valueOf(field.remember()));
		attribute("data-recall", String.valueOf(field.recall()));
		attribute("data-max-size", String.valueOf(field.maxSize()));
		attribute("data-chunk-size", String.valueOf(field.chunkSize()));
		attribute("data-place", field.place());
		attribute("data-locale", field.locale().toLanguageTag());
		attribute("data-item-done", classes(LookPart.RESUMABLE_UPLOAD_ITEM_DONE));
		attribute("data-item-failed", classes(LookPart.RESUMABLE_UPLOAD_ITEM_FAILED));
		attribute("data-item-paused", classes(LookPart.RESUMABLE_UPLOAD_ITEM_PAUSED));
		attribute("data-status-done", classes(LookPart.UPLOAD_STATUS_DONE));
		attribute("data-status-failed", classes(LookPart.UPLOAD_STATUS_FAILED));
		attribute("data-zone-over", classes(LookPart.FILE_PICKER_ZONE_OVER));
		attribute("data-zone-invalid", classes(LookPart.FILE_PICKER_ZONE_INVALID));
		if (field.required())
		{
			attribute("aria-required", "true");
		}
		markup.append("><input type=\"hidden\" name=\"").append(escape(field.grantName()))
			.append("\" value=\"").append(escape(field.grant())).append("\"><div class=\"")
			.append(classes(LookPart.RESUMABLE_UPLOAD)).append("\">").append(input);
		if (field.design() == Design.BUTTON)
		{
			button();
		}
		else
		{
			zone();
		}
		markup.append("<div class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_QUESTION))
			.append("\" hidden></div>");
		toolbar();
		list();
		markup.append("<div class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_ANNOUNCER))
			.append("\" role=\"status\"></div>");
		template();
		markup.append("</div></div>");
	}

	/** The picker as a zone to drop files on, with a button opening the browser's dialog. */
	private void zone()
	{
		markup.append("<div class=\"").append(classes(LookPart.FILE_PICKER))
			.append(" antilia-file-picker-drop-zone").append(pickerDisabled()).append("\"><div class=\"")
			.append(classes(LookPart.FILE_PICKER_ZONE)).append("\" aria-disabled=\"")
			.append(field.disabled()).append("\"><svg class=\"")
			.append(classes(LookPart.FILE_PICKER_ICON)).append('"').append(svg(CLOUD))
			.append("<span class=\"").append(classes(LookPart.FILE_PICKER_PROMPT)).append("\">")
			.append(escape(picker(field.multiple() ? "dropMany" : "drop"))).append(" <button class=\"")
			.append(classes(LookPart.BUTTON, LookPart.BUTTON_GHOST, LookPart.BUTTON_SMALL,
				LookPart.FILE_PICKER_CHOOSE))
			.append("\" type=\"button\" aria-label=\"")
			.append(escape(picker(field.multiple() ? "chooseMany" : "choose"))).append('"');
		described();
		disabled();
		markup.append("><span class=\"").append(classes(LookPart.BUTTON_LABEL)).append("\">")
			.append(escape(picker("browse")))
			.append("</span></button></span><span class=\"antilia-file-picker-status\">");
		summary();
		markup.append("</span></div>");
		pickerEnd();
	}

	/** The picker as a button opening the browser's dialog. */
	private void button()
	{
		markup.append("<div class=\"").append(classes(LookPart.FILE_PICKER))
			.append(" antilia-file-picker-button").append(pickerDisabled())
			.append("\"><button class=\"")
			.append(classes(LookPart.BUTTON, LookPart.BUTTON_SECONDARY, LookPart.BUTTON_MEDIUM,
				LookPart.FILE_PICKER_CHOOSE))
			.append("\" type=\"button\"");
		described();
		disabled();
		markup.append('>');
		icon(UPLOAD);
		markup.append("<span class=\"").append(classes(LookPart.BUTTON_LABEL)).append("\">")
			.append(escape(picker(field.multiple() ? "chooseMany" : "choose")))
			.append("</span></button>");
		summary();
		pickerEnd();
	}

	private String pickerDisabled()
	{
		return field.disabled() ? " antilia-file-picker-disabled" : "";
	}

	/** The files chosen, none, and the button clearing them. */
	private void summary()
	{
		markup.append("<span class=\"").append(classes(LookPart.FILE_PICKER_SUMMARY))
			.append("\" id=\"").append(escape(field.id() + "-summary"))
			.append("\" aria-live=\"polite\">").append(escape(picker("none")))
			.append("</span><button class=\"")
			.append(classes(LookPart.BUTTON, LookPart.BUTTON_GHOST, LookPart.BUTTON_SMALL,
				LookPart.BUTTON_ICON_ONLY, LookPart.FILE_PICKER_CLEAR))
			.append("\" type=\"button\"");
		labeled(picker("clear"));
		disabled();
		markup.append(" hidden>");
		icon(CLEAR);
		markup.append("</button>");
	}

	/** The list of the files chosen and the error of the picker. */
	private void pickerEnd()
	{
		markup.append("<ul class=\"").append(classes(LookPart.FILE_PICKER_FILES))
			.append("\" hidden></ul><div class=\"").append(classes(LookPart.FILE_PICKER_ERROR))
			.append("\" id=\"").append(escape(field.id() + "-error"))
			.append("\" role=\"alert\" hidden></div></div>");
	}

	private void described()
	{
		attribute("aria-describedby", field.id() + "-summary " + field.id() + "-error");
	}

	/** The buttons pausing and resuming all, and clearing the finished. */
	private void toolbar()
	{
		markup.append("<div class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_TOOLBAR))
			.append("\" hidden>");
		labeledButton(classes(LookPart.BUTTON, LookPart.BUTTON_SECONDARY, LookPart.BUTTON_SMALL,
			LookPart.RESUMABLE_UPLOAD_PAUSE_ALL), PAUSE, text("pauseAll"), true);
		labeledButton(classes(LookPart.BUTTON, LookPart.BUTTON_SECONDARY, LookPart.BUTTON_SMALL,
			LookPart.RESUMABLE_UPLOAD_RESUME_ALL), PLAY, text("resumeAll"), true);
		labeledButton(classes(LookPart.BUTTON, LookPart.BUTTON_GHOST, LookPart.BUTTON_SMALL,
			LookPart.RESUMABLE_UPLOAD_CLEAR), CLEAR, text("clearFinished"), true);
		markup.append("</div>");
	}

	/** The list of the uploads, with those the field offers to go on with. */
	private void list()
	{
		markup.append("<ul class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_LIST)).append('"');
		attribute("aria-label", text("list"));
		markup.append(field.offered().isEmpty() ? " hidden>" : ">");
		for (TrackedUpload upload : field.offered())
		{
			offered(upload);
		}
		markup.append("</ul>");
	}

	/** The row of an upload that did not end, which goes on once its file is chosen again. */
	private void offered(TrackedUpload upload)
	{
		String name = upload.clientFileName();
		long size = upload.length();
		long sent = Math.min(upload.offset(), size);
		int percent = size > 0 ? (int)(sent * 100 / size) : 0;
		markup.append("<li class=\"")
			.append(classes(LookPart.RESUMABLE_UPLOAD_ITEM, LookPart.RESUMABLE_UPLOAD_ITEM_PAUSED))
			.append("\" data-state=\"interrupted\"");
		attribute("data-upload-id", upload.id());
		attribute("data-size", String.valueOf(size));
		attribute("data-sent", String.valueOf(sent));
		if (upload.contentType() != null)
		{
			attribute("data-type", upload.contentType());
		}
		attribute("data-modified", String.valueOf(upload.lastModified()));
		markup.append('>');
		head(name, sizeText(size, field.locale()), fill(text("continueFile"), name), false,
			fill(text("pause"), name), true, fill(text("cancel"), name));
		progress(name, percent);
		markup.append("<div class=\"").append(classes(LookPart.UPLOAD_STATUS)).append("\">")
			.append(escape(fill(text("interrupted"), sizeText(sent, field.locale()),
				sizeText(size, field.locale()))))
			.append("</div></li>");
	}

	/** The head of a row: its name, its size and its buttons. */
	private void head(String name, String size, String play, boolean playHidden, String pause,
		boolean pauseHidden, String stop)
	{
		markup.append("<div class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_HEAD))
			.append("\"><span class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_NAME))
			.append("\">").append(escape(name)).append("</span><span class=\"")
			.append(classes(LookPart.RESUMABLE_UPLOAD_SIZE)).append("\">").append(escape(size))
			.append("</span><span class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_ACTIONS))
			.append("\">");
		iconButton(LookPart.RESUMABLE_UPLOAD_PLAY, PLAY, play, playHidden);
		iconButton(LookPart.RESUMABLE_UPLOAD_PAUSE, PAUSE, pause, pauseHidden);
		iconButton(LookPart.RESUMABLE_UPLOAD_STOP, CLEAR, stop, false);
		markup.append("</span></div>");
	}

	/** The progress bar of a row. */
	private void progress(String label, int percent)
	{
		markup.append("<div class=\"").append(classes(LookPart.PROGRESS, LookPart.PROGRESS_STILL))
			.append("\"><progress class=\"").append(classes(LookPart.PROGRESS_VALUE))
			.append("\" max=\"100\" value=\"").append(percent).append('"');
		attribute("aria-label", label);
		markup.append('>').append(percent).append("%</progress><span class=\"")
			.append(classes(LookPart.PROGRESS_LABEL)).append("\" aria-hidden=\"true\">")
			.append(percent).append("%</span></div>");
	}

	/** The template: a row, the question's parts, the texts and the refusals. */
	private void template()
	{
		markup.append("<template><li class=\"").append(classes(LookPart.RESUMABLE_UPLOAD_ITEM))
			.append("\">");
		head("", "", unnamed("resume"), true, unnamed("pause"), false, unnamed("cancel"));
		progress("", 0);
		markup.append("<div class=\"").append(classes(LookPart.UPLOAD_STATUS))
			.append("\"></div></li><span class=\"")
			.append(classes(LookPart.RESUMABLE_UPLOAD_QUESTION_TEXT)).append("\"></span><span class=\"")
			.append(classes(LookPart.RESUMABLE_UPLOAD_QUESTION_ACTIONS)).append("\">");
		labeledButton(classes(LookPart.BUTTON, LookPart.BUTTON_PRIMARY, LookPart.BUTTON_SMALL,
			LookPart.RESUMABLE_UPLOAD_QUESTION_RESUME), PLAY, "", false);
		labeledButton(classes(LookPart.BUTTON, LookPart.BUTTON_SECONDARY, LookPart.BUTTON_SMALL,
			LookPart.RESUMABLE_UPLOAD_QUESTION_CANCEL), CLEAR, "", false);
		markup.append("</span><ul>");
		Map<String, String> texts = new TreeMap<>();
		field.texts().forEach((name, text) -> {
			if (!SHOWN.contains(name) && (!field.autoStart() || !STARTED.contains(name)))
			{
				texts.put(dashed(name), text);
			}
		});
		texts.put("rejected", picker("rejected"));
		texts.forEach((name, text) -> markup.append("<li data-text=\"").append(escape(name))
			.append("\">").append(escape(text)).append("</li>"));
		field.errors().forEach((key, text) -> markup.append("<li data-error=\"")
			.append(escape(key)).append("\">").append(escape(text)).append("</li>"));
		markup.append("</ul></template>");
	}

	/** @return the text of a button without the file's name it takes, as the template's rows */
	private String unnamed(String name)
	{
		return fill(text(name), "").strip();
	}

	private void iconButton(LookPart part, String icon, String label, boolean hidden)
	{
		markup.append("<button class=\"")
			.append(classes(LookPart.BUTTON, LookPart.BUTTON_GHOST, LookPart.BUTTON_SMALL,
				LookPart.BUTTON_ICON_ONLY, part))
			.append("\" type=\"button\"");
		labeled(label);
		disabled();
		markup.append(hidden ? " hidden>" : ">");
		icon(icon);
		markup.append("</button>");
	}

	private void labeledButton(String classes, String icon, String label, boolean hidden)
	{
		markup.append("<button class=\"").append(classes).append("\" type=\"button\"");
		disabled();
		markup.append(hidden ? " hidden>" : ">");
		icon(icon);
		markup.append("<span class=\"").append(classes(LookPart.BUTTON_LABEL)).append("\">")
			.append(escape(label)).append("</span></button>");
	}

	private void labeled(String label)
	{
		attribute("aria-label", label);
		attribute("title", label);
	}

	private void disabled()
	{
		if (field.disabled())
		{
			markup.append(" disabled");
		}
	}

	private void icon(String path)
	{
		markup.append("<span class=\"").append(classes(LookPart.BUTTON_ICON))
			.append("\" aria-hidden=\"true\"><svg").append(svg(path)).append("</span>");
	}

	/** @return the rest of an svg element of an icon of 24 by 24, after its name */
	private static String svg(String path)
	{
		return " viewBox=\"0 0 24 24\" aria-hidden=\"true\" focusable=\"false\"><path " +
			"fill=\"currentColor\" d=\"" + path + "\"></path></svg>";
	}

	private void attribute(String name, String value)
	{
		markup.append(' ').append(name).append("=\"").append(escape(value)).append('"');
	}

	private String text(String name)
	{
		return field.texts().get(name);
	}

	private String picker(String name)
	{
		return field.pickerTexts().get(name);
	}

	private String classes(LookPart... parts)
	{
		return escape(field.look().getPartClasses(parts));
	}

	private static String escape(String text)
	{
		return Strings.escapeMarkup(text).toString();
	}
}
