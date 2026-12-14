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
package com.antiliacode.widgets.demo;

import java.io.File;
import java.time.Duration;

import org.apache.wicket.DefaultPageManagerProvider;
import org.apache.wicket.csp.CSPDirective;
import org.apache.wicket.csp.CSPDirectiveSrcValue;
import org.apache.wicket.csp.FixedCSPValue;
import org.apache.wicket.Session;
import org.apache.wicket.markup.html.WebPage;
import org.apache.wicket.markup.html.form.upload.resource.FileUploadResourceReference;
import org.apache.wicket.pageStore.IPageStore;
import org.apache.wicket.protocol.http.ResourceIsolationRequestCycleListener.CsrfAction;
import org.apache.wicket.protocol.http.WebApplication;
import org.apache.wicket.protocol.ws.WebSocketAwareResourceIsolationRequestCycleListener;
import org.apache.wicket.protocol.ws.WebSocketSettings;
import org.apache.wicket.request.Request;
import org.apache.wicket.request.Response;
import org.apache.wicket.request.component.IRequestablePage;
import org.apache.wicket.request.resource.ResourceReference;
import org.apache.wicket.resource.loader.ClassStringResourceLoader;
import org.apache.wicket.settings.JavaScriptLibrarySettings;
import org.apache.wicket.settings.StoreSettings;
import org.apache.wicket.util.lang.Bytes;
import org.apache.wicket.util.string.Strings;

import com.antiliacode.widgets.ckeditor.CKEditorLibrary;
import com.antiliacode.widgets.richtext.RichTextFiles;
import com.antiliacode.widgets.session.SessionGuard;
import com.antiliacode.widgets.demo.account.Accounts;
import com.antiliacode.widgets.demo.account.CaptchaImage;
import com.antiliacode.widgets.demo.account.AdminAuthorization;
import com.antiliacode.widgets.demo.account.SignInAttempts;
import com.antiliacode.widgets.demo.account.LoggedOutPage;
import com.antiliacode.widgets.demo.account.SignInPage;
import com.antiliacode.widgets.demo.account.UploadGate;
import com.antiliacode.widgets.demo.admin.AdminPage;
import com.antiliacode.widgets.demo.autocomplete.AutocompletePage;
import com.antiliacode.widgets.demo.button.ButtonsPage;
import com.antiliacode.widgets.demo.ckeditor.CKEditorAssets;
import com.antiliacode.widgets.demo.ckeditor.CKEditorPage;
import com.antiliacode.widgets.demo.contacts.ContactsPage;
import com.antiliacode.widgets.demo.datatable.BeanDynamicDataTablePage;
import com.antiliacode.widgets.demo.datatable.DynamicDataTablePage;
import com.antiliacode.widgets.demo.datatable.MasterDetailPage;
import com.antiliacode.widgets.demo.datatable.FontAwesomeResourceReference;
import com.antiliacode.widgets.demo.theme.BootstrapResourceReference;
import com.antiliacode.widgets.demo.theme.DaisyUiResourceReference;
import com.antiliacode.widgets.demo.datatable.UsersRowsResource;
import com.antiliacode.widgets.demo.datepicker.DatePickerPage;
import com.antiliacode.widgets.demo.desktop.DesktopPage;
import com.antiliacode.widgets.demo.doublesubmit.DoubleSubmitPage;
import com.antiliacode.widgets.demo.download.DownloadsPage;
import com.antiliacode.widgets.demo.download.DownloadsResource;
import com.antiliacode.widgets.demo.dropdown.DropdownPage;
import com.antiliacode.widgets.demo.error.AccessDeniedPage;
import com.antiliacode.widgets.demo.error.InternalErrorPage;
import com.antiliacode.widgets.demo.error.NotFoundPage;
import com.antiliacode.widgets.demo.error.PageExpiredPage;
import com.antiliacode.widgets.demo.list.JsonListPage;
import com.antiliacode.widgets.demo.looks.LooksPage;
import com.antiliacode.widgets.demo.breadcrumb.BreadcrumbsPage;
import com.antiliacode.widgets.demo.menu.MenusPage;
import com.antiliacode.widgets.demo.modal.ModalDialogPage;
import com.antiliacode.widgets.demo.notification.NotificationsPage;
import com.antiliacode.widgets.demo.modal.TeamResource;
import com.antiliacode.widgets.demo.palette.PalettePage;
import com.antiliacode.widgets.demo.split.SplitPanelPage;
import com.antiliacode.widgets.demo.stats.PageViews;
import com.antiliacode.widgets.demo.stats.StatsResource;
import com.antiliacode.widgets.demo.stats.Visits;
import com.antiliacode.widgets.demo.codeeditor.CodeEditorPage;
import com.antiliacode.widgets.demo.resizable.ResizablePage;
import com.antiliacode.widgets.demo.richtext.RichTextEditorPage;
import com.antiliacode.widgets.demo.richtext.RichTextAttachments;
import com.antiliacode.widgets.demo.richtext.RichTextImages;
import com.antiliacode.widgets.demo.popover.PopoversPage;
import com.antiliacode.widgets.demo.tabs.TabbedPanelPage;
import com.antiliacode.widgets.demo.frameworks.ChoicesResource;
import com.antiliacode.widgets.demo.progress.ProgressBarPage;
import com.antiliacode.widgets.demo.scrollbar.ScrollbarPage;
import com.antiliacode.widgets.demo.theme.ThemeEditorPage;
import com.antiliacode.widgets.demo.tree.TreePage;
import com.antiliacode.widgets.demo.tree.TreeGridPage;
import com.antiliacode.widgets.demo.tree.TreeOfLifeResource;
import com.antiliacode.widgets.demo.resumable.DemoResumableUploads;
import com.antiliacode.widgets.demo.resumable.ReceiptsResource;
import com.antiliacode.widgets.demo.resumable.ResumableUploadPage;
import com.antiliacode.widgets.demo.shop.ShopPage;
import com.antiliacode.widgets.demo.upload.DemoUploadsFileManager;
import com.antiliacode.widgets.demo.upload.UploadPage;
import com.antiliacode.widgets.demo.wizard.WizardPage;
import com.antiliacode.widgets.theme.Looks;
import com.antiliacode.widgets.throttle.Throttle;

import jakarta.servlet.http.HttpServletRequest;

/**
 * Application object for your web application.
 * If you want to run this application without deploying, run the Start class.
 * 
 * @see com.antiliacode.widgets.demo.Start#main(String[])
 */
public class WicketApplication extends WebApplication
{
	/** The system property holding the folder of the page store. */
	public static final String PAGE_STORE_PROPERTY = "antilia-widgets.page-store";

	/** The environment variable holding the folder of the page store. */
	public static final String PAGE_STORE_ENVIRONMENT_VARIABLE = "ANTILIA_WIDGETS_PAGE_STORE";

	/**
	 * How long a session lasts without a request, as {@code web.xml} sets it; one no
	 * script answered from ends sooner, see {@link VisitorSessions}.
	 */
	public static final Duration SESSION_TIMEOUT = Duration.ofMinutes(5);

	/**
	 * The system property naming the account every new session is signed in with, so that nobody
	 * signs in on a development machine; {@code jetty:run} sets it to {@code admin}. It counts in
	 * development only, see {@link DevelopmentSwitches}.
	 */
	public static final String SIGN_IN_AS_PROPERTY = "antilia-widgets.sign-in-as";

	private Accounts accounts;

	private final SignInAttempts signInAttempts = new SignInAttempts();

	private final VisitorSessions visitorSessions = new VisitorSessions();

	private Visits visits;

	/**
	 * @see org.apache.wicket.Application#getHomePage()
	 */
	@Override
	public Class<? extends WebPage> getHomePage()
	{
		return HomePage.class;
	}

	@Override
	public Session newSession(Request request, Response response)
	{
		DemoSession session = new DemoSession(request);
		String account = DevelopmentSwitches.get(SIGN_IN_AS_PROPERTY);
		if (!Strings.isEmpty(account))
		{
			accounts.find(account).ifPresent(role -> session.signedInLocally(account, role));
		}
		return session;
	}

	/**
	 * @see org.apache.wicket.Application#init()
	 */
	@Override
	public void init()
	{
		super.init();
		DevelopmentSwitches.warnOfIgnored(this);

		// one account, in memory: the administrator's, whose password the server is given
		accounts = newAccounts();

		// the visits, counted for the administrator in a file a day: a cookie with a random number
		// tells one browser from another, and the pages it opens are noted, nothing else
		visits = newVisits();
		getComponentOnAfterRenderListeners().add(new PageViews());

		// a client keeping no cookies gets its pages instead of redirects for good, and the error
		// pages keep their status
		setPageRendererProvider(DirectPageRenderer::new);

		// what went wrong, in the look of the site; Jetty's 404 goes to not-found (see web.xml)
		getApplicationSettings().setPageExpiredErrorPage(PageExpiredPage.class)
			.setInternalErrorPage(InternalErrorPage.class)
			.setAccessDeniedPage(AccessDeniedPage.class);

		// the fields that failed their validation say so, to assistive technologies and the eye
		getComponentInitializationListeners().add(InvalidFieldMarker::install);

		// a parameter or a body that cannot be read is the client's mistake: 400, not 500
		getRequestCycleListeners().add(new BadRequests());

		// the components of a page answer the site's own pages only: a page of another site
		// neither signs out nor sends a form; a request telling nothing of where it comes from is
		// no browser's, and goes through
		getRequestCycleListeners().add(new WebSocketAwareResourceIsolationRequestCycleListener()
		{
			@Override
			protected void allowHandler(HttpServletRequest request, IRequestablePage page)
			{
				// not logged: every client but a browser sends such requests
			}
		}.setUnknownOutcomeAction(CsrfAction.ALLOW));
		// the demos make a session each, for everybody: only so many, see VisitorSessions
		getSessionStore().registerBindListener(visitorSessions);
		getSessionStore().registerUnboundListener(visitorSessions::ended);
		// every page warns two minutes before its session ends, and goes to the signed-out page once it ended
		SessionGuard.endingAt(LoggedOutPage.class).install(this);
		getRequestCycleListeners().add(visitorSessions);
		mountResource(AliveResource.PATH, AliveResource.REFERENCE);
		// files only from a session that showed there is a person
		getRequestCycleListeners().add(new UploadGate());

		// the status of the home page's websocket, which keeps the home page stateless
		getSharedResources().add(LiveResource.NAME, new LiveResource());
		// the websockets connect from the site's own pages only
		WebSocketSettings.Holder.get(this).setConnectionFilter(new WebSocketOriginFilter());

		// the demos are for everybody, the administration for the administrator
		AdminAuthorization authorization = new AdminAuthorization();
		getSecuritySettings().setAuthorizationStrategy(authorization);
		getSecuritySettings().setUnauthorizedComponentInstantiationListener(authorization);

		// less than Wicket's 10 MB for the pages of a session, as everybody gets one
		getStoreSettings().setMaxSizePerSession(Bytes.megabytes(4));
		// the pages of the sessions go to this folder on disk, the servlet container's temporary
		// folder by default; they last as long as the server runs, as the sessions do
		File pageStore = pageStoreFolder();
		if (pageStore != null)
		{
			getStoreSettings().setFileStoreFolder(pageStore);
		}
		setPageManagerProvider(new DefaultPageManagerProvider(this)
		{
			@Override
			protected IPageStore newPersistentStore()
			{
				StoreSettings settings = application.getStoreSettings();
				return new TransientDiskPageStore(application.getName(),
					settings.getFileStoreFolder(), settings.getMaxSizePerSession());
			}
		});

		// the upload demo: the progress of uploads the browser cannot follow is asked of the
		// server, and the files sent to a resource go to a folder only until the page told of them
		getApplicationSettings().setUploadProgressUpdatesEnabled(true);
		mountResource(UploadGate.UPLOADS_PATH, FileUploadResourceReference.createNewInstance(
			new DemoUploadsFileManager(DemoUploadsFileManager.defaultFolder())));
		// the resumable upload demo: files sent in chunks over tus, in a folder of their own only
		// until the page took them, or 30 minutes after the browser last sent something
		mountResource(DemoResumableUploads.PATH, new DemoResumableUploads(
			DemoResumableUploads.defaultFolder()));
		mountResource(ReceiptsResource.PATH, ReceiptsResource.REFERENCE);
		// the session that asks for it waits before its Ajax requests and sends files slowly, to
		// see the demos as on a slow network: the button of the top bar of a demo opens the
		// settings, which the upload demo shows too
		Throttle.install(this);

		// leave out <wicket:child> and the like also in development, they would break the layout
		getMarkupSettings().setStripWicketTags(true);

		// Wicket's Ajax runs on the engine the session chose, plain JavaScript by default
		setJavaScriptLibrarySettings(new JavaScriptLibrarySettings()
		{
			@Override
			public ResourceReference getWicketAjaxReference()
			{
				return (Session.exists() ? DemoSession.get().getAjaxEngine() : AjaxEngine.DEFAULT)
					.getReference();
			}
		});

		// allow the application stylesheet (BasePage.css) served from this origin, and the images
		// the style sheets of Bootstrap and daisyUI write as data: URLs, such as the tick of
		// Bootstrap's check boxes or daisyUI's masks, for the pages in their looks
		getCspSettings().blocking()
			.add(CSPDirective.STYLE_SRC, CSPDirectiveSrcValue.SELF)
			.add(CSPDirective.IMG_SRC, new FixedCSPValue("data:"))
			// and no page in a frame of another site, where it could be clicked unseen
			.add(CSPDirective.FRAME_ANCESTORS, CSPDirectiveSrcValue.SELF);

		// CKEditor as the demo brings it, the browser build of ckeditor5 under the GPL, with the
		// license key of the application: the components hold no code of CKEditor
		CKEditorLibrary.set(this, CKEditorAssets.library());

		// the demos of the modules on the class path, such as those of Wicket Islands: their texts,
		// in the bundle of the module's class, and their pages
		for (DemoModule module : DemoModule.all())
		{
			getResourceSettings().getStringResourceLoaders()
				.add(new ClassStringResourceLoader(module.getClass()));
			module.init(this);
		}

		mountPage("address-book", ContactsPage.class);
		mountPage("shop", ShopPage.class);
		mountPage("dynamic-data-table", DynamicDataTablePage.class);
		mountPage("bean-dynamic-data-table", BeanDynamicDataTablePage.class);
		mountPage("json-infinite-list", JsonListPage.class);
		mountPage("tree", TreePage.class);
		mountPage("tree-grid", TreeGridPage.class);
		mountPage("master-detail", MasterDetailPage.class);
		mountPage("progress-bar", ProgressBarPage.class);
		mountPage("theme-editor", ThemeEditorPage.class);
		mountPage("looks", LooksPage.class);
		mountPage("dropdown", DropdownPage.class);
		mountPage("autocomplete", AutocompletePage.class);
		mountPage("palette", PalettePage.class);
		mountPage("date-picker", DatePickerPage.class);
		mountPage("buttons", ButtonsPage.class);
		mountPage("downloads", DownloadsPage.class);
		mountPage("upload", UploadPage.class);
		mountPage("resumable-upload", ResumableUploadPage.class);
		mountPage("code-editor", CodeEditorPage.class);
		mountPage("rich-text-editor", RichTextEditorPage.class);
		mountPage("ckeditor", CKEditorPage.class);
		mountPage("scrollbar", ScrollbarPage.class);
		mountPage("split-panel", SplitPanelPage.class);
		mountPage("resizable", ResizablePage.class);
		mountPage("tabs", TabbedPanelPage.class);
		mountPage("menus", MenusPage.class);
		mountPage("breadcrumbs", BreadcrumbsPage.class);
		mountPage("wizard", WizardPage.class);
		mountPage("double-submit", DoubleSubmitPage.class);
		mountPage("popovers", PopoversPage.class);
		mountPage("desktop", DesktopPage.class);
		mountPage("modal-dialog", ModalDialogPage.class);
		mountPage("notifications", NotificationsPage.class);
		mountPage("sign-in", SignInPage.class);
		mountPage("logged-out", LoggedOutPage.class);
		mountPage("admin", AdminPage.class);
		mountPage("not-found", NotFoundPage.class);
		// what search engines ask for
		mountResource(SearchEngines.ROBOTS_PATH, SearchEngines.ROBOTS);
		mountResource(SearchEngines.SITEMAP_PATH, SearchEngines.SITEMAP);
		// the image of the captcha of the sign-in page, drawn from the token in its URL
		mountResource(CaptchaImage.PATH, CaptchaImage.REFERENCE);
		mountResource(ChoicesResource.PATH, ChoicesResource.REFERENCE);
		// the uploads of the rich text editors, mounted once: the images of the article and of
		// the apps go there, and all of them are served there
		RichTextFiles.mount(this, RichTextImages.PATH, RichTextImages.get())
			.setImageMaxSize(RichTextImages.MAX_SIZE)
			.setImageMaxDimensions(RichTextImages.MAX_DIMENSIONS).setPermanentImages(true)
			// and the files attached to the texts, PDFs, Office documents, texts
			.setAttachmentStore(RichTextAttachments.get())
			.setAttachmentMaxSize(RichTextAttachments.MAX_SIZE);
		mountResource(FontAwesomeResourceReference.PATH, FontAwesomeResourceReference.INSTANCE);
		mountResource(BootstrapResourceReference.PATH, BootstrapResourceReference.INSTANCE);
		mountResource(DaisyUiResourceReference.PATH, DaisyUiResourceReference.INSTANCE);
		mountResource(UsersRowsResource.PATH, UsersRowsResource.REFERENCE);
		mountResource(TreeOfLifeResource.PATH, TreeOfLifeResource.REFERENCE);
		mountResource(TeamResource.PATH, TeamResource.REFERENCE);
		mountResource(DownloadsResource.PATH, DownloadsResource.REFERENCE);
		// the visits as JSON, for the administrator
		mountResource(StatsResource.PATH, StatsResource.REFERENCE);
		// the slow script of the browser tests of the veil over a loading page, never in production
		SlowScript.mount(this);
	}

	/**
	 * @return the account of the administrator
	 */
	public Accounts getAccounts()
	{
		return accounts;
	}

	/**
	 * @return the sessions of the visitors
	 */
	public VisitorSessions getVisitorSessions()
	{
		return visitorSessions;
	}

	/**
	 * @return the visits counted
	 */
	public Visits getVisits()
	{
		return visits;
	}

	/**
	 * @return the failed attempts to sign in, by address
	 */
	public SignInAttempts getSignInAttempts()
	{
		return signInAttempts;
	}

	/**
	 * @return the accounts, with the administrator's password from the system property or the
	 *         environment variable; tests give one of their own
	 */
	protected Accounts newAccounts()
	{
		return new Accounts();
	}

	/**
	 * @return the visits, in the folder of {@link Visits#defaultFolder()}; tests may count them
	 *         in memory
	 */
	protected Visits newVisits()
	{
		return new Visits();
	}

	/**
	 * @return the folder of the page store from the system property {@value #PAGE_STORE_PROPERTY}
	 *         or the environment variable {@value #PAGE_STORE_ENVIRONMENT_VARIABLE}, or
	 *         {@code null} to keep Wicket's default
	 */
	static File pageStoreFolder()
	{
		String folder = System.getProperty(PAGE_STORE_PROPERTY);
		if (Strings.isEmpty(folder))
		{
			folder = System.getenv(PAGE_STORE_ENVIRONMENT_VARIABLE);
		}
		return Strings.isEmpty(folder) ? null : new File(folder);
	}
}
