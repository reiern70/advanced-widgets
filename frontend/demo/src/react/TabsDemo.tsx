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

import { useRef, useState } from 'react';

import { Button, Dropdown, Modal, Popover, Tab, Tabs, type TabsDesign,
	type TabsHandle } from '@antilia/react';

import { dropdownTexts, format } from '../data.js';
import { afterSelecting, ALERTS, documentsOf, DRAFTS, EXPORT, LETTER, LIVE, newDocument, NOTES,
	popoverOf, REPORT, sectionTitle, withAddedSection, type CreatedPanels, type Document,
	type GalleryConfig, type TabsConfig } from '../tabs.js';
import { Icon } from './DialogOptionsDemo.js';

/**
 * The Tabs demo in React: the tabs of the Wicket page, in its markup. The app keeps the documents:
 * a tab is marked while its text differs from the one saved, and closing it takes the document
 * away. Its action shows what the app knows of the document in a popover pointing at it.
 */
export function TabsDemo({ config }: { config: TabsConfig }) {
	const { texts, icons } = config;
	const [documents, setDocuments] = useState<Document[]>(() => documentsOf(config));
	const [selected, setSelected] = useState('welcome');
	const [untitled, setUntitled] = useState(0);
	const [message, setMessage] = useState(texts.start);
	const [vertical, setVertical] = useState(config.vertical);
	const [design, setDesign] = useState<TabsDesign>(config.design);
	const [section, setSection] = useState(config.sections[0]);
	const [sections, setSections] = useState(config.sections);
	const [alerts, setAlerts] = useState(0);
	const [report, setReport] = useState('summary');
	const [created, setCreated] = useState<CreatedPanels>({ panels: 0, report: 0, live: 0 });

	const update = (id: string, change: Partial<Document>) => setDocuments((all) =>
		all.map((document) => document.id === id ? { ...document, ...change } : document));

	return (
		<div className="tabs-demo">
			<Tabs design="pills" label={texts.cases}>
				<Tab id="documentsTitle" title={texts.documentsTitle} modified={false}>
					<section>
						<div className="tabs-demo__heading">
							<Button label={texts.newDocument} size="small" className="tabs-demo__new"
								onClick={() => {
									const document = newDocument(config, untitled + 1);
									setUntitled(untitled + 1);
									setDocuments([...documents, document]);
									setSelected(document.id);
									setMessage(format(texts.opened, document.name));
								}} />
						</div>
						<Tabs className="tabs-demo__documents" label={texts.documents} texts={config.tabs}
							selected={selected} onSelect={setSelected}
							onClose={(id) => {
								const closed = documents.find((document) => document.id === id);
								setDocuments(documents.filter((document) => document.id !== id));
								if (closed) {
									setMessage(format(texts.closed, closed.name));
								}
							}}>
							<Tab id="welcome" title={texts.welcome} icon={<Icon markup={icons.welcome} />}>
								<p className="tabs-demo__text">{texts.welcomeText}</p>
							</Tab>
							{documents.map((document) => (
								<Tab key={document.id} id={document.id} title={document.name} closable
									modified={document.text !== document.saved}
									icon={<Icon markup={icons.document} />}
									actions={<button type="button" title={texts.about} aria-label={texts.about}
										onClick={(event) => Popover.toggle(event.currentTarget,
											popoverOf(config, document))}>
										<Icon markup={icons.info} />
									</button>}>
									<form className="tabs-demo__document" onSubmit={(event) => {
										event.preventDefault();
										update(document.id, { saved: document.text });
										setMessage(format(texts.saved, document.name));
									}}>
										<textarea className="tabs-demo__editor" rows={6} aria-label={document.name}
											value={document.text}
											onChange={(event) => update(document.id, { text: event.currentTarget.value })} />
										<div><Button type="submit" label={texts.save} variant="primary" size="small" /></div>
									</form>
								</Tab>
							))}
						</Tabs>
						<p className="tabs-demo__status" role="status">{message}</p>
						<h4 className="tabs-demo__group">{texts.closingTitle}</h4>
						<Drafts config={config} />
					</section>
				</Tab>
				<Tab id="settingsTitle" title={texts.settingsTitle} modified={false}>
					<section>
						<div className="tabs-demo__heading">
							<Button label={texts.newAlert} size="small" className="tabs-demo__alert"
								onClick={() => setAlerts(alerts + 1)} />
							{!sections.includes(config.addedSection) &&
								<Button label={texts.addSection} size="small" className="tabs-demo__add"
									onClick={() => {
										setSections(withAddedSection(config, sections));
										setSection(config.addedSection);
									}} />}
						</div>
						<div className="tabs-demo__controls">
							<label className="tabs-demo__control">
								<input type="checkbox" checked={vertical}
									onChange={(event) => setVertical(event.currentTarget.checked)} />
								{' '}{texts.vertical}
							</label>
							<label className="tabs-demo__control">
								{texts.design}{' '}
								<Dropdown value={design} options={config.designs.map((each) =>
									({ value: each, label: texts['design.' + each.toUpperCase()] }))}
									onChange={(value) => setDesign(value as TabsDesign)}
									{...dropdownTexts(texts)} />
							</label>
						</div>
						<Tabs className="tabs-demo__settings" label={texts.settings} texts={config.tabs}
							orientation={vertical ? 'vertical' : 'horizontal'} design={design} selected={section}
							onSelect={(name) => {
								setSection(name);
								if (name === ALERTS) {
									setAlerts(0);
								}
							}}>
							{sections.map((name) => (
								<Tab key={name} id={name} title={sectionTitle(config, name, alerts)}>
									{texts[name + '.text']}
								</Tab>
							))}
						</Tabs>
						<p className="tabs-demo__status">{format(texts.selected, texts[section])}</p>
					</section>
				</Tab>
				<Tab id="lazyTitle" title={texts.lazyTitle} modified={false}>
					<section>
						<Tabs className="tabs-demo__reports" label={texts.reports} texts={config.tabs}
							selected={report} onSelect={(name) => {
								setReport(name);
								setCreated((before) => afterSelecting(before, name));
							}}>
							<Tab id="summary" title={texts.summary}>{texts['summary.text']}</Tab>
							<Tab id={REPORT} title={texts.report} lazy>
								{format(texts['report.text'], created.report)}
							</Tab>
							<Tab id={LIVE} title={texts.live}>
								{report === LIVE && format(texts['live.text'], created.live)}
							</Tab>
						</Tabs>
						<p className="tabs-demo__status tabs-demo__created" role="status">
							{format(texts.created, created.panels)}
						</p>
					</section>
				</Tab>
				<Tab id="monthsTitle" title={texts.monthsTitle} modified={false}>
					<section>
						<Tabs className="tabs-demo__months" label={texts.months} texts={config.tabs}
							overflowMenu={config.overflowLabel}>
							{config.months.map((month, index) => (
								<Tab key={index} id={'month-' + index} title={month}
									icon={<Icon markup={icons.month} />}>
									{format(texts['month.text'], month)}
								</Tab>
							))}
						</Tabs>
					</section>
				</Tab>
				<Tab id="galleryTitle" title={texts.galleryTitle} modified={false}>
					<section>
						<h4 className="tabs-demo__group">{texts.alongTheTop}</h4>
						<Gallery config={config} part={config.gallery.top} orientation="horizontal" />
						<h4 className="tabs-demo__group">{texts.downTheSide}</h4>
						<Gallery config={config} part={config.gallery.side} orientation="vertical" />
					</section>
				</Tab>
			</Tabs>
		</div>
	);
}

/**
 * Tabs the page closes, or keeps: the letter closes at once unless it has changes, which the page
 * asks about in a dialog of its own, and the export refuses while it runs; the notes ask a question
 * of their own, in the dialog of the tabs.
 */
function Drafts({ config }: { config: TabsConfig }) {
	const { texts } = config;
	const tabs = useRef<TabsHandle>(null);
	const [open, setOpen] = useState(DRAFTS);
	const [letter, setLetter] = useState(texts['letter.text']);
	const [exporting, setExporting] = useState(false);
	const [asking, setAsking] = useState<string | null>(null);
	const [message, setMessage] = useState(texts.closingStart);

	const close = (id: string) => {
		// the next tab selected, as when the user closes it
		tabs.current?.close(id);
		setOpen((before) => before.filter((each) => each !== id));
		setMessage(format(texts.closed, texts[id]));
	};

	return (
		<>
			<Tabs ref={tabs} className="tabs-demo__drafts" label={texts.drafts} texts={config.tabs}
				onClose={close} onCloseRequest={(id, modified) => {
					if (id === EXPORT && exporting) {
						setMessage(format(texts.exportRunning, texts[id]));
					} else if (modified) {
						setAsking(id);
					} else {
						close(id);
					}
				}}>
				{open.includes(LETTER) &&
					<Tab id={LETTER} title={texts.letter} closable closeOnRequest
						modified={letter !== texts['letter.text']}>
						<form className="tabs-demo__document">
							<textarea className="tabs-demo__editor" rows={4} aria-label={texts.letter}
								value={letter} onChange={(event) => setLetter(event.currentTarget.value)} />
						</form>
					</Tab>}
				{open.includes(EXPORT) &&
					<Tab id={EXPORT} title={texts.export} closable closeOnRequest>
						<p className="tabs-demo__text">
							<span className="tabs-demo__export">{exporting ? texts.exportBusy :
								texts.exportIdle}</span>{' '}
							<Button label={exporting ? texts.stopExport : texts.startExport} size="small"
								className="tabs-demo__toggle" onClick={() => setExporting(!exporting)} />
						</p>
					</Tab>}
				{open.includes(NOTES) &&
					<Tab id={NOTES} title={texts.notes} closable confirmClose={texts.notesQuestion}>
						{texts['notes.text']}
					</Tab>}
			</Tabs>
			<p className="tabs-demo__closing" role="status">{message}</p>
			<Modal open={asking !== null} onClose={() => setAsking(null)}
				title={format(config.tabs.closeModifiedTitle, texts[asking ?? ''])}
				footer={<>
					<Button size="small" label={config.tabs.keep} data-modal-close />
					<Button size="small" variant="primary" label={config.tabs.discard} onClick={() => {
						const id = asking;
						setAsking(null);
						if (id) {
							close(id);
						}
					}} />
				</>}>
				{format(texts.letterChanges, texts[asking ?? ''])}
			</Modal>
		</>
	);
}

/**
 * A part of the gallery: tabs in each of its designs, under the name of the design.
 */
function Gallery({ config, part, orientation }: { config: TabsConfig; part: GalleryConfig;
	orientation: 'horizontal' | 'vertical' }) {
	const { texts } = config;
	return (
		<div className={'tabs-demo__gallery tabs-demo__gallery--' +
			(orientation === 'horizontal' ? 'top' : 'side')}>
			{part.designs.map((design) => {
				const name = texts['design.' + design.toUpperCase()];
				return (
					<figure key={design} className="tabs-demo__example">
						<figcaption>{name}</figcaption>
						<Tabs design={design} orientation={orientation} label={name} texts={config.tabs}
							selected={part.selected}>
							{part.tabs.map((tab) => (
								<Tab key={tab.name} id={tab.name} title={texts[tab.name]}
									icon={<Icon markup={tab.icon} />}>{texts[tab.name + '.text']}</Tab>
							))}
						</Tabs>
					</figure>
				);
			})}
		</div>
	);
}
