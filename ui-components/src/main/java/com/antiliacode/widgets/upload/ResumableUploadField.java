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

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.apache.wicket.Component;
import org.apache.wicket.ajax.AbstractDefaultAjaxBehavior;
import org.apache.wicket.ajax.AjaxRequestTarget;
import org.apache.wicket.ajax.IAjaxRegionMarkupIdProvider;
import org.apache.wicket.ajax.attributes.AjaxAttributeName;
import org.apache.wicket.ajax.attributes.AjaxRequestAttributes;
import org.apache.wicket.core.request.handler.IPartialPageRequestHandler;
import org.apache.wicket.markup.ComponentTag;
import org.apache.wicket.markup.head.CssHeaderItem;
import org.apache.wicket.markup.head.IHeaderResponse;
import org.apache.wicket.markup.html.form.Form;
import org.apache.wicket.markup.html.form.upload.resource.FileUploadToResourceField;
import org.apache.wicket.markup.html.form.upload.resource.IUploadsFileManager;
import org.apache.wicket.markup.transformer.AbstractTransformerBehavior;
import org.apache.wicket.model.Model;
import org.apache.wicket.request.IRequestParameters;
import org.apache.wicket.request.mapper.parameter.PageParameters;
import org.apache.wicket.request.resource.CssResourceReference;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.resource.CoreLibrariesContributor;
import org.apache.wicket.util.encoding.UrlEncoder;
import org.apache.wicket.util.lang.Args;
import org.apache.wicket.util.lang.Bytes;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.ScriptJson;
import com.antiliacode.widgets.theme.Looks;
import com.antiliacode.widgets.upload.FilePickerBehavior.Design;
import com.github.openjson.JSONArray;
import com.github.openjson.JSONObject;

/**
 * A {@link FileUploadToResourceField} whose files go in chunks over the tus protocol to a
 * {@link ResumableUploadResourceReference}, each paused, resumed or canceled by the user, and going
 * on after a broken connection or a reload of the page without sending again what the server
 * holds. Around the field's input it writes the markup of the upload fields' contract of
 * {@code @antilia/rendered}, whose module sends the files: the file picker of the theme, as a zone
 * to drop files on or a button, and a row of each file: its name, its size, its progress bar
 * telling what was sent, how fast and how long it still takes, and its buttons pausing, resuming
 * and canceling it; then buttons pausing and resuming all.
 * <p>
 * Wicket 11 has no resumable upload: this field and the reference are those proposed for Wicket
 * 12, {@code ResumableUploadToResourceField} in its experimental module wicket-resumable-upload,
 * with the same names and settings. Moving to Wicket 12, an application keeps this field, whose
 * widgets build on Wicket's there, and may import the reference from Wicket.
 * <p>
 * The application mounts the reference in its {@code init()}, with the
 * {@link IUploadsFileManager} the whole files go to, and its limits; the field tells the browser
 * those it has to know. Once the server stored a whole file,
 * {@link #onUploadSuccess(AjaxRequestTarget, List)} gets it;
 * {@link #onUploadFailure(AjaxRequestTarget, String)} and
 * {@link #onUploadCanceled(AjaxRequestTarget)} hear of the others, as for any
 * {@link FileUploadToResourceField}. The field's markup is an {@code <input type="file">}.
 *
 * <pre>
 * add(new ResumableUploadField("files")
 * {
 * 	&#64;Override
 * 	protected void onUploadSuccess(AjaxRequestTarget target, List&lt;UploadInfo&gt; infos)
 * 	{
 * 		...
 * 	}
 * });
 * </pre>
 *
 * After a broken connection a file goes on by itself; once the connection is lost for longer than
 * {@link #setRetryTimeout(Duration) the retry timeout}, a VPN that went down for example, the field
 * waits for the server to answer again and then asks above its rows whether to resume the files or
 * cancel them, unless it is not {@link #setAskingToResume(boolean) asking}.
 * <p>
 * The browser keeps the address of each upload not finished in its {@code localStorage}, with the
 * place of the field, {@link #getRememberedAs()}: after a reload, the field in the same place shows
 * them, how far each got, and asks whether to go on with them, which they do once their files are
 * chosen again; {@link #setRemembering(boolean)} turns that off. With the uploads belonging to the
 * user rather than the session, see {@link ResumableUploadResourceReference#getCurrentOwner()},
 * that holds after the session expired too. Whether a page rendered before the session ended can
 * go on with them depends on the key that signs the grant of the field, see
 * {@link ResumableUploadResourceReference#setGrantSigner(IUploadGrantSigner)}: when the server
 * refuses the grant, the field tells the user to load the page again, and the page loaded offers
 * to go on with the uploads. A field rendered again via Ajax stops the files it was sending:
 * render it once, and update the components around it. The page asks before it is left while
 * files are being sent, unless {@link #setKeepingOnPage(boolean)} says otherwise.
 *
 * @since 11.0.0
 */
public abstract class ResumableUploadField extends FileUploadToResourceField
{
	private static final long serialVersionUID = 1L;

	/**
	 * How often the browser asks the server how many bytes it holds while a chunk is being sent,
	 * for the progress: the bytes the browser handed to the network may be megabytes ahead.
	 *
	 * @deprecated the module of {@code @antilia/rendered} shows the bytes the browser sent
	 */
	@Deprecated(since = "11.0.0")
	public static final int PROGRESS_POLL_MILLIS = 1000;

	/** The style sheet of the field's markup where no script runs. */
	public static final ResourceReference SERVER_CSS = new CssResourceReference(
		ResumableUploadField.class, "antilia-upload-server.css");

	/** The parameter of the callback naming the event of the module it tells. */
	static final String EVENT = "event";

	/** What the id of the field's element adds to the id of its input. */
	private static final String ROOT = "-upload";

	/** The class of the input, which the picker stands for. */
	private static final String NATIVE = "antilia-file-picker-native";

	/** The topic of Wicket's events the module hears a call of, followed by its name. */
	private static final String CALL = "/antilia/call/";

	/** The events of the module the field hears. */
	static final List<String> EVENTS = List.of("uploaded", "failed", "canceled");

	/** The resource key of the text of more files than the field takes. */
	public static final String TOO_MANY_FILES_RESOURCE_KEY = "resumableUploadTooManyFiles";

	/** The resource key of the text of more files than one, for a field taking one. */
	public static final String ONE_FILE_RESOURCE_KEY = "resumableUploadOneFile";

	/** The resource key of the text of a file of a type the field does not take. */
	public static final String WRONG_TYPE_RESOURCE_KEY = "resumableUploadWrongType";

	/** The size of a chunk by default. */
	public static final Bytes DEFAULT_CHUNK_SIZE = Bytes.megabytes(8);

	/** The number of files sent at the same time by default. */
	public static final int DEFAULT_PARALLEL_UPLOADS = 2;

	/**
	 * How long an upload keeps trying again by itself by default, before it takes the connection
	 * for lost.
	 */
	public static final Duration DEFAULT_RETRY_TIMEOUT = Duration.ofSeconds(40);

	/**
	 * How often at most an upload that lost the connection looks whether the server answers again,
	 * by default.
	 */
	public static final Duration DEFAULT_RECONNECT_CHECK_INTERVAL = Duration.ofSeconds(30);

	/** How long a request may send or get nothing before it is given up, by default. */
	public static final Duration DEFAULT_STALL_TIMEOUT = Duration.ofSeconds(30);

	/**
	 * How long after an upload last sent something another page takes it for in use, by default.
	 */
	public static final Duration DEFAULT_IN_USE_TIMEOUT = Duration.ofSeconds(20);

	/** The first waits before looking whether the server answers again, in milliseconds. */
	private static final long[] RECONNECT_CHECK_STEPS = { 5000, 10000, 20000 };

	/** The resource key of the text of a file larger than the limits allow. */
	public static final String UPLOAD_TOO_LARGE_RESOURCE_KEY = "resumableUploadTooLarge";

	/** The resource key of the text of a session that has too many uploads running at once. */
	public static final String TOO_MANY_UPLOADS_RESOURCE_KEY = "resumableUploadTooMany";

	/** The resource key of the text of a session whose uploads together are too large. */
	public static final String TOO_MUCH_RESOURCE_KEY = "resumableUploadTooMuch";

	/** The resource key of the text of a server that has no room for a file now. */
	public static final String NO_ROOM_RESOURCE_KEY = "resumableUploadNoRoom";

	/** The resource key of the text of an upload the server no longer has. */
	public static final String UPLOAD_LOST_RESOURCE_KEY = "resumableUploadLost";

	/**
	 * The resource key of the text of a grant the server refuses: one signed with a key it no
	 * longer has, that of an ended session for example, expired, or made for another owner. The
	 * page has to be loaded again.
	 */
	public static final String GRANT_REFUSED_RESOURCE_KEY = "resumableUploadGrantRefused";

	/** The resource key of the text of an upload that failed, for no reason the browser knows. */
	public static final String UPLOAD_FAILED_RESOURCE_KEY = "uploadToResourceFailed";

	/** The resource key of the text of an upload whose requests got no answer. */
	public static final String CONNECTION_LOST_RESOURCE_KEY = "uploadConnectionLost";

	/** The resource key of the text of an upload without files. */
	static final String NO_FILE_SELECTED_RESOURCE_KEY = "wicket.no.files.selected";

	/** The waits before the tries again, in milliseconds, the last one again and again. */
	private static final long[] RETRY_STEPS = { 0, 1000, 3000, 5000, 10000, 20000, 30000 };

	private static final Set<String> RESUMABLE_ERROR_KEYS = Set.of(UPLOAD_TOO_LARGE_RESOURCE_KEY,
		TOO_MANY_UPLOADS_RESOURCE_KEY, TOO_MUCH_RESOURCE_KEY, NO_ROOM_RESOURCE_KEY,
		UPLOAD_LOST_RESOURCE_KEY, GRANT_REFUSED_RESOURCE_KEY, TOO_MANY_FILES_RESOURCE_KEY,
		ONE_FILE_RESOURCE_KEY, WRONG_TYPE_RESOURCE_KEY);

	/**
	 * The resource keys of the errors the module tells by the keys of the contract, or by its
	 * own: those a field takes many files of; a field of one file words too many as
	 * {@link #ONE_FILE_RESOURCE_KEY}.
	 */
	private static final Map<String, String> CONTRACT_ERROR_KEYS = Map.ofEntries(
		Map.entry("antilia-upload-too-large", UPLOAD_TOO_LARGE_RESOURCE_KEY),
		Map.entry("too-large", UPLOAD_TOO_LARGE_RESOURCE_KEY),
		Map.entry("antilia-upload-too-many", TOO_MANY_FILES_RESOURCE_KEY),
		Map.entry("antilia-upload-too-many-at-once", TOO_MANY_UPLOADS_RESOURCE_KEY),
		Map.entry("antilia-upload-wrong-type", WRONG_TYPE_RESOURCE_KEY),
		Map.entry("antilia-upload-grant", GRANT_REFUSED_RESOURCE_KEY),
		Map.entry("antilia-upload-no-room", NO_ROOM_RESOURCE_KEY),
		Map.entry("antilia-upload-lost", UPLOAD_LOST_RESOURCE_KEY),
		Map.entry("lost", CONNECTION_LOST_RESOURCE_KEY));

	/** The keys of the refusals of the contract, in the order the template holds them. */
	private static final List<String> REFUSALS = List.of("antilia-upload-too-large",
		"antilia-upload-too-many", "antilia-upload-too-many-at-once", "antilia-upload-wrong-type",
		"antilia-upload-grant", "antilia-upload-no-room", "antilia-upload-lost");

	private static final Set<String> ERROR_RESOURCE_KEYS = Set.of(NO_FILE_SELECTED_RESOURCE_KEY,
		CONNECTION_LOST_RESOURCE_KEY, Form.UPLOAD_TOO_LARGE_RESOURCE_KEY,
		Form.UPLOAD_SINGLE_FILE_TOO_LARGE_RESOURCE_KEY, Form.UPLOAD_TOO_MANY_FILES_RESOURCE_KEY);

	/** The texts of the uploader, under {@code ResumableUploader.} in the Initializer's bundles. */
	static final String[] TEXTS = { "list", "ready", "queued", "starting", "sent", "rate",
			"remaining", "paused", "retrying", "offline", "interrupted", "disconnected", "done",
			"failed", "lost", "serverError", "canceled", "tooLarge", "start", "pause", "resume",
			"cancel", "remove", "pauseAll", "resumeAll", "clearFinished", "reconnected", "recalled",
			"resumeUploads", "cancelUploads", "continueUploads", "discardUploads", "continueFile" };

	/** The texts of the picker, under {@code FilePicker.}. */
	static final String[] PICKER_TEXTS = { "choose", "chooseMany", "drop", "dropMany", "browse",
			"none", "chosen", "clear", "rejected", "tooLarge", "tooMany", "tooMuch", "remove" };

	/** The errors the server tells by their keys, which the rows of the files word. */
	static final String[] ERROR_KEYS = { UPLOAD_TOO_LARGE_RESOURCE_KEY,
			TOO_MANY_UPLOADS_RESOURCE_KEY, TOO_MUCH_RESOURCE_KEY, NO_ROOM_RESOURCE_KEY,
			UPLOAD_LOST_RESOURCE_KEY, GRANT_REFUSED_RESOURCE_KEY, UPLOAD_FAILED_RESOURCE_KEY };

	private Bytes chunkSize = DEFAULT_CHUNK_SIZE;

	private int parallelUploads = DEFAULT_PARALLEL_UPLOADS;

	private boolean remembering = true;

	private boolean askingToResume = true;

	private Duration retryTimeout = DEFAULT_RETRY_TIMEOUT;

	private Duration reconnectCheckInterval = DEFAULT_RECONNECT_CHECK_INTERVAL;

	private Duration stallTimeout = DEFAULT_STALL_TIMEOUT;

	private boolean recalling = true;

	private String uploadContext;

	private Duration inUseTimeout = DEFAULT_IN_USE_TIMEOUT;

	private boolean multiple = true;

	private String accept;

	private Design design = Design.DROP_ZONE;

	private boolean autoStart = true;

	private boolean keepingOnPage = true;

	private boolean overridingPatchMethod;

	private final Callback callback;

	/** The uploads the field told of, each once. */
	private final Set<String> told = new HashSet<>();

	/**
	 * @param id
	 *            component id
	 */
	public ResumableUploadField(String id)
	{
		super(id);
		callback = new Callback();
		add(callback, new Markup());
	}

	/**
	 * @return the reference the files go to, by default the one mounted in the application, see
	 *         {@link ResumableUploadResourceReference#getInstance()}
	 */
	protected ResumableUploadResourceReference getResumableUploadResourceReference()
	{
		return ResumableUploadResourceReference.getInstance();
	}

	/**
	 * @return the file manager of the reference
	 */
	@Override
	protected IUploadsFileManager fileManager()
	{
		return getResumableUploadResourceReference().getFileManager();
	}

	/**
	 * @return the size of each file at most: the lowest of {@link #setFileMaxSize(Bytes)},
	 *         {@link #setMaxSize(Bytes)} and the {@link ResumableUploadResourceReference#getMaxFileSize()
	 *         limit of the reference}
	 */
	@Override
	public Bytes getFileMaxSize()
	{
		long most = Math.min(getMaxSize().bytes(),
			getResumableUploadResourceReference().getMaxFileSize().bytes());
		Bytes fileMaxSize = super.getFileMaxSize();
		return Bytes.bytes(fileMaxSize != null ? Math.min(most, fileMaxSize.bytes()) : most);
	}

	/**
	 * @return the size of a chunk
	 */
	public Bytes getChunkSize()
	{
		return chunkSize;
	}

	/**
	 * Sets the size of the chunks the files are sent in: the smaller they are, the less is sent
	 * again after the connection broke off, and the more requests are made. The chunks are never
	 * larger than the reference takes, see
	 * {@link ResumableUploadResourceReference#setMaxChunkSize(Bytes)}.
	 *
	 * @param chunkSize
	 *            the size, {@link #DEFAULT_CHUNK_SIZE} by default
	 * @return {@code this}
	 */
	public ResumableUploadField setChunkSize(Bytes chunkSize)
	{
		Args.notNull(chunkSize, "chunkSize");
		Args.isTrue(chunkSize.bytes() > 0, "chunkSize must be positive");
		this.chunkSize = chunkSize;
		return this;
	}

	/**
	 * @return the number of files sent at the same time
	 */
	public int getParallelUploads()
	{
		return parallelUploads;
	}

	/**
	 * @param parallelUploads
	 *            the number of files sent at the same time, {@link #DEFAULT_PARALLEL_UPLOADS} by
	 *            default
	 * @return {@code this}
	 */
	public ResumableUploadField setParallelUploads(int parallelUploads)
	{
		Args.isTrue(parallelUploads > 0, "parallelUploads must be positive");
		this.parallelUploads = parallelUploads;
		return this;
	}

	/**
	 * @return whether the browser remembers the uploads that did not end
	 */
	public boolean isRemembering()
	{
		return remembering;
	}

	/**
	 * Sets whether the browser remembers the URLs of the uploads that did not end, in its local
	 * storage, with the place of the field, {@link #getRememberedAs()}, and the name, size and
	 * date of their files: after a reload of the page or a restart of the browser, the field lists
	 * those the server still has and asks whether to go on with them, and an upload goes on once
	 * the user chooses the same file again. The server keeps an upload as long as its owner lasts,
	 * the session by default, see {@link ResumableUploadResourceReference#getCurrentOwner()}, and
	 * the upload does not expire. The browser remembers no content of the files.
	 *
	 * @param remembering
	 *            whether to remember, {@code true} by default
	 * @return {@code this}
	 */
	public ResumableUploadField setRemembering(boolean remembering)
	{
		this.remembering = remembering;
		return this;
	}

	/**
	 * Names the place the uploads of the field are remembered for: the field in the same place of a
	 * later page offers to go on with them. By default it is the class of the page and the path of
	 * the field in it, since the id of the field is a new one on every page.
	 * <p>
	 * A page that edits one of several records, a document for example, adds the record, as
	 * {@code "document:" + id}, so that an upload started for one document is not offered on the
	 * page of another, where its file would go to the wrong record. Where what the file was for does
	 * not come back, the unsaved steps of an Ajax wizard after its session ended for example, the
	 * uploads should belong to the session, see
	 * {@link ResumableUploadResourceReference#getCurrentOwner()}, or not be
	 * {@link #setRecalling(boolean) recalled}.
	 *
	 * @return the place of the field
	 */
	protected String getRememberedAs()
	{
		return getPage().getClass().getName() + ':' + getPageRelativePath();
	}

	/**
	 * @return whether the field asks the user before it resumes the uploads, once the server
	 *         answers again after the connection was lost for long
	 */
	public boolean isAskingToResume()
	{
		return askingToResume;
	}

	/**
	 * Sets whether the field asks the user before it resumes the uploads once the server answers
	 * again, after the connection was lost for longer than {@link #setRetryTimeout(Duration) the
	 * retry timeout}: the user may no longer want them, or want to look at what was sent first.
	 * Else the uploads go on by themselves. Either way an upload goes on by itself after a shorter
	 * loss.
	 *
	 * @param askingToResume
	 *            whether to ask, {@code true} by default
	 * @return {@code this}
	 */
	public ResumableUploadField setAskingToResume(boolean askingToResume)
	{
		this.askingToResume = askingToResume;
		return this;
	}

	/**
	 * @return how long an upload keeps trying again by itself before it takes the connection for
	 *         lost
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public Duration getRetryTimeout()
	{
		return retryTimeout;
	}

	/**
	 * Sets how long an upload keeps trying again by itself after a request got no answer, or a
	 * busy one (5xx, 409, 423 or 429), waiting longer before each try: at once, then after 1, 3,
	 * 5, 10, 20 and then 30 seconds. Also how long it waits for the browser to be online again.
	 * After that, an upload without answers takes the connection for lost: it waits for the server
	 * to answer again and the field asks whether to resume it, see
	 * {@link #setAskingToResume(boolean)}; one with busy answers fails.
	 *
	 * @param retryTimeout
	 *            the timeout, {@link #DEFAULT_RETRY_TIMEOUT} by default; {@link Duration#ZERO} to
	 *            take the connection for lost at the first request without an answer
	 * @return {@code this}
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public ResumableUploadField setRetryTimeout(Duration retryTimeout)
	{
		Args.notNull(retryTimeout, "retryTimeout");
		Args.isTrue(!retryTimeout.isNegative(), "retryTimeout must not be negative");
		this.retryTimeout = retryTimeout;
		return this;
	}

	/**
	 * @return how often at most an upload that lost the connection looks whether the server
	 *         answers again
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public Duration getReconnectCheckInterval()
	{
		return reconnectCheckInterval;
	}

	/**
	 * Sets how often at most the field looks whether the server answers again, once the connection
	 * of its uploads is lost: after 5, 10 and 20 seconds, as long as they are shorter, and then at
	 * this interval. It also looks whenever the browser is online again or the page gets the focus.
	 *
	 * @param reconnectCheckInterval
	 *            the interval, {@link #DEFAULT_RECONNECT_CHECK_INTERVAL} by default
	 * @return {@code this}
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public ResumableUploadField setReconnectCheckInterval(Duration reconnectCheckInterval)
	{
		Args.notNull(reconnectCheckInterval, "reconnectCheckInterval");
		Args.isTrue(!reconnectCheckInterval.isNegative() && !reconnectCheckInterval.isZero(),
			"reconnectCheckInterval must be positive");
		this.reconnectCheckInterval = reconnectCheckInterval;
		return this;
	}

	/**
	 * @return the waits before each look whether the server answers again in milliseconds, the
	 *         last one again and again
	 */
	static List<Long> reconnectCheckDelaysOf(Duration interval)
	{
		List<Long> delays = new ArrayList<>();
		for (long step : RECONNECT_CHECK_STEPS)
		{
			if (step < interval.toMillis())
			{
				delays.add(step);
			}
		}
		delays.add(interval.toMillis());
		return delays;
	}

	/**
	 * @return how long a request may send or get nothing before it is given up
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public Duration getStallTimeout()
	{
		return stallTimeout;
	}

	/**
	 * Sets how long a request may send nothing, or get no answer, before it is given up and tried
	 * again, as after a broken connection: a connection that went away without a word answers
	 * never. A chunk whose bytes all left the browser waits for its answer as long as the server
	 * answers a {@code HEAD} every so often.
	 *
	 * @param stallTimeout
	 *            the timeout, {@link #DEFAULT_STALL_TIMEOUT} by default; {@link Duration#ZERO} never
	 *            to give a request up
	 * @return {@code this}
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public ResumableUploadField setStallTimeout(Duration stallTimeout)
	{
		Args.notNull(stallTimeout, "stallTimeout");
		Args.isTrue(!stallTimeout.isNegative(), "stallTimeout must not be negative");
		this.stallTimeout = stallTimeout;
		return this;
	}

	/**
	 * @return whether the field lists, as the page loads, the uploads an earlier page left
	 *         unfinished, and asks whether to go on with them
	 */
	public boolean isRecalling()
	{
		return recalling;
	}

	/**
	 * Sets whether the field lists, as the page loads, the uploads an earlier page of the same place
	 * left unfinished, and asks whether to go on with them. Without, an upload still goes on once
	 * the user happens to choose the same file again, as long as the field is
	 * {@link #setRemembering(boolean) remembering}.
	 *
	 * @param recalling
	 *            whether to list and ask, {@code true} by default
	 * @return {@code this}
	 */
	public ResumableUploadField setRecalling(boolean recalling)
	{
		this.recalling = recalling;
		return this;
	}

	/**
	 * Lists the uploads the server keeps that the field offers to go on with as the page loads,
	 * besides those the browser remembers: with the uploads belonging to the user, see
	 * {@link ResumableUploadResourceReference#getCurrentOwner()}, those started in another browser,
	 * or, overridden, those started anywhere else, on a page listing the unfinished uploads of the
	 * user or in a step of a wizard for example. The user goes on with one by choosing its file again,
	 * which has to have the same name, size and date. The field asks only while it is
	 * {@link #setRemembering(boolean) remembering} and {@link #setRecalling(boolean) recalling}.
	 * <p>
	 * By default these are the unfinished uploads of the current owner in the
	 * {@link #setUploadContext(String) context} of the field, wherever they started, or, without a
	 * context, those a field in the same place started, {@link #getRememberedAs()}, as the
	 * {@link ResumableUploadResourceReference#getUploadsTracker() tracker of the uploads} lists them,
	 * whose files are no larger than the field takes.
	 *
	 * @return the uploads to offer
	 */
	protected List<TrackedUpload> getRecalledUploads()
	{
		ResumableUploadResourceReference reference = getResumableUploadResourceReference();
		String owner = reference.getCurrentOwner();
		if (owner == null)
		{
			return List.of();
		}
		String place = getRememberedAs();
		long fileMaxSize = getFileMaxSize().bytes();
		return reference.getUploadsTracker()
			.getUploads(uploadContext, owner)
			.stream()
			.filter(upload -> !upload.isStored() && !upload.isComplete() &&
				upload.length() <= fileMaxSize &&
				(uploadContext != null || place.equals(upload.place())))
			.toList();
	}

	/**
	 * @return the part of the application the uploads of the field belong to, {@code null} for
	 *         none
	 */
	public String getUploadContext()
	{
		return uploadContext;
	}

	/**
	 * Sets the part of the application the uploads of the field belong to: the attachments of a
	 * process, videos, and so on. The grant of the field signs it, and the
	 * {@link ResumableUploadResourceReference#getUploadsTracker() tracker of the uploads} hears of
	 * each upload with it, so that the application keeps the uploads of each part apart, or not. A
	 * field with a context offers to go on with the unfinished uploads of its owner in the same
	 * context, wherever they started, see {@link #getRecalledUploads()}.
	 *
	 * @param uploadContext
	 *            the context, a single line, {@code null} by default for none
	 * @return {@code this}
	 */
	public ResumableUploadField setUploadContext(String uploadContext)
	{
		Args.isTrue(UploadGrant.isLine(uploadContext), "uploadContext must be a single line");
		this.uploadContext = uploadContext;
		return this;
	}

	/**
	 * @return the uploads to offer, as the script of the field takes them
	 */
	private JSONArray recalledSettings()
	{
		JSONArray recalled = new JSONArray();
		if (!remembering || !recalling)
		{
			return recalled;
		}
		for (TrackedUpload upload : getRecalledUploads())
		{
			if (upload.isStored() || upload.isComplete())
			{
				continue;
			}
			JSONObject each = new JSONObject();
			each.put("id", upload.id());
			each.put("name", upload.clientFileName());
			each.put("size", upload.length());
			each.put("lastModified", upload.lastModified());
			each.put("type", upload.contentType());
			each.put("sent", upload.offset());
			recalled.put(each);
		}
		return recalled;
	}

	/**
	 * @return how long after an upload last sent something another page takes it for in use
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public Duration getInUseTimeout()
	{
		return inUseTimeout;
	}

	/**
	 * Sets how long after an upload last sent something another page of the field, in another tab
	 * for example, takes it for in use: it leaves it alone rather than offering to go on with it. A
	 * page sending an upload tells so in the local storage four times as often. A page that is
	 * left tells at once that it no longer sends.
	 *
	 * @param inUseTimeout
	 *            the timeout, {@link #DEFAULT_IN_USE_TIMEOUT} by default
	 * @return {@code this}
	 * @deprecated the module of {@code @antilia/rendered} has timings of its own
	 */
	@Deprecated(since = "11.0.0")
	public ResumableUploadField setInUseTimeout(Duration inUseTimeout)
	{
		Args.notNull(inUseTimeout, "inUseTimeout");
		Args.isTrue(!inUseTimeout.isNegative() && !inUseTimeout.isZero(),
			"inUseTimeout must be positive");
		this.inUseTimeout = inUseTimeout;
		return this;
	}

	/**
	 * @return the waits before the tries again in milliseconds, which together take a timeout
	 */
	static List<Long> retryDelaysOf(Duration timeout)
	{
		List<Long> delays = new ArrayList<>();
		long left = timeout.toMillis();
		for (int step = 0; left > 0; step++)
		{
			long delay = Math.min(RETRY_STEPS[Math.min(step, RETRY_STEPS.length - 1)], left);
			delays.add(delay);
			left -= delay;
		}
		return delays;
	}

	/**
	 * @return whether several files can be chosen at once
	 */
	public boolean isMultiple()
	{
		return multiple;
	}

	/**
	 * @param multiple
	 *            whether several files can be chosen at once, true by default
	 * @return {@code this}
	 */
	public ResumableUploadField setMultiple(boolean multiple)
	{
		this.multiple = multiple;
		return this;
	}

	/**
	 * @return the files the dialog offers, as the accept attribute of an input says
	 */
	public String getAccept()
	{
		return accept;
	}

	/**
	 * @param accept
	 *            the files the dialog offers and a drop takes, as the accept attribute of an input
	 *            says: {@code video/*,.zip} for example; all by default
	 * @return {@code this}
	 */
	public ResumableUploadField setAccept(String accept)
	{
		this.accept = accept;
		return this;
	}

	/**
	 * @return the design of the picker
	 */
	public Design getDesign()
	{
		return design;
	}

	/**
	 * @param design
	 *            the design of the picker, a zone to drop files on by default
	 * @return {@code this}
	 */
	public ResumableUploadField setDesign(Design design)
	{
		this.design = Args.notNull(design, "design");
		return this;
	}

	/**
	 * @return whether files start as soon as they are chosen
	 */
	public boolean isAutoStart()
	{
		return autoStart;
	}

	/**
	 * @param autoStart
	 *            whether files start as soon as they are chosen, true by default; otherwise each
	 *            has its start button
	 * @return {@code this}
	 */
	public ResumableUploadField setAutoStart(boolean autoStart)
	{
		this.autoStart = autoStart;
		return this;
	}

	/**
	 * @return whether the user is asked before leaving the page while files are being sent
	 */
	public boolean isKeepingOnPage()
	{
		return keepingOnPage;
	}

	/**
	 * @param keepingOnPage
	 *            whether the user is asked before leaving the page while files are being sent,
	 *            true by default
	 * @return {@code this}
	 */
	public ResumableUploadField setKeepingOnPage(boolean keepingOnPage)
	{
		this.keepingOnPage = keepingOnPage;
		return this;
	}

	/**
	 * @return whether the chunks go by {@code POST} with {@code X-HTTP-Method-Override: PATCH}
	 * @deprecated the module of {@code @antilia/rendered} sends them by {@code PATCH}
	 */
	@Deprecated(since = "11.0.0")
	public boolean isOverridingPatchMethod()
	{
		return overridingPatchMethod;
	}

	/**
	 * @param overridingPatchMethod
	 *            whether the chunks go by {@code POST} with {@code X-HTTP-Method-Override: PATCH},
	 *            for a proxy refusing {@code PATCH}; false by default
	 * @return {@code this}
	 * @deprecated the module of {@code @antilia/rendered} sends them by {@code PATCH}
	 */
	@Deprecated(since = "11.0.0")
	public ResumableUploadField setOverridingPatchMethod(boolean overridingPatchMethod)
	{
		this.overridingPatchMethod = overridingPatchMethod;
		return this;
	}

	@Override
	protected void onComponentTag(ComponentTag tag)
	{
		super.onComponentTag(tag);
		if (multiple)
		{
			tag.put("multiple", "multiple");
		}
		else
		{
			tag.remove("multiple");
		}
		if (accept != null)
		{
			tag.put("accept", accept);
		}
		CharSequence classes = tag.getAttribute("class");
		if (classes == null ||
			!List.of(classes.toString().trim().split("\\s+")).contains(NATIVE))
		{
			tag.append("class", NATIVE, " ");
		}
	}

	@Override
	public void renderHead(IHeaderResponse response)
	{
		CoreLibrariesContributor.contributeAjax(getApplication(), response);
		Uploads.renderHeadItems(response);
		response.render(CssHeaderItem.forReference(SERVER_CSS));
		Looks.of(this).renderHead(response);
	}

	/**
	 * @return the id of the field's element, which an Ajax update of the field replaces, and which
	 *         the calls of the module name
	 */
	public String getUploaderMarkupId()
	{
		return getMarkupId() + ROOT;
	}

	/**
	 * Lets the page ask the user whether to go on with uploads, in a dialog of its own.
	 *
	 * @return the JavaScript function
	 * @deprecated the module of {@code @antilia/rendered} asks above the rows of the field
	 */
	@Deprecated(since = "11.0.0")
	protected CharSequence getClientSideResumeQuestionCallBack()
	{
		return "function (question) { return false; }";
	}

	/**
	 * Creates the settings the script of the field took before it wrote the markup of the upload
	 * fields' contract.
	 *
	 * @return the settings
	 * @deprecated the field writes its settings into its markup
	 */
	@Deprecated(since = "11.0.0")
	protected JSONObject newClientSettings()
	{
		ResumableUploadResourceReference reference = getResumableUploadResourceReference();
		UploadGrant grant = reference.newGrant(getMarkupId(), uploadContext, getFileMaxSize());
		JSONObject settings = new JSONObject();
		settings.put("inputName", getMarkupId());
		settings.put("resourceUrl", resourceUrl());
		settings.put("ajaxCallBackUrl", callback.getCallbackUrl());
		// as large as a script holds exactly
		settings.put("maxSize", Math.min(getMaxSize().bytes(), UploadGrant.MAX_SAFE_INTEGER));
		settings.put("fileMaxSize", grant.fileMaxSize());
		settings.put("fileCountMax", getFileCountMax());
		settings.put("uploadToken",
			grant.token(reference.getGrantSigner(), reference.getCurrentOwner()));
		settings.put("grantExpires", grant.expires());
		settings.put("chunkSize", chunkBytes());
		settings.put("parallelUploads", parallelUploads);
		settings.put("remembering", remembering);
		settings.put("rememberedAs", getRememberedAs());
		settings.put("askingToResume", askingToResume);
		settings.put("retryDelays", new JSONArray(retryDelaysOf(retryTimeout)));
		settings.put("probeDelays",
			new JSONArray(reconnectCheckDelaysOf(reconnectCheckInterval)));
		settings.put("stallMillis", stallTimeout.toMillis());
		settings.put("recalling", recalling);
		settings.put("recalled", recalledSettings());
		if (uploadContext != null)
		{
			settings.put("uploadContext", uploadContext);
		}
		settings.put("inUseMillis", inUseTimeout.toMillis());
		settings.put("multiple", multiple);
		if (accept != null)
		{
			settings.put("accept", accept);
		}
		settings.put("autoStart", autoStart);
		settings.put("keepingOnPage", keepingOnPage);
		settings.put("overridePatchMethod", overridingPatchMethod);
		settings.put("pollMillis", PROGRESS_POLL_MILLIS);
		settings.put("design", design.getName());
		settings.put("locale", getLocale().toLanguageTag());
		settings.put("disabled", !isEnabledInHierarchy());
		settings.put("texts", texts(this));
		settings.put("pickerTexts", pickerTexts(this));
		JSONObject errorTexts = new JSONObject();
		for (String key : ERROR_KEYS)
		{
			errorTexts.put(key, getUploadErrorMessage(key));
		}
		settings.put("errorTexts", errorTexts);
		return settings;
	}

	/** @return the address of the reference, without its last slash */
	private String resourceUrl()
	{
		return Strings.stripEnding(
			urlFor(getResumableUploadResourceReference(), new PageParameters()).toString(), "/");
	}

	/** @return the size of a chunk, no larger than the reference takes */
	private long chunkBytes()
	{
		return Math.min(chunkSize.bytes(),
			getResumableUploadResourceReference().getMaxChunkSize().bytes());
	}

	/**
	 * @return the number of files the field takes at most, 0 for any number
	 */
	private int maxFiles()
	{
		if (!multiple)
		{
			return 1;
		}
		long most = getFileCountMax();
		return most > 0 ? (int)Math.min(most, Integer.MAX_VALUE) : 0;
	}

	/**
	 * @return what the markup of the contract is written of
	 */
	private ResumableUploadMarkup.Field markupField()
	{
		ResumableUploadResourceReference reference = getResumableUploadResourceReference();
		UploadGrant grant = reference.newGrant(getMarkupId(), uploadContext, getFileMaxSize());
		Map<String, String> events = new LinkedHashMap<>();
		for (String event : EVENTS)
		{
			events.put(event, eventUrl(event));
		}
		Map<String, String> texts = new LinkedHashMap<>();
		for (String key : TEXTS)
		{
			texts.put(key, getString("ResumableUploader." + key));
		}
		Map<String, String> pickerTexts = new LinkedHashMap<>();
		for (String key : PICKER_TEXTS)
		{
			pickerTexts.put(key, getString("FilePicker." + key));
		}
		int maxFiles = maxFiles();
		Map<String, String> errors = new LinkedHashMap<>();
		for (String key : REFUSALS)
		{
			errors.put(key, refusal(key, maxFiles));
		}
		boolean recalls = remembering && recalling;
		return new ResumableUploadMarkup.Field(getMarkupId(), getUploaderMarkupId(),
			Looks.of(this), getLocale(), resourceUrl(), events, getInputName() + ".grant",
			grant.packed(reference.getGrantSigner(), reference.getCurrentOwner()), maxFiles,
			parallelUploads, autoStart, keepingOnPage, askingToResume, remembering, recalling,
			grant.fileMaxSize(), chunkBytes(), getRememberedAs(), isRequired(),
			!isEnabledInHierarchy(), design, multiple, texts, pickerTexts, errors,
			recalls ? offered() : List.of());
	}

	/** @return the uploads the field offers to go on with */
	private List<TrackedUpload> offered()
	{
		return getRecalledUploads().stream()
			.filter(upload -> !upload.isStored() && !upload.isComplete())
			.toList();
	}

	/**
	 * @return the text of a refusal of the contract the template holds; none of too many files
	 *         for a field taking any number
	 */
	private String refusal(String key, int maxFiles)
	{
		if (key.equals("antilia-upload-too-many"))
		{
			return maxFiles == 0 ? "" : getUploadErrorMessage(
				maxFiles == 1 ? ONE_FILE_RESOURCE_KEY : TOO_MANY_FILES_RESOURCE_KEY);
		}
		return getUploadErrorMessage(CONTRACT_ERROR_KEYS.get(key));
	}

	/**
	 * @return the address of the callback telling the field of an event of the module, with the
	 *         extra parameters of {@link #updateCallbackAjaxAttributes(AjaxRequestAttributes)}
	 */
	private String eventUrl(String event)
	{
		AjaxRequestAttributes attributes = new AjaxRequestAttributes();
		updateCallbackAjaxAttributes(attributes);
		StringBuilder url = new StringBuilder(callback.getCallbackUrl());
		Map<String, Object> parameters = new LinkedHashMap<>(attributes.getExtraParameters());
		parameters.put(EVENT, event);
		for (Map.Entry<String, Object> parameter : parameters.entrySet())
		{
			url.append(url.indexOf("?") < 0 ? '?' : '&').append(query(parameter.getKey()))
				.append('=').append(query(String.valueOf(parameter.getValue())));
		}
		return url.toString();
	}

	private static String query(String text)
	{
		return UrlEncoder.QUERY_INSTANCE.encode(text, StandardCharsets.UTF_8);
	}

	/**
	 * Words the error of an upload, as the browser told its resource key: only those of the field
	 * and of the upload to a resource, any other as a failed upload.
	 *
	 * @param errorKey
	 *            the key
	 * @return the message
	 */
	@Override
	protected String getUploadErrorMessage(String errorKey)
	{
		Map<String, Object> model = new HashMap<>();
		model.put("maxSize", ResumableUploadMarkup.sizeText(getMaxSize().bytes(), getLocale()));
		model.put("fileMaxSize",
			ResumableUploadMarkup.sizeText(getFileMaxSize().bytes(), getLocale()));
		model.put("fileCountMax", getFileCountMax());
		if (errorKey != null && RESUMABLE_ERROR_KEYS.contains(errorKey))
		{
			ResumableUploadResourceReference reference = getResumableUploadResourceReference();
			model.put("maxUploadsPerOwner", reference.getMaxUploadsPerOwner());
			Bytes most = reference.getMaxBytesPerOwner();
			model.put("maxBytesPerOwner",
				most != null ? ResumableUploadMarkup.sizeText(most.bytes(), getLocale()) : null);
			return getString(errorKey, Model.ofMap(model));
		}
		String key = errorKey != null && ERROR_RESOURCE_KEYS.contains(errorKey) ? errorKey
			: UPLOAD_FAILED_RESOURCE_KEY;
		return getString(key, Model.ofMap(model));
	}

	/**
	 * Tells the field of an upload the module told stored: only one of the field's owner, which
	 * the reference stored for the field, once.
	 */
	private void uploaded(AjaxRequestTarget target, String id)
	{
		ResumableUploadResourceReference reference = getResumableUploadResourceReference();
		ResumableUpload upload = reference.find(id, reference.getCurrentOwner());
		if (upload == null || !upload.isStored() ||
			!getMarkupId().equals(upload.getStoredFieldId()) || told.contains(upload.getId()))
		{
			return;
		}
		File file = fileManager().getFile(getMarkupId(), upload.getStoredName());
		if (file != null && file.exists())
		{
			UploadInfo info = new UploadInfo(upload.getStoredName(), upload.getClientFileName(),
				upload.getContentType());
			info.setFile(file);
			told.add(upload.getId());
			onUploadSuccess(target, List.of(info));
		}
	}

	/**
	 * @return the script publishing the call of the module of the name to the field's element
	 */
	private String call(String name)
	{
		return "Wicket.Event.publish(" + ScriptJson.quote(CALL + name) + ", " +
			ScriptJson.of(new JSONObject().put("id", getUploaderMarkupId())) + ");";
	}

	/**
	 * @return the JavaScript expression starting the uploads of the field that wait for it
	 */
	@Override
	public String getTriggerUploadScript()
	{
		return call("antilia.upload.start");
	}

	/**
	 * @return the JavaScript expression canceling the uploads of the field
	 */
	@Override
	public String getTriggerCancelUploadScript()
	{
		return call("antilia.upload.cancel");
	}

	/**
	 * @return the JavaScript expression pausing the uploads of the field
	 */
	public String getTriggerPauseUploadScript()
	{
		return call("antilia.upload.pause");
	}

	/**
	 * Pauses the uploads of the field via an Ajax request.
	 *
	 * @param target
	 *            the {@link AjaxRequestTarget}
	 */
	public void pauseUpload(IPartialPageRequestHandler target)
	{
		target.appendJavaScript(getTriggerPauseUploadScript());
	}

	/**
	 * @return the JavaScript expression resuming the paused uploads of the field
	 */
	public String getTriggerResumeUploadScript()
	{
		return call("antilia.upload.resume");
	}

	/**
	 * Resumes the paused uploads of the field via an Ajax request.
	 *
	 * @param target
	 *            the {@link AjaxRequestTarget}
	 */
	public void resumeUpload(IPartialPageRequestHandler target)
	{
		target.appendJavaScript(getTriggerResumeUploadScript());
	}

	/**
	 * @param component
	 *            a component, whose language they are in
	 * @return the texts of the uploader, as the uploaders of the core, React and Svelte take them:
	 *         for those an application shows in its Wicket pages
	 */
	public static JSONObject texts(Component component)
	{
		JSONObject texts = new JSONObject();
		for (String key : TEXTS)
		{
			texts.put(key, component.getString("ResumableUploader." + key));
		}
		return texts;
	}

	/**
	 * @param component
	 *            a component, whose language they are in
	 * @return the texts of the picker of the uploader, as the uploaders of the core, React and
	 *         Svelte take them
	 */
	public static JSONObject pickerTexts(Component component)
	{
		JSONObject texts = new JSONObject();
		for (String key : PICKER_TEXTS)
		{
			texts.put(key, component.getString("FilePicker." + key));
		}
		return texts;
	}

	/**
	 * Changes the attributes of the requests telling the field how an upload ended: the extra
	 * parameters a page veil leaves the requests alone by, for example, which go with the address
	 * of the callback. The requests go to the callback of the field, by POST. Does nothing by
	 * default.
	 *
	 * @param attributes
	 *            the attributes of the requests
	 */
	protected void updateCallbackAjaxAttributes(AjaxRequestAttributes attributes)
	{
	}

	/**
	 * Writes the markup of the upload fields' contract around the input.
	 */
	private static final class Markup extends AbstractTransformerBehavior
		implements
			IAjaxRegionMarkupIdProvider
	{
		private static final long serialVersionUID = 1L;

		@Override
		public String getAjaxRegionMarkupId(Component component)
		{
			return ((ResumableUploadField)component).getUploaderMarkupId();
		}

		@Override
		public CharSequence transform(Component component, CharSequence output)
		{
			return ResumableUploadMarkup.write(((ResumableUploadField)component).markupField(),
				output);
		}
	}

	/**
	 * Hears how each upload ended, as the module tells by its events: the upload the server
	 * stored, or the key of an error, or a cancellation. Wicket 11.0 gives a subclass no address of
	 * its own callback of the field to tell it to.
	 */
	private final class Callback extends AbstractDefaultAjaxBehavior
	{
		private static final long serialVersionUID = 1L;

		@Override
		protected void updateAjaxAttributes(AjaxRequestAttributes attributes)
		{
			super.updateAjaxAttributes(attributes);
			attributes.setMethod(AjaxRequestAttributes.Method.POST);
			updateCallbackAjaxAttributes(attributes);
		}

		@Override
		protected void postprocessConfiguration(JSONObject attributesJson, Component component)
		{
			super.postprocessConfiguration(attributesJson, component);
			attributesJson.remove(AjaxAttributeName.URL.jsonName());
			attributesJson.remove(AjaxAttributeName.MARKUP_ID.jsonName());
		}

		@Override
		protected void respond(AjaxRequestTarget target)
		{
			IRequestParameters parameters = getComponent().getRequest().getRequestParameters();
			String event = parameters.getParameterValue(EVENT).toOptionalString();
			if ("uploaded".equals(event))
			{
				uploaded(target, parameters.getParameterValue("id").toOptionalString());
			}
			else if ("canceled".equals(event))
			{
				onUploadCanceled(target);
			}
			else if ("failed".equals(event))
			{
				String error = parameters.getParameterValue("error").toOptionalString();
				String key = error != null ? CONTRACT_ERROR_KEYS.get(error) : null;
				if (TOO_MANY_FILES_RESOURCE_KEY.equals(key))
				{
					int maxFiles = maxFiles();
					key = maxFiles == 1 ? ONE_FILE_RESOURCE_KEY : maxFiles == 0 ? null : key;
				}
				String message = getUploadErrorMessage(key);
				error(message);
				onUploadFailure(target, message);
			}
		}
	}
}
