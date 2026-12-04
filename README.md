# Advanced Widgets

User interface components for [Apache Wicket](https://wicket.apache.org) 11, most of them also
for React and Svelte: data grids rendered from JSON, trees, drop-downs, date pickers, a code
editor, a rich text editor, split panels, tabs, menus, dialogs, a desktop of floating windows
and more. Every component takes the colors of a theme, speaks English, Spanish, German and
French, and uses no inline style or script, so it works under a strict Content Security Policy.

**Live demo: <https://antiliacode.com>**

![The address book: a JSON grid with facets, a split panel and chips](demo-app/src/main/webapp/images/demos/contacts.png)
![The desktop: the same grid in Wicket, React and Svelte, in floating windows](demo-app/src/main/webapp/images/demos/desktop.png)

## How it works

The browser side of each component is written once, in TypeScript, in
[`frontend/core`](frontend/README.md). From that core the build makes:

- the scripts and style sheets of the Wicket components, in `ui-components`, which the Java
  classes put on the page by themselves;
- `@antilia/react`, React 18 and 19 components wrapping the core;
- `@antilia/svelte`, Svelte 5 components, the core's functions also working as Svelte actions.

The Wicket components keep their state on the server as usual (the text and cursor of an editor,
the position of a divider, the open branches of a tree) and talk to the browser via Ajax or a
websocket. Many of them render their rows or cards in the browser from JSON and HTML templates,
so a grid of thousands of rows is one light component rather than thousands of Wicket ones.

## Components

| Category | Component | Wicket | React and Svelte |
|---|---|:-:|:-:|
| Data | JSON grid: sorting, paging, editing in a dialog, rows pushed over a websocket, movable and resizable columns, CSV export | ✓ | ✓ |
| | Bean grid: the same grid built from Wicket components; for both grids, a provider of rows already in memory that sorts them in the order of the user's language, pages and filters them | ✓ | |
| | Excel export of both grids, beside the CSV one: an .xlsx of its own writing, without Apache POI, the numbers and dates typed, the header frozen and filtered, the rows written as they are read | ✓ | |
| | Infinite list of cards rendered from JSON | ✓ | ✓ |
| | Filters above the grids and lists that ask the server once the typing pauses | ✓ | ✓ |
| | Tree and tree grid, from Wicket components or from JSON loaded on demand (WAI-ARIA) | ✓ | ✓ |
| Forms | Drop-down, one or many values as chips | ✓ | ✓ |
| | Autocomplete | ✓ | ✓ |
| | Palette: two lists to choose many values out of thousands | ✓ | ✓ |
| | Date and time pickers in the format and calendar of each locale | ✓ | ✓ |
| | Buttons, also turning any link or form button into one | ✓ | ✓ |
| | Downloads via Ajax, an iframe or a new tab, with a busy button | ✓ | |
| | Uploads in a form, by Ajax or to a resource, with a drop zone and a progress bar | ✓ | |
| | Resumable uploads over tus, the open protocol: large files in chunks, paused, resumed or canceled, going on after a broken connection or a reload without sending again what the server holds; over a `ResumableUploadResourceReference` of the widgets, the one proposed for the experimental `wicket-resumable-upload` of Wicket 12, with clients that work with any tus server | ✓ | ✓ |
| | Forms processed once however many times the browser sends them: a double click, Enter pressed twice or a submit queued behind another one, by a version taken at the click and kept in the session (`DoubleSubmitBulletsProofForm`, `FormVersionBehavior`) | ✓ | |
| | Wicket's page veil completed, wherever a page has it: Enter and Space held under it, a click veiled as soon as it waits its turn, the click it caught given back once it is down (`VeilGaps`) | ✓ | |
| | Code editor (CodeMirror): Java, JavaScript, TypeScript, JSON, Markdown with its preview | ✓ | ✓ |
| | Rich text editor (Tiptap), with text colors, its HTML cleaned on the server, or Markdown; what a paste lost told to the user, what the server's cleaning removed reported or the text rejected, as configured; spelling and grammar checked on the server, mentions and completions from it | ✓ | ✓ |
| | CKEditor 5, which the application brings with its license, with the contract of the rich text editor | ✓ | ✓ |
| | Wizard: steps typed by the object they fill in, known only as the user goes and branching on the answers, moved through via Ajax; each step says which buttons show and may add its own, and the trail of the steps visited goes back; in a dialog too, its title in the header, its buttons in the footer, Cancel, the close button and Escape cancelling alike | ✓ | |
| Feedback | Progress bar | ✓ | ✓ |
| | Notifications; Wicket's feedback messages become notifications by themselves | ✓ | ✓ |
| | Popovers | ✓ | ✓ |
| | A veil over the page while it loads, until its scripts have run: no click reaches a component not ready, a spinner only when it takes a while, by CSS alone under a strict Content Security Policy (`PageLoadingVeilBehavior`) | ✓ | |
| Layout | Scroll bars in the colors of the theme | ✓ | ✓ |
| | Split panel, nested, collapsible, its panes one above the other on a phone, its layout remembered by the server | ✓ | ✓ |
| | Resizable elements | ✓ | ✓ |
| | Tabs that close, asking first when they hold changes not saved; panels created when first selected; a menu of all tabs when they do not fit | ✓ | ✓ |
| | Menus, horizontal or vertical, with submenus | ✓ | ✓ |
| | Breadcrumbs, the middle of a long trail hidden behind a button that shows it | ✓ | ✓ |
| | Modal dialog that keeps the focus, drags and folds | ✓ | ✓ |
| | Desktop of floating windows with a taskbar | ✓ | ✓ |
| Themes | Twelve themes, a theme editor, and looks of Bootstrap and daisyUI beside the components' own | ✓ | ✓ |

The demo shows each of them, most in Wicket, React and Svelte side by side; the code of every
demo is in `demo-app` and `frontend/demo`.

## Themes and looks

A theme is a CSS class setting the `--antilia-theme-*` custom properties that the style sheets of
all components read. `ThemeBehavior` puts one on an element, the page's body for instance, and every
component inside it follows: `Theme.DEFAULT`, `BLUE`, `RED`, `DARK`, `BOOTSTRAP` and others, or a
class of your own, made with the theme editor of the demo, which an `ITheme` of yours puts on as
`ThemeBehavior` does the others, with its style sheet, and `ThemeChoice` lists among them. A look
gives the shapes and the CSS classes of the parts: the components' own, Bootstrap's or daisyUI's
(only the framework's style sheet, never a script; daisyUI's prebuilt one needs no build of
Tailwind). Themes and looks switch by class only, so a strict Content Security Policy is no
obstacle.

## Requirements

- Java 21 and Maven 3.9 or later.
- Wicket 11.0.0, which the build downloads from Maven Central.
- Nothing else: the build downloads Node and npm for the frontend into `frontend/node`.
- For the browser tests, Chrome and Firefox.

## Building

Build the project, with its tests:

```sh
mvn install
```

or without them, `mvn install -DskipTests`. The build compiles the frontend, runs its tests
(Vitest), minifies the scripts and style sheets, and builds the Java modules and their tests
(WicketTester, and Jetty 12, the Jetty of production, for what needs a server).

To build against Wicket's master instead, install the Wicket modules the project uses from
[apache/wicket](https://github.com/apache/wicket), then give their version:

```sh
git clone --depth 1 https://github.com/apache/wicket.git
mvn -f wicket/pom.xml install -DskipTests --also-make \
  --projects wicket-core,wicket-extensions,wicket-tester,wicket-native-websocket/wicket-native-websocket-core,wicket-native-websocket/wicket-native-websocket-javax,wicket-native-websocket/wicket-native-websocket-tester \
  -Dmaven.javadoc.skip=true -Dmaven.source.skip=true -Djacoco.skip=true -Djapicmp.skip=true -Drat.skip=true
mvn install -Dwicket.version=11.0.0-SNAPSHOT
```

The workflow of GitHub does so when run by hand with a branch or tag of Wicket.

Working on several branches at once, for example in git worktrees, give each its own version so
their snapshots don't overwrite each other in the local repository: put
`-Drevision=1.0.0-<branch>-SNAPSHOT` into the checkout's `.mvn/maven.config`.

## Running the demo

```sh
mvn install -DskipTests     # once, from the root
cd demo-app
mvn jetty:run -Dantilia-widgets.admin.password=<a password of your choice>
```

and open <http://localhost:8080> (or <https://localhost:8443>, with a test certificate). It runs
in Jetty 12, in its Jakarta EE 11 environment (ee11, Servlet 6.1, which Wicket 11 is built for),
as production does. Locally:

- every session is signed in as `admin`, the account the password above creates; to sign in
  yourself instead, add `-Dantilia-widgets.sign-in-as=`;
- there is one account, in memory: `admin`, whose password comes from the system property
  `antilia-widgets.admin.password` or the environment variable `ANTILIA_WIDGETS_ADMIN_PASSWORD`;
  without one there is no administrator. The demos need no account. There is no database: the demo
  counts its visits in a text file a day, by a cookie holding a random number, in
  `antilia-widgets-stats` of the temporary folder or in `antilia-widgets.stats-folder`
  (`ANTILIA_WIDGETS_STATS_FOLDER`); `/admin` shows them, and `/api/stats` gives them as JSON (see
  `StatsResource`).

`-Djetty.port=<port>` and `-Djetty.https.port=<port>` change the ports, and `-Dwicket.demo=true`
shows the branch and the commit in the footer.

`jetty:run` runs in development mode, where the demos take files from everybody. The WAR runs in
deployment mode, as its `web.xml` says, and so does `jetty:run -Dwicket.configuration=deployment`:
there a session sends files after typing the letters of an image once, and
`antilia-widgets.sign-in-as` and `antilia-widgets.open-uploads` are ignored, with a warning in the
log.

## Using the components in a Wicket application

The components are published in two lines, on Maven Central and on GitHub Packages too:

- for Wicket 11, built from `master`: the release candidates, `11.0.0-RC11` the last;
- for Wicket 10, built from the `line-10.x` branch on Wicket 10.11.0, without what needs Wicket
  11 (uploads to a resource, Wicket's Ajax without jQuery): the release candidates,
  `10.11.0-RC16` the last, and the snapshots, `10.11.0-SNAPSHOT`, on Maven Central's repository
  of snapshots.

[CHANGES.md](CHANGES.md) tells what each release candidate brings and what an application has to
change when it upgrades, the request parameters renamed among it.

Maven Central needs no repository, only the dependency; the releases will be there too.
`./install.sh <version>` releases a version: see the script.

### The snapshots, from Maven Central

Maven Central serves the snapshots from a repository of their own, which needs no token. In
`build.gradle.kts`:

```kotlin
repositories {
    mavenCentral()
    maven {
        url = uri("https://central.sonatype.com/repository/maven-snapshots/")
        mavenContent {
            snapshotsOnly()
            includeGroup("com.antiliacode.widgets")
        }
    }
}

dependencies {
    implementation("com.antiliacode.widgets:ui-components:10.11.0-SNAPSHOT")
}
```

or in the `pom.xml`:

```xml
<repositories>
	<repository>
		<id>central-snapshots</id>
		<url>https://central.sonatype.com/repository/maven-snapshots/</url>
		<releases>
			<enabled>false</enabled>
		</releases>
		<snapshots>
			<enabled>true</enabled>
		</snapshots>
	</repository>
</repositories>

<dependencies>
	<dependency>
		<groupId>com.antiliacode.widgets</groupId>
		<artifactId>ui-components</artifactId>
		<version>10.11.0-SNAPSHOT</version>
	</dependency>
</dependencies>
```

### The release candidates, from Maven Central

The dependency alone, `10.11.0-RC16` instead for Wicket 10, in `build.gradle.kts`:

```kotlin
dependencies {
    implementation("com.antiliacode.widgets:ui-components:11.0.0-RC11")
}
```

or in the `pom.xml`:

```xml
<dependency>
	<groupId>com.antiliacode.widgets</groupId>
	<artifactId>ui-components</artifactId>
	<version>11.0.0-RC11</version>
</dependency>
```

### The release candidates, from GitHub Packages

The same release candidates are on GitHub Packages, which asks for a token even to read public
packages: a GitHub personal access token (classic) with the scope `read:packages`.

#### Gradle

Put your GitHub user and the token into `~/.gradle/gradle.properties`, out of the project:

```properties
gpr.user=<your GitHub user>
gpr.key=<the token>
```

Then, in `build.gradle.kts`:

```kotlin
repositories {
    mavenCentral()
    maven {
        url = uri("https://maven.pkg.github.com/reiern70/advanced-widgets")
        credentials {
            username = providers.gradleProperty("gpr.user").orNull ?: System.getenv("GITHUB_ACTOR")
            password = providers.gradleProperty("gpr.key").orNull ?: System.getenv("GITHUB_TOKEN")
        }
        // ask GitHub only for the components, the rest comes from Maven Central
        content {
            includeGroup("com.antiliacode.widgets")
        }
    }
}

dependencies {
    implementation("com.antiliacode.widgets:ui-components:11.0.0-RC11")
}
```

or in `build.gradle`:

```groovy
repositories {
    mavenCentral()
    maven {
        url = uri('https://maven.pkg.github.com/reiern70/advanced-widgets')
        credentials {
            username = findProperty('gpr.user') ?: System.getenv('GITHUB_ACTOR')
            password = findProperty('gpr.key') ?: System.getenv('GITHUB_TOKEN')
        }
        content {
            includeGroup 'com.antiliacode.widgets'
        }
    }
}

dependencies {
    implementation 'com.antiliacode.widgets:ui-components:11.0.0-RC11'
}
```

#### Maven

Put the token into `~/.m2/settings.xml`:

```xml
<settings>
	<servers>
		<server>
			<id>antilia-widgets</id>
			<username>your GitHub user</username>
			<password>the token</password>
		</server>
	</servers>
</settings>
```

and the repository, under the same id, and the dependency into the `pom.xml`:

```xml
<repositories>
	<repository>
		<id>antilia-widgets</id>
		<url>https://maven.pkg.github.com/reiern70/advanced-widgets</url>
	</repository>
</repositories>

<dependencies>
	<dependency>
		<groupId>com.antiliacode.widgets</groupId>
		<artifactId>ui-components</artifactId>
		<version>11.0.0-RC11</version>
	</dependency>
</dependencies>
```

### What comes with the components

The dependency brings what the components need: Wicket's core, its extensions and its native
WebSocket, and the Font Awesome Free web jar (`org.webjars.npm:fortawesome__fontawesome-free`),
whose icons `SvgIcon` reads at run time and draws in the components' own buttons, panels and
toolbars. The servlet API is the container's.

Two dependencies are optional, and an application using what needs them adds them:

- the OWASP Java HTML Sanitizer,
  `com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer`, for the rich text
  editors: `RichTextEditor`, `CKEditor`, `RichTextView`, `CKEditorView`, and the classes of
  their packages cleaning a text on the server (`RichTextPolicy`, `CKEditorPolicy`, the
  sanitizers of JSON and Markdown). Without it an editor or a view fails as it is added to a
  page, telling so; nothing else needs it.

- Jackson, 3 (`tools.jackson.core:jackson-databind`) or 2
  (`com.fasterxml.jackson.core:jackson-databind`), for the JSON of `JsonBasedDynamicDataTable`,
  `JsonBasedTree`, `JsonBasedInfiniteList`, `JsonRowsResource` and the autocompletes. Unless given
  an `IJsonSerializer` of their own, they take the application's default,
  `JsonSerializers.getDefault()`: `JacksonJsonSerializer` when the application has Jackson 3, or
  else `Jackson2JsonSerializer`. An application with neither, or with a mapper of its own, sets
  its serializer once, in `init()`, Gson's for example:

  ```java
  private static final Gson GSON = new Gson();

  JsonSerializers.setDefault(this, value -> GSON.toJson(value));
  ```

### A page

Give the page a theme and use the components as any other Wicket component:

```java
public class EditPage extends WebPage
{
	private String country;

	public EditPage()
	{
		// the colors of every component in the page
		add(new TransparentWebMarkupContainer("body")
			.add(new ThemeBehavior(Theme.BLUE)));

		Form<Void> form = new Form<>("form");
		add(form);
		// a DropDownChoice drawn as the drop-down of the theme, filtered by keyboard
		form.add(new Dropdown<>("country", new PropertyModel<>(this, "country"),
			List.of("Argentina", "Germany", "Spain")));
	}
}
```

```html
<!DOCTYPE html>
<html xmlns:wicket="http://wicket.apache.org">
<head><title>Edit</title></head>
<body wicket:id="body">
	<form wicket:id="form">
		<select wicket:id="country"></select>
	</form>
</body>
</html>
```

Each component brings its scripts and style sheets; the classes, under `com.antiliacode.widgets`,
describe their options in their Javadoc.

The library holds every script twice: as the build wrote it, readable, and minified beside it
(`.min.js`, and `.min.css` for the style sheets). Wicket serves the readable ones in development
mode, so that what fails can be read and debugged in the browser, and the minified ones in
deployment mode. `getResourceSettings().setUseMinifiedResources(false)` in the application's
`init()` serves the readable ones in deployment mode too.

### Spelling, grammar and suggestions in the rich text editor

The browser checks the spelling of a `RichTextEditor` as it does, unless told otherwise, in the
language of the page or of the text. A proofreader on the server checks the spelling, the grammar and
the style instead; the editor underlines what it finds and offers the replacements, by a click or
Ctrl+. Suggesters offer, from the server, the users to mention after `@`, the topics after `#`, the
words completing the one before the cursor on Ctrl+Space:

```java
RichTextEditor editor = new RichTextEditor("text", model);
editor.setTextLanguage(Locale.UK);
// LanguageTool, open source, on a server of the application's own:
// java -cp languagetool-server.jar org.languagetool.server.HTTPServer --port 8081
editor.setProofreader(new LanguageToolProofreader(URI.create("http://localhost:8081/v2/check")));
editor.addSuggester(RichTextSuggester.mentions("users", "@", (query, max) ->
	users.find(query, max).stream().map(user -> new RichTextSuggestion(user.getId(),
		user.getName(), user.getEmail(), null)).toList()));
editor.addSuggester(RichTextSuggester.words("terms", List.of("Wicket", "Tiptap")));
```

A mention keeps the id of its item: `RichTextMention.of(html)` reads them in the text saved. The HTML
comes from the browser, so check each id again before acting on it, telling the users mentioned for
example. `IRichTextProofreader` and `IRichTextSuggester` plug in anything else, a dictionary of the
application's own or a service with a key, which stays on the server.

LanguageTool's public server (`LanguageToolProofreader.PUBLIC_API`) is for trying only: it takes
about 20 requests a minute and hands the texts to a third party. Commercial proofreaders run in the
browser as Tiptap extensions the page adds; WProofreader, for one, with a subscription
(`npm install @webspellchecker/wproofreader-tiptap`):

```js
Wicket.RichTextEditor.registerExtension('wproofreader', () =>
	WProofreader.configure({ wproofreader: { serviceId: 'your-service-ID' } }));
```

and `editor.setExtensions(RichTextExtension.of("wproofreader", script))`, the script being the page's
bundle of it. Self-hosted, WProofreader takes the address of its server instead of a service id:
`serviceProtocol`, `serviceHost`, `servicePort`, `servicePath` and `srcUrl`
(`https://host/wscservice/wscbundle/wscbundle.js`).

### Images of the rich text editor, uploaded and served

With a store of images, a `RichTextEditor` takes the images users drop, paste or choose: a behavior
of the editor, on its page, checks each, its size, its type by its first bytes and its pixels, and the
store keeps it. Or the application mounts the resource of the uploads once, not tied to a page,
which takes the uploads of every editor, Wicket's, React's and Svelte's, with the same checks, and
serves what the store keeps to the editors and to any page showing a text:

```java
// WebApplication#init()
RichTextFiles.mount(this, "rich-text-files", store).setImageMaxSize(Bytes.megabytes(2));

// a page
editor.setUploadResource(RichTextFiles.get());
```

The store answers the addresses of the resource (`RichTextFiles.get().addressOf(name)`) and opens an
image by its name (`IRichTextImageStore.open(name)`), only those the user of the request may see;
`setReadCheck((name, request) -> ...)` adds the application's own check. A file is served as the
media type of the format its bytes were found to be, never the one the browser gave, with
`X-Content-Type-Options: nosniff` and `Content-Security-Policy: sandbox`, inline only when a browser
may open it, as an attachment otherwise. `setBaseUrl("https://files.example.com/rich-text-files")`
links the files to a domain of their own. The resource refuses an upload a browser sends from
another site, and cuts a request larger than the largest image allowed before reading the file.

### Files attached to a rich text

With a store of files, `editor.setAttachmentStore(store)`, or the resource of the uploads given one
(`RichTextFiles.mount(...).setAttachmentStore(store)`), the user attaches PDFs, Office documents,
OpenDocuments, ZIPs and texts by the tool "Attach a file", or drops them into the text; each goes in
where the cursor is as a link with its name and its size,
`<a class="antilia-attachment antilia-attachment-pdf" href="..." data-size="1.2 MB">report.pdf</a>`,
and the tool "Files of the text" lists them, each taken out by a button. The formats are told by
the bytes of the file (`UploadFileFormat`, or an `IUploadFileFormat` of the application's own); a text
is checked to be UTF-8 without NUL, its extension choosing among TXT, CSV and Markdown. A file taken
out of the text is deleted at once or once the text is saved, as the images are. The resource serves
a PDF inline, the others as attachments, each in a sandbox.

The files attached, `RichTextFeature.ATTACHMENT` (`CKEditorFeature.ATTACHMENT` for CKEditor), come
with the store: an editor without one has none, its cleaning keeping a file as a plain link, and
loads no code of uploads for them. `addFeature(RichTextFeature.ATTACHMENT)` keeps the files of a
text without a store, `removeFeature(RichTextFeature.ATTACHMENT)` keeps them out with one. The
editors of React and Svelte have them with `onAttach`.

```java
// an antivirus, or a sanitizer of the application's own, on every upload, images too
editor.setUploadScanner((file, format, locale) -> clamAv.isClean(file.getInputStream()) ?
	UploadScan.accept() : UploadScan.refuse(messages.virus(file.getClientFileName(), locale)));
```

The scanner may answer a cleaned copy too (`UploadScan.clean(bytes)`), which the store keeps
instead, checked again. In Markdown, a file attached is a plain link, `[report.pdf](url)`.

## Using the components in React and Svelte

The packages are in `frontend` (`@antilia/core`, `@antilia/react`, `@antilia/svelte`) and not
published to npm yet. [`frontend/README.md`](frontend/README.md) describes every component, its
options and how the three frameworks share the core.

```tsx
import { Dropdown } from '@antilia/react';

<Dropdown name="country" value={country} onChange={setCountry}
	options={[{ value: 'ar', label: 'Argentina' }, { value: 'es', label: 'Spain' }]} />
```

## The demos of Wicket Islands

Two demos show React and Svelte components as islands inside Wicket pages, with
[Wicket Islands](https://github.com/apache/wicket/pull/1834), which Wicket has only from version 12
on: a chat at `/islands` and the JSON grid at `/jsonTableIsland`. They are experimental, in a module
of their own, `demo-islands`, built against our own copy of Wicket 11 with Islands, the branch
`islands-11.x` of apache/wicket, under the version `11.1.0-islands-SNAPSHOT`. Only the profile
`islands` builds the module, so the default build and the release candidates stay on Wicket 11.0.0
from Maven Central and hold nothing of Islands.

```sh
demo-islands/install-wicket.sh                       # our Wicket, when its branch moved on
mvn install -Pislands -DskipTests                    # once, from the root
mvn jetty:run -Pislands -pl demo-islands -Dantilia-widgets.admin.password=<a password>
```

`install-wicket.sh` takes another repository and branch too, such as a local clone of Wicket:
`demo-islands/install-wicket.sh ~/wicket islands-11.x`. The WAR of `demo-islands` is demo-app's
with these demos, which come in through `DemoModule`; the site runs it. `mvn verify -Pislands -pl
demo-islands` runs its tests and those of demo-app again, against it.

## Tests

`mvn verify` runs the Java and the frontend tests. The browser tests drive the demo in Chrome and
Firefox with Selenium:

```sh
mvn verify -Pselenium -pl demo-app
```

If Firefox is a launcher script rather than the browser itself, as with the Ubuntu snap, give
the binary: `-Dwicket.selenium.firefox=/snap/firefox/current/usr/lib/firefox/firefox`. The
browser suite takes about twenty minutes.

GitHub Actions builds and tests every pull request and push to `master`, against Wicket's
`master`, which it builds first.

## Project layout

| Folder | What it holds |
|---|---|
| `ui-components` | The Wicket components (`com.antiliacode.widgets.*`), with the scripts and style sheets built from `frontend/core` |
| `demo-app` | The demo application, a WAR: the pages of every component, the sign-in and the administration |
| `demo-islands` | The demos of Wicket Islands, laid over the demo application in a WAR of their own, built only with `-Pislands` |
| `frontend` | The TypeScript core, the React and Svelte packages, the React and Svelte pages of the demo and its islands (`frontend/islands`) |
| `deploy` | How the demo site runs: Docker and Caddy on Amazon Lightsail, see [`deploy/README.md`](deploy/README.md) |

## Problems and ideas

[GitHub issues](https://github.com/reiern70/advanced-widgets/issues).

## License

[Apache License 2.0](LICENSE), see also [NOTICE](NOTICE).
