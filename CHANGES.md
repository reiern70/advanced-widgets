# Changes

The components come in two lines, whose versions follow Wicket's:

- `10.11.0-RCn`, built from the `line-10.x` branch on Wicket 10.11.0;
- `11.0.0-RCn`, built from `master` on Wicket 11.0.0, with what needs Wicket 11 besides: uploads
  to a resource (`UploadToResourceField`, `UploadGuard`) and Wicket's Ajax without jQuery.

The newest release candidates come first. Under **Upgrading** is what an application has to
change when it moves to that release candidate from the one before: what was renamed, what is
gone and what the browser now sends under other names, which fails at run time rather than at
compile time. The pages of the demo and its deployment are left out.

## 11.0.0-RC13 (not released yet)

What 11.0.0-RC12 has, and:

- A column dragged by its header, by the title too, is followed by a copy of the header cell, not by the browser's box of the sort link (#348).
- `SessionGuard`, installed once on the application, pushes the end of a session to its pages, warns before it in a dialog with a count-down that keeps the session, holds it while files go, and sends the browser to the application's page; `SessionGuard.switchOff(page)` (#325, reiern70/bails#793).
- `CrudPanel` can only create, in its dialog without its table, for a dialog over another one, and its new record's title is `newTitle()` (#259, reiern70/bails#536).
- A resizable table as wide as its parent stays so after a column is stretched, its empty last cell taking what the columns leave, at least 48 pixels (#322).
- `@antilia/rendered`'s dialog draws a cross that is a link, `<a class="modal-dialog-close" href>`, as it draws a button, not underlined (reiern70/bails#327).
- `@antilia/rendered`'s tabs keep the tab chosen last while its select is on its way, when an answer to a call that went before it draws the tabs again (reiern70/bails#484).
- The data table's JSON rows fill a class token (`data-dt-class`), a `mailto:`, `tel:` or same-origin `href` and the clipboard's `data-antilia-copy`, and copy a `<template>` without fills as it is, so tables of such templates leave the core's script (#274).
- The data table's contract has a server's markup of its states `navigated`, `selection-bar`, `overlaid`, `overlaid-page` and `scrolled`, in the fixtures `*-server.html` (reiern70/bails#445).
- The data table's contract has a server's one-page state with its closed overlay, `one-page-server.html` (reiern70/bails#626).
- The data table's contract has a server's unpaged and proportioned states, without a navigation row, `unpaged-server.html` and `proportioned-server.html` (reiern70/bails#670).
- `@antilia/rendered/scrollbar` draws the scroll bars of `ScrollbarBehavior` on markup a server writes: elements of `data-antilia-scrollbar`, the first element of a `div.antilia-scrollbar` and the bodies of a height of the data tables (reiern70/bails#329).
- `@antilia/rendered`'s wizard sheet takes the breadcrumb's, which draws a wizard's trail of the steps visited (reiern70/bails#408).
- `@antilia/rendered`'s notifications show a call of a type of the page's own from its template, else as information (#287).
- A notification has a place of its own again, `Notification.setPosition`, among eight: the corners and the middles of the edges, `MIDDLE_LEFT` and `MIDDLE_RIGHT` new; the notifications' contract writes a live stack for each, says a notification's place in `data-position` and takes `position` in the call that shows one (#312, reiern70/bails#461).
- The text of the chips of a drop-down and an autocomplete is readable in the dark theme (#198):
  it was in `--antilia-theme-primary-dark`, which is dark there too, on a dark chip, and a little
  under a contrast of 4.5:1 in the light blue theme. It is now in
  `--antilia-theme-primary-text`, the primary color as text each theme makes readable on its surface,
  with a contrast of at least 4.5:1 to the chip in every theme, and in `--antilia-theme-primary-dark`
  in a theme of one's own without it. A link button of the Bootstrap look (`.btn-link`) under the
  pointer is in `--antilia-theme-accent-hover`, as a link is, instead of the dark primary color. A
  dialog or a calendar in the layer, and a popover, take `--antilia-theme-primary-text` and
  `--antilia-theme-muted` from their place too.
- A multiple drop-down keeps a chosen option that is disabled: its chip has no x, and Backspace leaves out the last one that is not disabled (#335).
- The widgets for [Bails](https://github.com/reiern70/bails), the Rust web framework, are built
  here (#200, reiern70/bails#119): their glue, which runs the components of `@antilia/core` in a
  Bails page as `src/wicket` does in a Wicket one, has moved from Bails to `frontend/core/src/bails`,
  under the Apache License, and `scripts/build-bails.mjs`, run by the core's `npm run build`, writes
  `dist/bails` into the packed `@antilia/core`: an ES module per widget, the chunks they share, the
  style sheets and the looks, the types of the Bails client the glue uses, a JSON fixture of each
  widget's options as Bails writes them, which the glue's tests start the widgets with, and
  `manifest.json`, which lists them. The Wicket build and `ui-components` do not change.
- The themes and looks for Bails (#210, reiern70/bails#223): the build for Bails also writes
  `themes.css`, the twelve themes of `antilia-theme.css`; `look-bootstrap.css` and
  `look-daisyui.css`, the style sheets of the Bootstrap and daisyUI looks, with their icon inlined,
  since Bails serves its files under names with a hash; and `looks.json`, the table of
  `src/look.ts` (the aspect of every part and the classes each look gives it) with the themes and
  whether each is dark, which Bails makes its own table from. `look.css` gives the canvas the color
  scheme of each theme its `<body>` is under. The files stay in `ui-components`, and the Wicket
  build does not change. The glue names Bails' widgets crate by its new name, `antilia-widgets`.
- The menu for Bails (#203, reiern70/bails#113): `src/bails/widgets/menu.ts` starts the core's
  `Menu` on the menu bar Bails writes, its drop-downs and submenus, with the orientation, the
  design, how the submenus open and the bar's name of its options (`fixtures/menu.json`). Its items
  are links, to a page or to an event of the menu, which the browser and the Bails client follow as
  any other link.
- The style sheets, themes and looks move to `@antilia/rendered` (#213, #212), unchanged for users.
- `@antilia/rendered` has the copy buttons' module for server-written markup, `startClipboard` (#213).
- `@antilia/rendered`'s dialogs (#243): a close the answer leaves open is refused, `data-close-on-request` sends `closing` (`modified`), the backdrop may be a popover in the top layer, the last opened is on top, and the contract has the small and large sizes, dialogs without a title or a cross, and a form around the parts.
- `@antilia/rendered`'s adapters tell of elements taken out and of calls, register what answers call, make modules' URLs (#217).
- `@antilia/rendered` has the notifications' module for server-written markup, `startNotifications` (#213).
- `@antilia/rendered` has the drop-downs' module for server-written markup, `startDropdowns`, and their contract (#213).
- `@antilia/rendered` has the auto-completes' module for server-written markup, `startAutocompletes`, and their contract (#213).
- `@antilia/rendered` has the tabs' module for server-written markup, `startTabs` (#213).
- `@antilia/rendered` has the menus' module for server-written markup, `startMenu`, and their contract (#213).
- `@antilia/rendered` has the upload fields' module for server-written markup, `startUploader`, and adapters give its requests' headers (#213, #220).
- `@antilia/rendered` has the data tables' module for server-written markup, `startDataTable`, and their server sheet (#213).
- `@antilia/rendered` has the wizard's contract, for the wizards a server writes (#213).
- `@antilia/rendered` has the dialogs' module for server-written markup, `startDialogs`, and their contract (#213).
- The dialog's contract asks the server for its title's id and `aria-labelledby`; the module gives the title no id, and names a dialog the server did not name by its title's text (#236).
- `@antilia/rendered` has the date pickers' module for server-written markup, `startDatePickers`, and their contract (#213).
- `ClipboardCopyBehavior` writes the clipboard contract's markup and copies with `@antilia/rendered`'s module; `copy(target, text)` copies from an answer, `within()` and `Wicket.Clipboard.copy` are deprecated, the core's `Clipboard` is gone (#213, #223–#225).
- The Wicket components' contract tests check their markup against `@antilia/rendered`'s fixtures with one shared helper, `ContractFixtures` (#213).
- `DropdownBehavior` writes the drop-down contract's markup and starts `@antilia/rendered`'s module, with no inline script; `Wicket.Dropdown.attach` and `of(select).update()` stay, deprecated (#213).
- The upload fields' contract and module take what `ResumableUploadField` sets: a button picker, the files at most and at once, a start by hand, a warning before leaving the page, no question on reconnecting, nothing remembered or recalled, uploads a server offers to continue, the events `uploaded`, `failed` and `canceled` and the calls `antilia.upload.start`, `pause`, `resume` and `cancel`; a contract's state may be `required: false`, and an attribute's value the server's (`server`) (#213).
- `ResumableUploadField` writes the upload fields' contract markup and uploads with `@antilia/rendered`'s module, with no inline script, the field's grant on every request; `Wicket.Upload.resumable` and the timing settings stay, deprecated and unused, and the core's and Bails' copies of the uploader are gone (#213).
- `Notifications` writes the notifications' contract markup, every notification included, and shows them with `@antilia/rendered`'s module; `Notification.setPosition` and `Wicket.Notifications` are deprecated, the contract takes a type of one's own, a notification without a close button and a call closing all (#213, #240).
- `DatePickerBehavior` writes the date picker contract's markup, with the locale's pattern, names and first day of the week from Java's CLDR, and starts `@antilia/rendered`'s module, with no inline script; `Wicket.DatePicker.attach` and `of` stay, deprecated (#213).
- The data tables' contract and module take the parts of AW's grids, each optional with its fixtures: page links, rows per page, a prefix, actions, the selection's count and bar, a column chooser, an overlay closed by Escape, a body of a height under the headers, sized columns, filler cells and column movers; the selection shows at once, action names and URLs are the server's, and an action may send a `value` (#213, reiern70/bails#445).
- `Menu` writes the menu contract's markup, with no element of Wicket's between an item and its link, and starts `@antilia/rendered`'s module, with no inline script: a submenu's item is an `<a>`, a disabled submenu disables its items, and `Wicket.Menu` is deprecated; a contract's part may list its tags (#213, #242).
- `@antilia/rendered` has the progress bar's contract, which `ProgressBar` and its `markup()` write; the bar needs no module (#213, reiern70/bails#401).
- The tabs' contract and module take icons, the list's label, actions, marks of changes not saved and closing tabs, each optional: the close button, Delete and the middle button close a tab at once with `close`, and a tab with changes, or one the server closes itself, sends `closing`; `a.antilia-tab-button` loses its underline in `styles/tabs.css` (#213, #241).
- The autocompletes write the autocomplete contract's markup, their rows' templates as fields of text, and start `@antilia/rendered`'s module, with no inline script; the contract takes row templates, actions and their tooltips, find bars, search boxes and sending the form on a choice, `MultiAutocomplete.setMaxValues` limits the values, `setTemplateEngine` and `newOptions` are deprecated, `Wicket.Autocomplete` does nothing, and the core's Bails copies of the autocomplete and the chips are gone (#213).
- `@antilia/rendered` has the buttons' contract and module: `setBusyWhileCalling(true)` keeps a button busy while its calls run, and `ButtonDownloadBehavior.busy()` writes `Wicket.Event.publish("/antilia/call/antilia.button.busy", …)` instead of the deprecated `Wicket.Button.busy(…)` (#213, reiern70/bails#404).
- `BeanBasedDynamicDataTable` writes the data table contract's markup, its rows too, and runs `@antilia/rendered`'s module, with no inline script; its links work where no script runs, and `setPageLinkCount` and `setNavigatorShownAlways` set its navigation (#213).
- `Wizard` writes the wizard contract's markup: its buttons are submit buttons that work where no script runs, and Enter in a field goes to a hidden default button, the form's first, the buttons on top too; a contract's part may list the classes it may have besides its own, `optional-classes` (#213, reiern70/bails#446).
- The data tables' contract and module take rows as JSON (#258): a table with a row template, `template.ant-data-table-row-template`, fetches them from the template's `data-dt-rows` (same origin, `first` and `count`) while it is busy, when `antilia-table-rows({ id })` is called, every `data-dt-poll` milliseconds and as an infinite table's last row comes into sight, or takes them from `antilia-table-rows({ id, answer })`, one row from `antilia-table-rows({ id, row })`; it fills copies of the template as text, the attributes it may only through `data-dt-attr-`, keeps its rows and shows `tr.ant-data-table-rows-error` on an answer of another shape, and sends `data-dt-recount` when the counts changed. The rows' protocol is `contract/data-table/rows.schema.json`, with its fixtures.
- `PopoverPanel` (#213, reiern70/bails#402) writes a popover the server keeps open until closed, on `@antilia/rendered`'s popover contract and module, whose close names the opening it closes (#271), so a close of an earlier one leaves it open; `Popover`'s options API is deprecated, its markup body (`setEscapeBody(false)`) the path that goes in through innerHTML.
- `CollapsiblePanel` writes `@antilia/rendered`'s collapsible contract (#213, reiern70/bails#415), its style sheet built there, and the module reports the toggles it remembers, without a script of its own.
- `TabbedPanel` writes the tabs contract's markup, each tab a link to the page at it and the menu of all tabs always there, and starts `@antilia/rendered`'s module, with no inline script: the browser tells the server each tab selected, the model follows and `onSelected` is called; a tab with changes or a question of its own asks in a `Modal` of the server's before it closes; `setSendToServer`, `TabsOverflowMenuBehavior`, `Wicket.Tabs` and `Wicket.TabsOverflowMenu` are deprecated; the steps design draws no line after the last step when the menu follows it (#213, #241).
- `Palette` writes `@antilia/rendered`'s palette contract (#213, reiern70/bails#403): the lists' first page of rows, the buttons and the filter come from the server, the palette module moves the choices, and the native `<select multiple>` shows where no script runs.
- `JsonBasedDynamicDataTable` writes the data table contract's markup, its rows too, from its columns' templates, and fills the rows it fetches or is pushed with `@antilia/rendered`'s module, with no inline script: its endpoint and `JsonRowsResource` answer the rows' protocol, a push calls `antilia-table-rows`, which the Wicket adapter takes from the web socket for a registered call only, the footer is filled, an infinite table recounts after loading more, and `setPageLinkCount` and `setNavigatorShownAlways` move to `BaseDynamicDataTable`; `setTemplateEngine` and `addMessageType` are deprecated, and a table with another engine, a raw `{{{path}}}` or a message type of its own keeps the core's script (#258).
- `Modal` writes `@antilia/rendered`'s dialog contract (#243, reiern70/bails#513) and runs its module, with no inline script: the backdrop is shown in the top layer, a close the server refuses shows the dialog again, `confirmCloseIfModified` asks in a small `Modal` of its own (Keep, Discard), `setLabel` names a dialog without a title, and the title is an `<h2>`.
- `CrudPanel` lists, searches, creates, edits and deletes the records of any `ICrudProvider`, which finds a record with its `Versioned` version, saves it (`Saved`) and deletes it (`Written`) at the version read, on the JSON or the bean data table; the demo's grids use it (#259).
- A row pushed to a `JsonBasedDynamicDataTable` keeps its elements, so a click on it while it is pushed is not lost (reiern70/bails#974).

**Upgrading:**

- A theme of the application's own sets `--antilia-theme-primary-text` (#198), as the theme editor
  writes it, so the text of the chips is readable on them; without it they keep
  `--antilia-theme-primary-dark`, as before.
- An Ajax update of a drop-down replaces its wrapper, `<id>-dropdown` (#213): a test asserting the drop-down itself with `WicketTester.assertComponentOnAjaxResponse(component)`, which looks for `getMarkupId()`, looks for `<component id="<id>-dropdown"` instead.
- `ResumableUploadField` (#213): an Ajax update replaces `<id>-upload`; its callback takes the module's events (`event=uploaded`, `failed`, `canceled`), not `error` and `filesInfo`; `getClientSideResumeQuestionCallBack` is not called, the module asks above its rows; `start`/`pause`/`resume`/`cancelUpload` publish the module's calls, with no `Wicket.Timer.<id>`; its messages write sizes as `100 B`, not `100 bytes`.
- The date picker's input is a native `date` or `datetime-local` one, out of sight while scripts run and the field where none run, the text box beside it is `<id>-text`, and its calendar opens in the top layer instead of `.antilia-layer` (#213). An Ajax update replaces its wrapper, `<id>-datepicker`, which `WicketTester.assertComponentOnAjaxResponse` looks for. Text the picker cannot read stays in the box, marked invalid, and posts no date: a required picker says it is required instead of that the text is no date.
- The autocompletes (#213): the input is a text one, out of sight while scripts run and the field where none run, with the ids of the values; the text box beside it is `<id>-text`, and an Ajax update replaces the wrapper, `<id>-autocomplete`. A row template's `{{path}}` is text in an element, never in an attribute, and nothing else in braces is read: `setTemplate` refuses a value in an attribute and another engine's blocks; and the suggestions carry only the values the templates show, not the whole JSON. The browser posts `[{"id", "label"}]`; `convertInput` still takes `["id"]`, so tests posting it keep working.
- `BeanBasedDynamicDataTable` (#213): its page, sort, selection and toolbar links are elements with `data-dt-action`, which the module posts to the table (`action`, `key`, `value`), not `AjaxLink`s; the export buttons are `<button>`s; a disabled link is `aria-disabled`, without `disabled` or `rel`; the overlay, footer, selection bar and count are written always, `hidden` while off, with no placeholder; a row's disabled actions are written disabled, without `data-dt-disabled-actions`; rows are striped by their index in the page; an empty table says «No Records Found»; the page's checkbox has no wrapper; `configure(JSONObject)` is not called, as no script is configured.
- `Wizard` (#213): its buttons are `type="submit"`, and `WizardSubmitButton` extends `AjaxFallbackButton`: `onSubmit`, `onAfterSubmit` and `onError` get a `null` target where no script runs, as do `Wizard`'s `finish`, `cancel`, `onFinish`, `onCancel` and `onError`. Cancel, First and Previous are `WizardSubmitButton`s that process no form, not `AjaxActionButton`s. The form's first child is a hidden button posting `next` or `finish`, and an empty `.antilia-wizard-feedback`, `hidden`, comes before the body.
- `CollapsiblePanel` (#213): the panel's own element is the frame, `antilia-collapsible-frame`, with no `<div>` inside; an expanded one is `<details open="">`; a toggle it remembers goes to a behavior named by `data-antilia-on-toggle`, not to an `AjaxEventBehavior` of `toggle`, so a test runs it with `executeBehavior` and the parameter `open`.
- `Palette` and `PaletteBehavior` (#213): an Ajax update replaces `<id>-palette`, a test asserting the palette on an Ajax response looks for that id; the select loses its `size`; `Wicket.Palette.attach` does nothing, and `newOptions` is deprecated.
- `JsonBasedDynamicDataTable` (#258), unless it keeps the core's script: its rows are in the page's markup, and an Ajax refresh replaces its body; a template's `{{path}}` alone in an element fills that element, another one a `<span data-dt-field>`, and one in an attribute is taken only in `aria-label`, `aria-description`, `title`, and in `alt` and `value` where the module allows them, or the table keeps the core's script. Its endpoint takes `first` and `count` instead of `more`; its pushes are `{"call": "antilia-table-rows", "args": {"id", "answer" | "row"}}`, taken whatever `setPushEnabled` says, while `UpdateRowMessageType.newMessage` keeps the core's shape; the footer's cells carry `data-dt-field`, and `tr.ant-data-table-rows-error`, `hidden`, follows the footer.
- `Modal` and `ModalWizard` (#243): `setCanClose` is deprecated and does nothing, `Wicket.Modal` too; a close hides the dialog at once unless it asks first; Escape no longer stops propagation; `postProcessCloseBehaviorAjaxAttributes` is not called; `setWidth` throws for a length that is not px, %, rem, em, vw or ch; the body has no `scroller` (`.antilia-scrollbar`) around it; core's Bails dialog (`dist/bails/dialog.js`) is gone.

## 11.0.0-RC12 (2026-12-04)

What 11.0.0-RC11 has, and:

- The `DataTable` of React and Svelte keeps the rows selected when its columns are chosen or moved
  (#190), as it does while paging; it forgot them, without telling the application.
- `deselect(keys)` of the `DataTable` of React and Svelte (#191) deselects rows, shown or not, such
  as those the application deleted, which stayed selected and counted. In the core,
  `DynamicDataTable#deselect(keys)`.
- The `DataTable` of React and Svelte goes to its last page when the page shown has no rows any more
  (#192), because they were deleted or another list was given; it stayed on an empty page.
- The column of the selection checkboxes of a `DataTable` of React and Svelte is no longer squeezed
  in a narrow table whose columns have a `minWidth` (#193).
- An application's own theme (#188): `ITheme`, which `Theme` implements, is a CSS class setting the
  `--antilia-theme-*` properties, whether it is dark, and what it renders in the page, its style
  sheet for one, after `Theme.CSS`. `ThemeBehavior` puts it on a component as it does a `Theme`,
  with a look or without, and `ThemeChoice` lists it among the others, with
  `ThemeChoice(id, theme, themes)`, by the name the application gives `theme.<css class>`. A look
  follows its color mode, Bootstrap's components dark in a dark one. The demo has a theme of its
  own, teal, in its top bar and in the theme editor.
- The dialog of a `Modal` and the calendar of a date picker are shown, while open, in a layer at
  the end of the body, above the whole page (#196). Where they were rendered, a dialog in a panel of
  a `TabbedPanel`, whose stacking context drew the row of tabs over it, was covered, and a calendar
  in a box that scrolls or hides what overflows, such as a side panel with `ScrollbarBehavior`, was
  cut off. The element of the `Modal` moves there with its markup id and classes, and comes back
  to its place just before an Ajax update replaces it, or when `Wicket.Modal.detach` closes a
  dialog the page opened in the browser alone; the calendar keeps its id, is fixed to the window
  under the field, or above it, follows the field as the page or a box around it scrolls, and goes
  back next to the field when it closes. Both take the look, the theme, the language and
  the font of the elements around their place. A `Modal` inside a form stays where it is, as its
  fields have to be posted with the form. `Wicket.Layer.container` names the layer: an element,
  its id or a function giving it, by default a `<div class="antilia-layer">` the scripts make at
  the end of the body, and `null` for none. In the core, `Layer`, which the `DatePicker` of React
  and Svelte uses too; their `Modal` stays where the framework renders it.

**Upgrading:**

- `ThemeChoice` is a `DropDownChoice<ITheme>`, its model an `IModel<ITheme>`, as `LookChoice`'s is
  an `IModel<ILook>`. It sends the CSS class of the theme chosen, `antilia-theme-blue`, instead of
  the name of the constant, `BLUE`, and its names are `theme.<css class>`,
  `theme.antilia-theme-blue` for one, instead of `Theme.BLUE`: an application that gave the themes
  names of its own renames their keys.
- `ThemeBehavior`'s constructors take an `ITheme` or an `IModel<? extends ITheme>`, a `Theme` or an
  `IModel<Theme>` as before: an application compiled against 11.0.0-RC11 is compiled again.
- `ILook#onComponentTag(tag, theme)` takes an `ITheme`: a look of the application's own that
  overrides it changes the type of its parameter.
- An open dialog of a `Modal` and an open calendar are no longer inside the elements around the
  component (#196): a rule of the application's style sheet reaching them through those elements,
  and a test finding them there, such as the calendar in the wrapper of its picker, find them in
  the layer, by their ids, or by the classes of the `Modal`. `Wicket.Layer.container = null`, set
  in the page, leaves them where they are rendered, as before.

## 11.0.0-RC11 (2026-12-03)

What 11.0.0-RC10 has, and:

- The server decides whether a tab closes (#168): a `Tab` with `setCloseOnServer(true)` is not
  closed by the browser. Its close button, Delete and the middle button call the server's
  `TabbedPanel#onClosing(target, tab, modified)` via Ajax, telling whether the panel has changes
  not saved, as the browser sees them, without asking about them first; returning `true`, as by
  default, closes the tab and calls `onClosed`, and `false` keeps it, for the page to ask in a
  dialog of its own, offering to save first for example, or to refuse while the panel is busy, and
  to close it later with the new `closeTab(tab, target)`, which closes it as the user does.
  `Tab#setConfirmClose(question)` has a tab ask a question of its own before it closes, changes or
  not, in the dialog of the tabs, in the browser. Tabs that set neither close as before. In the
  core, a tab marked `data-close-on-request="true"` calls `onCloseRequest(tab, modified)` instead
  of closing, and one marked `data-confirm-close` asks its question; React's `Tab` and Svelte's tab
  items take `closeOnRequest` and `confirmClose`, their `Tabs` `onCloseRequest` and
  `oncloserequest`.
- The look `TabsStyleBehavior` gives a Wicket `TabbedPanel` reaches its own row of tabs and its own
  panel only (#171), the children of its element: a Wicket tabbed panel in one of its panels, or in
  a panel of Antilia's `TabbedPanel`, keeps a look of its own, or none, rather than taking the
  padding, borders and backgrounds of the tabs around it, and so does any element of the page with
  the class `tab-panel` there. A styled tabbed panel nested in another, the pills inside the tabs
  of the theme editor's preview for one, no longer takes the borders of the outer look either.
- An autocomplete takes at most the characters `setMaxLength(int)` says (#172). The script puts
  `maxlength` on the text field it draws, the provider is not asked for the suggestions of a
  longer text, and a `SearchAutocomplete`, whose value is the text, refuses a longer one with the
  error of `StringValidator.maximumLength`, as a `TextField` with it does. The text field takes the
  attributes of a text field the hidden input has, `spellcheck`, `autocapitalize`, `autocorrect`,
  `inputmode`, `enterkeyhint`, `title`, `aria-describedby`, `aria-errormessage`, `aria-invalid`
  and `aria-required`, and its `maxlength`, so that an `AttributeModifier` of the autocomplete
  sets them. The core's autocomplete takes `maxLength`, and so does the `Autocomplete` of React
  and Svelte.
- The open list of an autocomplete is drawn above every box that could cut it (#185), such as the
  body of a dialog that scrolls, which left a row or two of it, as a drop-down's list is since #134:
  in the top layer where the browser has popovers, fixed to the window otherwise. It is placed under
  the field, at least as wide as it and otherwise up to 28em wide, or above it when there is more
  room there, and it is shortened when there is room on neither side. It follows the field as the
  page or a box around it scrolls and as the window resizes, and the keys scroll the list only.
  Long suggestions wrap, in the Bootstrap look too. The Java API is the same; React and Svelte draw
  the list through the core as before. In the core, `.antilia-autocomplete-menu` is now
  `position: fixed` and placed by the script, and `antilia-autocomplete-up` marks an autocomplete
  whose list opened upwards.

## 11.0.0-RC10 (2026-12-01)

What 11.0.0-RC9 has, and:

- Resumable uploads over tus, the open protocol (#181): large files sent in chunks, each paused,
  resumed or canceled by the user, going on after a broken connection or a reload of the page
  without sending again what the server holds. Wicket 11 has no server side for them: the widgets
  bring the one proposed for Wicket 12, as its experimental module `wicket-resumable-upload`
  (apache/wicket#2010), with the same names in `com.antiliacode.widgets.upload`. The 10.x line of
  the widgets has them too. The application mounts a
  `ResumableUploadResourceReference` with the `IUploadsFileManager` the whole files go to, and
  `ResumableUploadField`, a `FileUploadToResourceField`, draws the picker of the theme and a row of
  each file, its bar and its buttons, over the field's `<input type="file">`. It hears of the files
  as any `FileUploadToResourceField`, `onUploadSuccess(target, infos)`, under the names the file
  manager stored them under, and words the refusals of the resource in English, German, Spanish
  and French. Moving to Wicket 12, an application may import the reference from Wicket's
  experimental `org.apache.wicket.upload.resumable` instead. The core's
  `TusUpload` (one file) and `ResumableUploader` (the widget, `resumable-upload.ts`, built into
  `antilia-upload.js`), and React's and Svelte's `ResumableUploader`, work with any tus server,
  tusd among them: with the resource of the widgets they send its signed `query`, and tell the name
  it stored each file under (`item.storedName`).
  Once the connection is lost for longer than the tries take, a VPN down for example, the files
  wait for it and the uploader asks, once the server answers again, whether to resume or cancel
  them (`askingToResume`, `onQuestion`, the field's `getClientSideResumeQuestionCallBack()`,
  and after how long: `retryTimeout`, the field's `setRetryTimeout`, 40 seconds by default);
  after a reload it lists the uploads the same place left unfinished and asks whether to go on with
  them, which they do once their files are chosen again (`rememberedAs`). With the
  reference's `getCurrentOwner()` an application may keep the uploads for the signed-in user,
  beyond the session.
- The field's `startUpload()`, `cancelUpload()`, `pauseUpload()` and `resumeUpload()` reach
  the uploader of the theme.
- The grants of the resumable uploads, the id of a field, the context of its uploads and the size
  of each file at most, are signed for the owner the page was rendered for, as in
  apache/wicket#2010, and every request for an upload is held to its grant: the upload
  has to be of its context, its file no larger than it allows. The size of the files chosen at once
  and their number are checked in the browser only. A grant expires (`setGrantExpiry`) after
  `getOwnerExpiry()` by default, unless the key of its signer ends with the session
  (`IUploadGrantSigner.isBoundToSession()`), as the default one's does: then it holds as long as
  the session. An `IUploadGrantSigner` signs them (`setGrantSigner`): by default
  `CryptFactoryGrantSigner`, the application's crypt, whose key is in the session, or
  `HmacGrantSigner`, HMAC-SHA256 with a key of at least 32 bytes that the application supplies,
  `HmacGrantSigner.random()` one kept in memory, so that a page rendered before the session ended
  goes on with the uploads of its user. A grant the server refuses fails the upload with "This page
  is too old to continue the upload: reload it." and keeps it for the page loaded again, which
  offers to go on with it; the uploader forgets only an upload the server says it does not have. The
  bytes received of the uploads of all owners together are at most ten times what an owner may
  have by default (`setMaxTotalBytes`), counted as they arrive: an upload created and never sent
  takes no room, and a chunk that does not fit is refused while its upload keeps what arrived.
- An `IUploadsTracker` keeps track of the resumable uploads, as in apache/wicket#2010: the
  reference, `setUploadsTracker` with one tracker for the whole application, tells it of each upload
  created, of its bytes, of its file stored and of its end, each with its context, the part of the
  application the field sets (`setUploadContext`, signed with the grant), and the tracker lists
  those of an owner in a context (`getUploads`) and deletes one (`delete`; the reference's
  `deleteUpload`), and is destroyed with the application (`destroy()`). The field offers, besides
  those `localStorage` remembers, the unfinished uploads the tracker lists (`getRecalledUploads()`):
  with a context those of the same context wherever they started, else those of its place; with an
  owner beyond the session, in the next session or from another browser. By default the tracker
  lists the unfinished uploads the reference holds in memory. The core's `ResumableUploader` takes
  them as `recalled`, and tells the server the date of each file and the place of the uploader. The
  demo lists the unfinished uploads of the session in its context, each with a button discarding it;
  it keeps nothing of its visitors beyond the session.
- The timings and limits of the resumable uploads can be set: the field's
  `setReconnectCheckInterval` (how often it looks whether the server answers again, 30 seconds),
  `setStallTimeout` (how long a request may get nothing, 30 seconds), `setRecalling` (whether it
  lists the uploads of an earlier visit) and `setInUseTimeout` (how long another page leaves an
  upload alone, 20 seconds); the resource's `setOwnerExpiry` (for uploads of a user rather than a
  session), `setExpiryCheckInterval`, `setLockTimeout` and `setMaxMetadataLength`. The core's
  uploader takes `probeDelays`, `stallMillis`, `recalling` and `inUseMillis`.
- The resumable uploads follow the review of apache/wicket#2010: a refusal naming its error
  (`Wicket-Upload-Error`) is final for the uploader, and an upload starts over at most twice after
  the server lost it, until it is started again. The limits of an owner are `setMaxUploadsPerOwner`
  and `setMaxBytesPerOwner`. An upload that received nothing yet expires after `setEmptyExpiry` (5
  minutes), and one whose file was stored after `setStoredExpiry`, by default as long as an
  unfinished one, so that a browser back after a connection lost for a while still learns its file
  was stored; an owner keeps as many stored uploads as it may run at once. A `HEAD` while the file
  is being stored answers 423. The end of a session or of the application deletes an upload once no
  request writes it. A canceled upload is deleted again while the server is busy with it
  (`terminate` takes the waits between the tries). The `Location` of a new upload is relative to the
  endpoint, and the uploader keeps the address of an upload without the id of a session, adding the
  endpoint's as it sends a request. The uploader remembers an upload for its `context`, the field's
  `setUploadContext`, else for its place, and goes on only with those. The reference's `newQuery`
  takes the size of each file at most. A paused upload is remembered as no longer sending, so that
  another uploader of the same context or place offers it at once, and the reference reads its
  limits and timings through its getters, which a subclass may override. The tracker hears
  `onCreated` before anything else can happen to an upload, `onDeleted` last, and nothing once it is
  being destroyed.
- The throttle slows the chunks of resumable uploads down too, as it does multipart uploads.
- A `FilePicker` configured again in the button design no longer keeps the zone of the drop-zone
  design it had.

## 11.0.0-RC9 (2026-11-20)

What 11.0.0-RC8 has, built with newer dependencies; an application changes nothing:

- The scripts of the components are built from newer packages (#157): Tiptap 3.34, and the latest
  CodeMirror 6 and Lezer 1.
- The components are built and tested with the OWASP Java HTML Sanitizer 20261110.1 (#163), which
  an application with a rich text editor may add instead of 20261011.1 (see 11.0.0-RC7).

## 11.0.0-RC8 (2026-11-20)

What 11.0.0-RC7 has, and:

- `TabbedPanel#updateTab(tab, target)` renders the header of a tab again via Ajax (#167): its
  icon, its title and its actions as the tab has them now, a title counting the results of a
  search for example. The panels, the selection, the focus, the close button and the mark of
  changes stay as they are; until now only rendering the whole tabs again, panels and all, showed
  a new title. The icon, the title and the actions of a tab have markup ids for it.
- `TabbedPanel#addTab(tab, index)` and `addTab(tab, index, target)` put a tab at a place among the
  others (#167), rather than after them; via Ajax its tab and its panel go before those of the tab
  at that place, without rendering the others.
- A `LazyTab` has its panel created when the tab is first selected (#166), rather than when it is
  added: a heavy panel, a document, an editor or a large table, costs nothing until the user goes
  to it. Until then the tabs render an empty panel, which the browser asks the server for via Ajax
  when the tab is selected, showing a spinner meanwhile. It keeps its panel once created, or, with
  `setCaching(false)`, drops it when another tab is selected and creates it anew the next time, as
  Wicket's `AjaxTabbedPanel` does. `TabbedPanel#isLoaded(tab)` tells. The other tabs are as before,
  their panels created when they are added. The script of the tabs asks for a panel marked
  `data-load` with the option `onLoad`, and React's `Tab` and Svelte's tab items take `lazy`.
- `TabsOverflowMenuBehavior` gives a `TabbedPanel` the menu of all tabs (#169), for more tabs than
  fit: while the list of tabs overflows, a button at its end, in view as the tabs scroll under it,
  opens a menu of all the tabs, each with its icon, its title and the mark of changes, the tab
  selected checked; choosing one selects it and scrolls it into view. An extension, off unless
  added: the core's `TabsOverflowMenu` (`tabs-overflow-menu.ts`, a `Menu` of `menu.ts`) works on
  the markup of any tabs, and React's and Svelte's `Tabs` take `overflowMenu`. The button says
  `TabsOverflowMenuBehavior.label`, "All tabs".
- An autocomplete for search boxes, `SearchAutocomplete` (#165). Its value is the text typed, a
  `String` that the form sends, and the suggestions only complete it. Up and Down put the label of
  the suggestion they reach into the field, and Escape brings back the text typed. Enter sends
  the form by its default button, unless Up or Down reached a suggestion: Enter then chooses it,
  putting its label into the field. Its rows take the template, the marks of the match and the
  actions of the other autocompletes, such as an (i) whose tooltip F1 toggles.
- What follows the choice of a suggestion, in any autocomplete, is plugged in by behaviors
  (#165). Every choice fires `AbstractAutocomplete.CHOOSE_EVENT` on the hidden input, after
  `change`. `SubmitOnChooseBehavior` then sends the form as Enter does, and
  `AjaxChooseBehavior#onChoose(target, value)` gets the value chosen via Ajax, once the model is
  updated. The core's autocomplete takes `freeText` and `onChoose`, and `submitForm(element)`
  sends a form as Enter does. The `Autocomplete` of React and Svelte takes `freeText`, `text`
  (`bind:text` in Svelte), `onTextChange` and `onChoose`.
- A table whose columns stretch to the width of its parent (`ResizableColumnsBehavior.Mode.STRETCH`
  with `setAdjustToParentWidth(true)`) is as wide as its parent when it has borders of its own
  (#170). Its left and right borders, its padding and its border spacing came on top of the
  columns, so the table was wider than its parent by them, and a parent with `overflow: auto`
  showed a horizontal scroll bar. They now come off the width the columns share, measured as
  browsers lay the table out: with collapsed borders, the halves of the outer borders. A table
  with separated borders keeps the browsers' border spacing of 2 pixels unless its style says
  otherwise, so its columns get a few pixels narrower.

## 11.0.0-RC7 (2026-11-20)

What 11.0.0-RC6 has, and:

- An Office document (DOCX, XLSX, PPTX) whose first entries, longer than the 4 KB the format is
  told by, say nothing of its kind is no longer taken for a ZIP when attached to a text (#124):
  the names of its other entries tell it, read from the whole file without unpacking anything.
  A format says its head leaves it open (`IUploadFileFormat#mayMatch(byte[])`), and the whole
  file then decides (`matches(InputStream)`), which
  `IUploadFileFormat.detect(head, name, formats, opener)` reads.
- The files attached to a text have a deletion mode of their own,
  `RichTextEditor#setAttachmentDeletion(RichTextImageDeletion)` (#124): the images deleted at once
  and the files once the text is saved, for example, or the other way round. Unless set, the
  files follow the images' mode, as before.
- An editor keeping the images of the site alone (`setImagesFromSiteOnly(true)`) takes the
  addresses below the base address of an upload resource of the application,
  `RichTextFiles#setBaseUrl`, on a domain of its own, as the site's own (#124): the images
  uploaded there are no longer refused, nor taken out by the cleaning of HTML, Markdown and
  Tiptap's JSON. `RichTextFiles.isOwnUrl(url)` tells.
- A Markdown text read again knows its files attached (#124): Markdown keeps a file as a plain
  link, `[report.pdf](url)`, which came back as a link, so that a file taken out of it was never
  told of in `onAttachmentsRemoved` nor deleted. The editor gives the browser the links whose
  addresses are those of files, `attachmentUrls`: those of the resource of the uploads
  (`RichTextFiles#isFileUrl`), those the store says it keeps
  (`IRichTextAttachmentStore#isStored(url)`, none by default) and those uploaded since the last
  save. A link to one of them, a text of its own, comes back as a file, its size unknown. The
  editors of React and Svelte take `attachmentUrls` too, a list or a test of an address.
- The uploads of the rich text editors are those of `AbstractRichTextEditor`, which
  `RichTextEditor` and `CKEditor` share (#123): the stores of the images and of the files
  attached, their limits, the dialog, the scaling, the permanent images, the resource of the
  uploads (`setUploadResource(RichTextFiles)`), the scanner, and the deletion of the images and
  the files the user took out of the text (`setImageDeletion`, `setAttachmentDeletion`,
  `deleteRemovedImages()`, `onImagesRemoved`, `deleteImages`, `RichTextImagesRemovedEvent`...).
  `CKEditor` has every method `RichTextEditor` has for them, and both have
  `getImageUploadBehavior()` and `getAttachmentUploadBehavior()`.
- CKEditor tells the server of the images taken out of the text, which its store deletes, at once
  or once the text is saved, as the Tiptap editor does (#123): by a key, a cut, the page's code or
  the new tool `images`, "Images in the text", a drop-down listing them, each selected by a click
  and taken out by its button. `onImagesRemoved`, `deleteImages(Set)`, `setImageDeletion` and
  `RichTextImagesRemovedEvent` hear of them; the core's CKEditor takes `onImagesRemoved` and fires
  the built-in event `images-removed`.
- CKEditor checks the images it is given before it uploads them, as the Tiptap editor does
  (#123): how many one choice, drop or paste takes (`setImageMaxCount`), the others left out with
  a message, and the pictures larger than the limit scaled down in the browser when the user ticks
  them in a dialog (`setImageScaling`). An image refused gets no placeholder in the text.
- CKEditor tells why it leaves out a file of another type chosen in its dialog of files, through
  "All files" (#123), which it dropped without a word: in the line above the text, with the rest
  of the files chosen.
- CKEditor uploads its images in the dialog of the uploads, `setImageUploadDialog(true)` (#123):
  the tool `uploadImages`, "Upload images…", in place of CKEditor's own button, opens the list of
  the files of one choice or drop with the progress of each, which the user takes out before they
  go into the text.
- Permanent images in CKEditor, `setPermanentImages(true)` (#123): the user ticks "Store
  permanently" in the lines of the dialog of the uploads, which the tool `uploadImages` opens,
  and inserts the images kept by the tool `storedImage`, "Insert image from store", a drop-down
  with the combobox finding them by their names.
- CKEditor uploads to the resource of the uploads of the application,
  `setUploadResource(RichTextFiles)` (#123), as the Tiptap editor does, with the same rules.
- Files attached in CKEditor, PDFs or spreadsheets (#123): the feature `CKEditorFeature.ATTACHMENT`,
  an inline widget of the editor's own written as the Tiptap editor writes them, a link of the class
  of its kind with its size, and a plain link in Markdown, read again as a file (`attachmentUrls`);
  the tools `attachment`, "Attach a file", and `attachments`, "Files of the text"; files dropped or
  pasted that are no images; `setAttachmentStore`, the limits, the dialog and the scanner; deleted
  as the images, `RichTextAttachmentsRemovedEvent`. `CKEditorPolicy` keeps them.
- The React and Svelte CKEditor take the props of the uploads of their RichTextEditor:
  `uploadScaling`, `uploadMaxCount`, `uploadDialog`, `onStorePermanently`, `onFindImages`,
  `onImagesRemoved`, `onAttach`, `attachTypes`, `attachMaxSize`, `attachMaxCount`, `attachDialog`,
  `attachmentUrls` and `onAttachmentsRemoved` (#123), the Svelte ones in lower case.
- The Font Awesome Free web jar, `org.webjars.npm:fortawesome__fontawesome-free`, comes with the
  components (#146): the POM declares it for the run time instead of the tests alone, so an
  application no longer fails with «SvgIcon needs the Font Awesome Free web jar» as a collapsible
  panel, an `AjaxActionButton` with an icon or a data table's toolbar renders. The README tells
  what comes with the components and what is optional.
- The JSON components work with Jackson 2 as well as Jackson 3 (#147): `Jackson2JsonSerializer`
  writes with `com.fasterxml.jackson.core:jackson-databind`, an optional dependency as Jackson 3
  is, registering the modules it finds and writing dates as text, as Jackson 3 does. A
  `JsonBasedDynamicDataTable`, an autocomplete, a `JsonBasedTree`, a `JsonBasedInfiniteList`, a
  `JsonRowsResource` and the `IWebSocketLightWeightMessage`s given no serializer of their own
  take the application's default, `JsonSerializers.getDefault()`, instead of Jackson 3 always:
  the one set once by `JsonSerializers.setDefault(application, serializer)`, or else Jackson 3
  when the application has it, or else Jackson 2. With neither, the first JSON written fails
  telling what is missing. The autocompletes have a `getJsonSerializer()`.
- A `CollapsiblePanel` remembering its state (`setRememberExpanded(true)`) reports a toggle only
  when the user expands or collapses it (#148). The browser fires `toggle` also as it inserts a
  `<details open>`, so every panel rendered expanded sent a request as the page loaded and each
  time Ajax rendered it again, and an `onToggle` rendering the panels again never stopped. The
  `<details>` now carries the state the server knows, `data-antilia-expanded`, and the request
  leaves only for another one; the server hands `onToggle` only a change.
- The OWASP Java HTML Sanitizer is an optional dependency (#149): only the rich text editors,
  CKEditor and their views clean HTML with it, so an application without them no longer gets
  it. One with them adds `com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer`;
  without it, `RichTextEditor`, `CKEditor`, `RichTextView` and `CKEditorView` fail as they are
  added to a page, telling what to add, rather than when the user saves the text
  (`OwaspHtmlSanitizer`). A `CKEditorView` makes its default sanitizer, `CKEditorPolicy.ALL`,
  only when it first cleans.
- The autocompletes mark in each suggestion what the user typed (#150):
  `setHighlightMatch(true)`, or `highlightMatch` in React, Svelte and the core, has
  `{{@labelMatch}}`, the label escaped, put each part matching a word typed in a
  `<mark class="antilia-autocomplete-match">`, regardless of case and accents ("pub" in
  "Published", "jose" in "José"), which the theme colors. The row is `{{@labelMatch}}` then
  unless a template is set (`AbstractAutocomplete.MATCH_TEMPLATE`); without the option,
  `{{@labelMatch}}` is the label escaped. The built-in template engine writes a value having a
  `toHTML()`, as `TemplateMarkup` and Handlebars' `SafeString`, as markup by `{{ }}` too, as
  Handlebars does. The demo's countries mark what is typed, in Wicket, React and Svelte.
- The components have the look of daisyUI 5, the components of Tailwind CSS (#34): `Look.DAISYUI` in
  Wicket and `DAISYUI_LOOK` in the core, React and Svelte (`<LookProvider look="daisyui">`,
  `setLook('daisyui')`) give the parts daisyUI's classes on top of their own:
  `btn btn-primary btn-sm` for a button, `modal-box` and `modal-action` for a dialog, `table`,
  `select`, `input`, `checkbox`, `alert alert-soft`, `card`, `tabs tabs-lift`, `menu` and `join`.
  The page brings daisyUI's style sheet, its prebuilt `daisyui.css` for one, which needs no build of
  Tailwind, and no script. `antilia-look-daisyui.css` (`Look.DAISYUI_CSS`), which the look renders,
  gives the components daisyUI's corners and shadows, draws with daisyUI's custom properties the
  parts daisyUI has no class for, such as the options of a drop-down and the selected tab, and gives
  daisyUI the colors of any theme of the components but the Bootstrap ones, so the page's own
  daisyUI markup matches. A look can be made of daisyUI's and another, as
  `Look.DAISYUI.with(LookAspect.COLOR, Look.ANTILIA)`. Bootstrap and daisyUI name their components
  alike, `btn`, `table` or `card`, so a page has the style sheet of one of them only.
- The files attached to a text come with a store of files (#145): an editor without one, neither
  its own (`setAttachmentStore`) nor that of the resource of the uploads (`setUploadResource`),
  no longer keeps the links of files as files, with their class `antilia-attachment` and their
  `data-size`, and no longer sends the browser the feature `attachment`, which loaded the code of
  the uploads, also with `RichTextFeature.IMAGE` taken away. `RichTextFeature.ATTACHMENT` and
  `CKEditorFeature.ATTACHMENT` are no longer among the features by default
  (`RichTextFeature.defaults`, `CKEditorFeature.defaults`): a store brings them, whether the
  features changed before or after, unless `removeFeature` takes them away or a list set by
  `setFeatures` leaves them out; `addFeature` keeps them without a store, the links kept and
  nothing uploaded. The editors of React, Svelte and the core have them with `onAttach` alone,
  unless given the features.
- A CKEditor no longer takes the error of another CKEditor of the page as its own (#144), which it
  told of, to `onError`, by the event `antilia-ck-editor:error` and to the server
  (`CKEditorErrorEvent`), and started again after, losing its selection: CKEditor 49 gives an error
  as one of every editor sharing any object with the one it came from, and two editors with lists
  share a constant of CKEditor's own. An editor takes an error as its own when it came from its
  CKEditor, or from a command or a plugin of it, or else from an object sharing with it one that
  no other CKEditor of the page reaches.

**Upgrading:**

- The methods of the uploads keep their names and their parameters on `RichTextEditor`, but are
  declared by `AbstractRichTextEditor` now: an application compiled against 11.0.0-RC6 is compiled
  again, the setters returning the editor's type through its generic parameter.
- `RichTextImagesRemovedEvent#getEditor()` and `RichTextAttachmentsRemovedEvent#getEditor()`
  answer an `AbstractRichTextEditor<?>`, `RichTextEditor` or `CKEditor`: cast it where the
  `RichTextEditor` itself is needed.
- `CKEditor#markSaved(target)` deletes, by the store, the images uploaded since the text was last
  saved that it no longer holds, as `RichTextEditor`'s does: a page keeping them overrides
  `deleteImages(Set)`.
- CKEditor's default toolbar has the tools of the uploads: `images` while the editor uploads
  images, `uploadImages` with the dialog or permanent images, `storedImage` with permanent images,
  `attachment` and `attachments` with a store of files. A toolbar of the page's own
  (`setToolbar`) is unchanged, and may name them.
- `CKEditorFeature.ATTACHMENT` is among CKEditor's features, with a store of files (#145): the
  links of the class `antilia-attachment` are files attached, widgets taken out whole, and the
  default cleaning, `CKEditorPolicy` of the features, keeps their class, their `data-size` and
  their `target`. A page setting the features keeps its own.
- CKEditor renders `RichTextEditor.CSS` and the style sheets of the buttons and the scroll bars,
  for the files attached, the lists and the dialogs of the uploads, and `Modal.CSS` with a dialog;
  `CKEditorView` renders `RichTextEditor.CSS` too. A page with CKEditor of React or Svelte loads
  `rich-text-editor.css` beside `ck-editor.css`.
- CKEditor gives its command `uploadImage` the images it checked, a moment after: a page executing
  the command itself gets the checks too.
- `CKEditor.texts(component)` has the texts of the uploads, those of `RichTextEditor` of the same
  names.
- An application that added the Font Awesome web jar itself for the icons may drop it (#146).
- An application with a rich text editor, CKEditor or their views adds the OWASP Java HTML
  Sanitizer, `com.googlecode.owasp-java-html-sanitizer:owasp-java-html-sanitizer` (20261011.1),
  which no longer comes with the components (#149).
- An editor without a store of files cleans the links of files into plain links, their class
  `antilia-attachment` and their `data-size` dropped (#145): an application keeping the files of
  its texts without a store adds `addFeature(RichTextFeature.ATTACHMENT)`, and one that took the
  feature away to keep files out may leave that. The default cleaning of `RichTextEditor`, the
  policy of `RichTextFeature.defaults`, is no longer `RichTextPolicy.ALL`, nor that of `CKEditor`
  `CKEditorPolicy.ALL`. In React, Svelte and the core, an editor given neither `onAttach` nor its
  features has no files attached.
- A `LookChoice` made without a list of looks offers every `Look`, daisyUI's now too, whose style
  sheet the page may lack: give it the looks to offer, as
  `new LookChoice(id, model, List.of(Look.ANTILIA, Look.BOOTSTRAP))`.

## 11.0.0-RC6 (2026-11-19)

What 11.0.0-RC5 has, and:

- The requests reporting in the background, while the user goes on, leave Wicket's page veil,
  `PageVeilBehavior`, alone: they carry `PageVeilBehavior.NO_VEIL_PARAMETER`, `wicket_nb` (#139).
  So do those telling where the user moved the divider of a `SplitPanel`, the windows' states
  and the taskbar of a `Desktop`, the size at the end of a `ResizableBehavior`'s resize, the
  toggle a `CollapsiblePanel` remembers and the widths of `ResizableColumnsBehavior`, and the
  events of the rich text editors, CKEditor and the code editor named as the user types, moves
  the cursor, scrolls or resizes: input, select, scroll and resize, the four `SendStateEvent`s
  they listen to by default and the page's own events of these names alike. The editors decide by
  the event's name, `isVeiled(event)`, which an editor overrides to decide otherwise, as does a
  `ClientEventsBehavior`; `RichTextEditorEvents#isBackground()` and
  `CodeEditorEvent#isBackground()` tell the four names. The blur of the editors stays veiled, as
  do their other events, the buttons, opening and taking away a desktop window, a tab chosen, a
  dialog's close and the tables' actions.
- `FilterBehavior` leaves the page veil alone as the user types (#138), and
  `setVeilPage(true)` veils it again. `veil(Component...)` raises the local veils of what the
  filter fills, a list or the buttons acting on its rows, as its request leaves, and lowers them
  once it is done: a component without a `LocalVeilBehavior` gets one, and one holding the field
  itself is refused, its veil covering the field. The rows of a data table, the `<tbody>`, have a
  local veil of their own (`newRowsVeilBehavior()`), which a filter in a toolbar of the table
  raises by `veil(table.getRowsBody())`, `getRowsBody()` public now: the rows are veiled while the
  filter's request runs, the toolbar and its field not. The demo's table filters do. Both are in
  10.11.0-RC11 too.
- The button of a single drop-down ends a choice too long for it in «…» instead of cutting it
  off in the middle of a letter; its `title` still has the whole text (#137).
- A veil over a page while it loads, until its scripts have run, so that no click reaches a
  component whose script has not run yet, an Ajax link without its handler or a drop-down not
  built (#140): `PageLoadingVeilBehavior`, on the component of the page's `<body>` or `<html>`.
  The tag has the class `antilia-page-loading` from the first paint, and a style sheet the
  browser loads before it paints draws a transparent veil over the window, with the wait cursor,
  and a spinner once the page takes longer than 300 milliseconds, as Wicket's Ajax veil. Its
  script, loaded deferred, takes the class away once Wicket's domready handlers, which initialize
  the components, have run. A script that failed leaves the page veiled for 10 seconds at most,
  and a browser without scripts has no veil. All of it holds under the strict Content Security
  Policy, by CSS alone, without inline script or style; `--antilia-page-loading-delay` and
  `--antilia-page-loading-timeout` change the times. The content is not made `inert`: only a
  script could take that away again, and it would keep the focus from the page while it loads.
  It is in 10.11.0-RC11 too.
- Wicket's veil, `PageVeilBehavior` and `LocalVeilBehavior`, with three gaps closed by an add-on
  to its script, `antilia-veil-gaps.js` (`VeilGaps`), which the library's `Initializer` renders
  wherever a page has Wicket's veil (#141). Enter and Space are dropped under a veil, but where
  they type, so a key pressed twice on a button no longer sends two requests. A request is veiled
  from `/ajax/call/init` on, as Wicket's Ajax queues it behind another one, not only once it is
  sent, so a second click on a button waiting its turn behind a request the veil leaves alone
  falls on the veil; the veil comes down for the requests that never run: throttled and replaced,
  dropped by their channel, stopped by their precondition. And the click of a button whose
  release a veil caught, the veil of a field's change having come up between the press and the
  release, is given back once the veil is down. `VeilGaps.setEnabled(application, false)` leaves
  Wicket's veil as it is.
- Forms processed once however many times the browser sends them (#143): a
  `DoubleSubmitBulletsProofForm`, or a `FormVersionBehavior` on any form, the wizard's too, gives
  the form a version, kept in the session and written on its tag, which a submit carries as it
  was at the click: taken at `/ajax/call/init` for an Ajax submit, in a hidden input for a normal
  one. A second submit from one version is refused with an error,
  `FormVersionBehavior.alreadySent`, in English, Spanish, German and French; a submit without a
  version, from a page whose script did not load, is taken.

**Upgrading:**

- On a page with `PageVeilBehavior`, the requests listed above no longer veil the page: the user
  goes on dragging, typing and clicking while they run. A filter is veiled again by
  `setVeilPage(true)`, an editor's event by overriding the editor's `isVeiled(event)`; those of
  `SplitPanel`, `Desktop`, `ResizableBehavior` and `CollapsiblePanel` have no switch.
- The events of input, selection, scrolling and resizing a page gives an editor carry
  `wicket_nb` too, the editor deciding by their name: a page that marked them may stop. Those of
  the other names, the focus or Ctrl+S, are veiled unless the page marks them, as before.
- A row action, or a row's check box, veils the rows of a data table alone, their own veil being
  the nearest, no longer the whole table; the toolbars' actions still veil the table.
  `newRowsVeilBehavior()` returning `null` veils the rows with the table again.
- On a page with Wicket's veil, a request waiting its turn veils the page with a transparent
  `.antilia-veil-guard` and the wait cursor, until Wicket's veil comes with its spinner as it is
  sent; a local veil goes up, spinner and all, from the click. Enter and Space under a veil are
  dropped, but in text fields, text areas and editable content.

## 11.0.0-RC5 (2026-11-17)

What 11.0.0-RC4 has, and:

- Drop-downs open their list above any box that would cut it, such as the body of a dialog that
  scrolls: in the top layer where the browser has popovers, fixed to the window otherwise,
  under the button and at least as wide as it, upwards when there is more room above, and
  shortened when there is room on neither side (#134). The list follows the button as the page
  or a box around it scrolls. Long options wrap instead of ending in «…», the list being up to
  32em wide and never wider than the window, and a single drop-down's button has its choice's
  whole text as its `title`. A select's `<optgroup>`s are drawn as labelled groups, hidden when
  the filter leaves none of their options: `Dropdown#setGroup(function)` or an overridden
  `getGroup(choice)` in Wicket, an option's `group` in React and Svelte, and the look parts
  `dropdown-group`, `dropdown-group-label` and `dropdown-group-list`. They are in 10.11.0-RC11
  too.

**Upgrading:**

- The open list of a drop-down, `.antilia-dropdown-menu`, is no longer placed by CSS inside the
  drop-down's wrapper but fixed to the window by the script, in the top layer: CSS of an
  application's own that placed it, or that put it above the button through
  `.antilia-dropdown-up > .antilia-dropdown-menu`, no longer counts.
- Long options wrap onto more lines instead of being cut with an ellipsis.

## 11.0.0-RC4 (2026-11-17)

The components of 10.11.0-RC10 on Wicket 11.0.0.

**Upgrading:** as for 10.11.0-RC10.

## 10.11.0-RC10 (2026-11-17)

- The rich text editors upload to a resource of the library, mounted once by the application
  and not tied to a page: `RichTextFiles.mount(application, path, store)`, and
  `RichTextEditor#setUploadResource(files)` (#97). It checks the uploads as the editor's own
  behavior does, has the store keep them and serves them by name, through
  `IRichTextImageStore#open(name)`: with the media type their bytes tell, `nosniff` and
  `Content-Security-Policy: sandbox`, inline only for the formats a browser may open and as
  attachments otherwise. It refuses uploads from other sites; `setReadCheck`, `setUploadCheck`
  and `setBaseUrl` let the application decide who sees and sends what, and where the files are
  served from.
- The rich text editors attach files that are no images, PDFs, Office documents, OpenDocuments,
  ZIPs and texts, each a link in the text with its name and size (#99): `setAttachmentStore`,
  `setAttachmentFormats`, `setAttachmentMaxSize`, `setAttachmentMaxCount`, the tools "Attach a
  file" and "Files of the text", and `RichTextAttachmentsRemovedEvent` for the files taken out.
  `IUploadFileFormat` and `UploadFileFormat` tell a format by the bytes of the file;
  `IUploadScanner` (`setUploadScanner`) accepts, refuses or cleans every upload, images too,
  before the store keeps it. In Wicket, React and Svelte.
- CKEditor hears of the errors escaping it after it started, tells them to the page
  (`onError(error, failure)`, the event `antilia-ck-editor:error`) and to the server
  (`CKEditorErrorEvent`), and starts again from its last text as the Watchdog did before CKEditor
  49, a limited number of times: `CKEditor#setRecovery(CKEditorRecovery)`, null for never
  (#80).
- CKEditor uploads the images the user chooses, pastes or drops, the Tiptap editor's way, with
  its checks, its messages and the progress of each upload: `CKEditor#setImageStore` and the
  limits of its images; `onUpload` in React, `onupload` in Svelte (#79).
- Data tables keep the rows per page and the sort the user chose in their `IColumnStateStore`,
  with the columns: `ColumnState#getItemsPerPage`, `getSortProperty` and `isSortAscending`
  (#127). A table reads its state once, when it is first rendered instead of when it is
  initialized, so a store set after adding the table counts; `loadColumnState()` reads it again.
- The themes color the page around the components too: each sets `--antilia-theme-page`,
  `-nav`, `-primary-soft`, `-primary-text`, `-muted`, `-accent-hover`, `-shadow` and `-focus`,
  and the red, green and blue of its colors, `--antilia-theme-*-rgb` (#122). The Bootstrap look
  gives these to Bootstrap's `--bs-*-rgb`, so that Bootstrap's links and its `.text-*` and
  `.bg-*` utilities take the theme's colors; the theme editor edits the new colors.
- The title bar of the dialogs and the wizards is a little taller in the components' own look
  (#128).
- Data tables export to Excel beside CSV: `XlsxExportToolbarAction` writes an `.xlsx` of its
  own, without Apache POI, its cells typed, the header bold, frozen and filtered, and the rows as
  they are read (#126).
- Progress bars can be still, for a bar that shows a figure rather than something under way:
  `ProgressBar#setStill`, `ProgressBarColumn#setStill`, `BeanProgressBarColumn#setStill`,
  `ProgressBar.markup(value, still)` and the prop `still` of the React and Svelte bars draw the
  filled part solid at any percentage, neither striped nor moving (#133). The default stays
  striped and moving, and an indeterminate bar moves still or not.
- A request of an editor's events no longer reaches a component the server took away, which
  answered with a `ComponentNotFoundException` and the internal error page: a tab the user
  closes leaves the page with its panel, as a desktop window disposed does, by
  `Wicket.DOM.remove`; the events of an element Wicket's Ajax removes are taken off, those
  waiting dropped; and `RemovedComponentEventListener`, which the library adds to each
  application, answers a client event of a component gone with an empty Ajax response (#125).
- This file (#109).

**Upgrading:**

- A class of an application's own extending `AbstractRichTextEditor` implements its image
  methods, now abstract there: `getImageStore`, `setImageStore`, `getImageMaxSize`,
  `setImageMaxSize`, `getImageTypes`, `setImageTypes`, `getImageMaxDimensions`,
  `setImageMaxDimensions` and `isImageUploading`. `RichTextEditor` and `CKEditor` have them.
- A file that is no image, dropped or pasted into a rich text editor taking attachments, is
  attached instead of refused.
- CKEditor's `onError` hears of the errors after the start too, not only of a failed start, with
  a second argument telling what the editor does about it.
- While CKEditor uploads an image it shows it as a `data:` address: a page uploading with it
  allows `img-src data:` in its Content Security Policy.
- A table calls `onColumnsChanged` also when the user chooses the rows per page or sorts the
  rows. A column state store of an application's own that writes a `ColumnState` field by field
  writes the three new values too, or the rows per page and the sort are lost with the table, as
  before.
- A theme of an application's own sets the new properties too, the `-rgb` ones above all, if it
  is used with the Bootstrap look: without them Bootstrap's links, its `.text-*` and `.bg-*`
  utilities and its muted text inside the theme lose their colors. The theme editor writes them
  in the CSS it gives.
- A tab the user closes is taken out of the page in the browser, its panel with it, instead of
  staying there hidden; it and a desktop window disposed go by `Wicket.DOM.remove`, so the
  scripts in them hear of it on `/dom/node/removing`.
- A `ComponentNotFoundException` of a client event's request, one carrying `antilia-event`, no
  longer reaches the application's exception mapper: the library answers it with an empty Ajax
  response.

## 11.0.0-RC2 and 11.0.0-RC3 (2026-11-13)

The components of 10.11.0-RC9 on Wicket 11.0.0. 11.0.0-RC3 is tagged on the same commit as
11.0.0-RC2.

**Upgrading:** as for 10.11.0-RC9.

## 11.0.0-RC1 (2026-11-13)

The first release candidate built from `master`: the components of 10.11.0-RC8 on Wicket 11.0.0
from Maven Central, but the footer row of the data tables (#116), which came with 11.0.0-RC2.

**Upgrading** from 10.11.0-RC8: the dependency on Wicket 11.0.0 instead of 10.11.0. The page
veil is Wicket's `org.apache.wicket.extensions.ajax.veil.PageVeilBehavior` instead of
`com.antiliacode.widgets.veil.PageVeilBehavior`, which only `line-10.x` has.

## 10.11.0-RC9 (2026-11-13)

- Data tables: a column of checkboxes bound to a boolean of the row and changed by Ajax,
  `BeanCheckBoxColumn` and `CheckBoxColumn` (#117); row actions as words, `TextRowAction`, and a
  cell's value as the link of a row action, `BeanActionLinkColumn` and `ActionLinkColumn` (#119);
  a progress bar column, `BeanProgressBarColumn` (#118); a sortable provider of rows in memory,
  `ListDynamicDataProvider` (#120); the CSV export may end with the footer,
  `CsvExportToolbarAction#setExportFooter(true)` (#116).
- The components speak French (#121).

**Upgrading:** nothing to change.

## 10.11.0-RC8 (2026-11-13)

- Each client event going to the server has a Wicket Ajax behavior of its own, with its own URL
  and Ajax attributes, so that one event can veil the page and another not, of one name too
  (#109).
- Data tables: a footer row for totals, `IFooterColumn` and `IFooterDataProvider` (#116); row
  actions only on the rows they apply to, `IAjaxActionColumnContributor#isVisible(row)`, and
  shown disabled with the reason on the others, `isEnabled(row)` and `getDisabledReason(row)`
  (#111).

**Upgrading:**

- The browser no longer sends `antilia-event-index`, and `ClientEventsBehavior.INDEX_PARAMETER`
  is gone. `antilia-event`, the name of the event, still goes, for veils and logs; the server no
  longer reads it.
- An event added to a `ClientEventsBehavior`, or to an editor, after the component was configured
  is an `IllegalStateException`: add the events while building the component. `getEvents()`
  gives the same instances each time.
- A row action left out of a row is removed from the row instead of hidden by a class: the class
  `ant-data-table-action-hidden` and `HIDDEN_ACTION_CSS_CLASS` are gone,
  `DISABLED_ACTION_CSS_CLASS` is new. `UpdateRowMessageType.newMessage` takes the disabled
  actions as a fifth argument, and `renderRow` of the core, React and Svelte tables takes the
  hidden and the disabled actions as one object, `DataTableRowActions`.

## 10.11.0-RC7 (2026-11-12)

- Pluggable editor events: the rich text editor, CKEditor and the code editor send their state
  by events the page chooses, each with its own handler, and a delay for those going to the
  server (#108). `removeEvents(INPUT, SELECT, SCROLL)` sends the state on blur and as the page
  goes only, and a state not sent yet goes with the page's next Ajax request.
- The events going to the server are round trips of Wicket's Ajax with attributes of their own
  (#108). `ClientEventsBehavior#updateAjaxAttributes`, the editors'
  `updateEventAjaxAttributes`, and the event's own `updateAjaxAttributes`, `setExtraParameter`,
  `addDynamicExtraParameter` and `addAjaxCallListener` change them; extra parameters go in `ep`,
  so that `PageVeilBehavior.noVeil(attributes)` leaves a request alone.
- The request telling the server of the images taken out of a text goes with attributes the
  server renders too, `RichTextEditor#updateImagesRemovalAjaxAttributes`, and on Wicket 11 so do
  those of the upload field to its callback, `UploadToResourceField#updateCallbackAjaxAttributes`
  (#110).

**Upgrading:** the requests of the editors carry other parameters, which a page reading them
by name, or matching them in a `/ajax/call/before` subscriber, has to follow:

| Before (RC6) | Now |
| --- | --- |
| the editor sent its state by a request of its own, as `state` | each event going to the server carries it as `antilia-state` (JSON), with `antilia-text-changed` telling whether the text changed since it was last sent |
| | the page's other Ajax requests carry a state not sent yet as `antilia-pending:<markup id of the editor>` |
| the events went by the Ajax event `antilia-client-events:ajax` | each event goes with the attributes Wicket renders for it, `antilia-client-events:ajax` is gone: change them by the hooks above instead of matching a name |
| `antilia-event`, `antilia-event-index`, `antilia-event-values` | unchanged (`antilia-event-index` went in RC8) |

- The handlers of the events in the browser take `(event, component, options, send)` instead of
  `(event, component, send, options)`: a page function of its own has to swap its last two
  parameters. `onEvent` and `onError` no longer get the name of the event, which the event
  knows.
- `setSendToServer` and `CodeEditorEventBehavior` are gone: the state goes by `SendStateEvent`s,
  on input, select, scroll and resize 400 ms after the user paused and on blur and leave at
  once, by default; take some away with `removeEvents`, or stop one with
  `setEvent(ClientEvent.nothing(BLUR))`.
- `IAjaxEvent.getExtraParameters` is gone: use `setExtraParameter` or `addDynamicExtraParameter`
  of `AbstractAjaxRoundTripEvent`. `SEND_HANDLER` and `SEND_STATE_HANDLER` moved from
  `IClientEvent` to `IAjaxRoundTripEvent`.
- React and Svelte editors take `events` instead of `stateDelay`.
- For scripts of an application's own on the editors' scripts: the rich text editor takes
  `imagesAjax`, the rendered attributes, instead of `imagesUrl`, and `sendState()` of
  `send-state.ts` is gone (`roundTrip` instead).

## 10.11.0-RC6 (2026-11-11)

- A wizard: typed steps known only as the user goes, each with its title, body and buttons,
  moved through via Ajax (#101), and a wizard in a dialog, `ModalWizard` (#103).
- The code editor may save its text as the user leaves it, shows the errors of its validators in
  its text (`JsonValidator` telling where JSON is not well formed), scrolls with the scroll bars
  of the components and takes a model telling whether it is read only.
- The rich text editors may store uploaded images permanently and insert them from the store,
  show the progress of an upload and cancel it, and scroll with the scroll bars of the
  components, in Wicket, React and Svelte (#98, #97).

**Upgrading:** nothing to change. The text of the editors scrolls with the library's scroll bar
instead of the browser's.

## 10.11.0-RC5 (2026-10-30)

- The rich text editors upload several images at once, may limit their pixels and scale them
  down, list the images of the text and delete those taken out of it (#96); may keep the images
  of the site alone (#86); tell what their cleaning removed, of a paste and of the text on the
  server, and can reject such a text (#88).
- The throttle makes an Ajax request wait before Wicket locks its page, and slows down at most
  two requests of a session at once (#86).
- A security review (#86) hardened the components and the demo.

**Upgrading:**

- Click-to-copy copies only for the elements a `ClipboardCopyBehavior` attached:
  `antilia-clipboard.js` no longer installs itself on the document, so `data-antilia-copy` on an
  element alone does nothing. Attach the element, or a container with
  `ClipboardCopyBehavior.within()`; React and Svelte pages whose markup is all their own may call
  `Clipboard.install()`.
- Svelte's `Menu` and `Breadcrumb` write the icon of an item as text or render it as a snippet;
  markup goes in `iconMarkup`, which React's `MenuItem` and `BreadcrumbItem` take too.
- `JsonRowsResource` takes rows to create or change only as `application/json` (415 otherwise),
  and asks `isAllowed(attributes, method)` first (403 when false).
- The CSV export puts an apostrophe before a field a spreadsheet could read as a formula, unless
  told not to.
- The rich text editors clean Markdown and Tiptap's JSON too, by `RichTextMarkdownSanitizer` and
  `RichTextJsonSanitizer` (`setMarkdownSanitizer`, `setJsonSanitizer`): links and images to
  addresses `RichTextPolicy.isSafeUrl` refuses no longer reach the model.

## 10.11.0-RC4 (2026-10-29)

- The rich text editors raise and lower text, superscript and subscript, in the Tiptap editor and
  CKEditor (#85).

**Upgrading:** nothing to change.

## 10.11.0-RC3 (2026-10-28)

10.11.0-RC2 was released the same day without a tag in the repository; what it holds is listed
here with RC3.

- CKEditor 5 is a second rich text editor, with the Wicket contract of the Tiptap one, while the
  application brings CKEditor and its license (`CKEditorLibrary`).
- The rich text editors listen to any number of events of any names, in the browser or on the
  server, with the form or without (`IClientEvent`, `IAjaxEvent`, `IAjaxSubmitEvent`,
  `ClientEventsBehavior`); fire types of events a page or a library registers (#82); check the
  spelling, have a proofreader underline mistakes and offer mentions and completions (#83); take
  palettes, features and tools a page plugs in (#81); pick colors from a grid of squares (#84).
- Breadcrumbs (#76); filters above the grids wait 150 ms for the typing to pause (#77); on a
  phone the tables scroll sideways in their own box (#55).

**Upgrading:**

- `Tabs` is `TabbedPanel`, its markup and texts too: an application overriding `Tabs.close`
  renames its keys to `TabbedPanel.close`, `TabbedPanel.modified` and the others. `TabsDesign`
  and `TabsOrientation` keep their names.
- `RichTextImageStore` is `IRichTextImageStore`, and `RichTextSanitizer` is
  `IRichTextSanitizer`.
- `RichTextEditorEvent` and `RichTextEditorEventBehavior` are gone: the editors take events by
  `addEvent`, their names in `RichTextEditorEvents`; `RichTextEditorResizeEvent` and
  `RichTextEditorChangeEvent` hear of the size and of the text.
- The editors are attached to a `<textarea>` only.

## 10.11.0-RC1 (2026-10-27)

The first release candidate of the components on Wicket 10.11.0 (#74).
