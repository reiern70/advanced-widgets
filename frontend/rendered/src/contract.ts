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

/** A widget's markup contract: what a server writes, and what the widget's module and style sheets need of it. */
export interface Contract {
	/** The widget, whose fixtures are in contract/<widget>/. */
	widget: string;
	/** The elements of its markup, the root first. */
	parts: Part[];
	/** Its states, by their names. */
	states: Record<string, State>;
	/** The events its module sends to the server. */
	events: ContractEvent[];
	/** The functions the server's answers call, which its module registers through its adapter; none when left out. */
	calls?: ContractCall[];
}

/** An element of a widget's markup. */
export interface Part {
	/** Its name, by which states and other parts name it. */
	name: string;
	/** The part it is in, searched in its content when a <template>; the fixture's body when left out. */
	in?: string;
	/** Finds it in the part it is in. */
	selector: string;
	/** The part of the looks (look.ts) whose classes a server writes on it, those of AW's look among them. */
	look?: string;
	/** AW's classes it has in every state. */
	classes?: string[];
	/** The only classes it may have besides `classes` and its states' own; any when left out. */
	'optional-classes'?: string[];
	/** The tags it may have, lower case; any when left out. */
	tags?: string[];
	/** Its attributes, by their names. */
	attributes?: Record<string, Attribute>;
}

/** An attribute of a part. */
export interface Attribute {
	/** Whether the part always has it. */
	required: boolean;
	/** The values it may take; any when left out. */
	values?: string[];
	/** The pattern of the values it may take, besides `values`; any when left out. */
	pattern?: string;
	/** Whether a server chooses its value, which is then not compared: any value, or a URL of the page's origin. */
	server?: 'value' | 'url';
}

/** A state of a widget. */
export interface State {
	/** Its fixtures, in contract/<widget>/. */
	fixtures: string[];
	/** Whether every server reaches it; one may leave it out when false. True when left out. */
	required?: boolean;
	/** The parts it has. */
	parts: string[];
	/** The parts it may have, checked where it has them. */
	optional?: string[];
	/** The parts it has not. */
	absent?: string[];
	/** The classes parts have in this state, by the parts' names. */
	classes?: Record<string, string[]>;
	/** The classes parts have not in this state, by the parts' names. */
	lacks?: Record<string, string[]>;
	/** The texts parts have in this state, by the parts' names. */
	texts?: Record<string, string>;
	/** The rules of the style sheets that draw it. */
	styles?: StyleRule[];
}

/** A rule a style sheet of styles/ has for a state. */
export interface StyleRule {
	/** The sheet, in styles/. */
	sheet: string;
	/** The condition of the @media rule it is in, if any. */
	media?: string;
	/** Its selector, each run of white space in it one space. */
	selector: string;
	/** Declarations it has, by their properties. */
	declarations: Record<string, string>;
}

/** An event a module sends to the server, through its adapter, or dispatches on a part. */
export interface ContractEvent {
	/** Its name. */
	name: string;
	/** The part it is fired on. */
	part: string;
	/** The fields it carries. */
	fields: string[];
	/** Whether it is a DOM CustomEvent on the part. */
	dom?: true;
}

/** A function the server's answers call by its name, with an argument of fields. */
export interface ContractCall {
	/** Its name, of CALL_NAME (adapter.ts). */
	name: string;
	/** The fields of its argument. */
	fields: string[];
}

/** The attributes of URLs, which may not hold a script. */
const URLS = ['href', 'src', 'action', 'formaction', 'xlink:href', 'poster', 'data'];

/** The elements of a document, those in <template>s too. */
function* elementsOf(root: ParentNode): Generator<Element> {
	for (const element of Array.from(root.querySelectorAll('*'))) {
		yield element;
		if (element instanceof HTMLTemplateElement) {
			yield* elementsOf(element.content);
		}
	}
}

/**
 * @returns what in the markup a page under a strict Content Security Policy would refuse to run or to apply: style
 *          attributes, <style>, <script>, event handlers and javascript: URLs
 */
export function checkInline(body: ParentNode): string[] {
	const problems: string[] = [];
	for (const element of elementsOf(body)) {
		const tag = element.tagName.toLowerCase();
		if (tag === 'script' || tag === 'style') {
			problems.push(`a <${tag}>`);
		}
		for (const { name, value } of Array.from(element.attributes)) {
			if (name === 'style') {
				problems.push(`a style attribute on <${tag}>`);
			} else if (name.startsWith('on')) {
				problems.push(`an event handler ${name} on <${tag}>`);
			} else if (URLS.includes(name) && /^\s*javascript:/i.test(value)) {
				problems.push(`a javascript: URL in ${name} of <${tag}>`);
			}
		}
	}
	return problems;
}

/** Finds a part in the body, through the parts it is in. */
function find(contract: Contract, body: ParentNode, name: string, seen: string[] = []): Element | null {
	const part = contract.parts.find((each) => each.name === name);
	if (!part || seen.includes(name)) {
		return null;
	}
	let within: ParentNode | null = body;
	if (part.in) {
		const parent = find(contract, body, part.in, [...seen, name]);
		within = parent instanceof HTMLTemplateElement ? parent.content : parent;
	}
	return within?.querySelector(part.selector) ?? null;
}

/** Whether the value is a URL of the page's origin once resolved against the page's address, as a browser does. */
function ofPageOrigin(value: string): boolean {
	const page = 'https://fixture.invalid';
	try {
		return new URL(value, `${page}/`).origin === page;
	} catch {
		return false;
	}
}

/** @returns whether an attribute's value is one it may take */
function allowed(rule: Attribute, value: string): boolean {
	if (!rule.values && !rule.pattern) {
		return true;
	}
	return (rule.values ?? []).includes(value) || (rule.pattern !== undefined && new RegExp(rule.pattern).test(value));
}

/** @returns the attributes of a server's events on a part: `data-antilia-on-<event>`, whose value is the event's URL */
function eventAttributes(contract: Contract, part: Part): string[] {
	return contract.events
		.filter((event) => event.part === part.name && !event.dom)
		.map(({ name }) => `data-antilia-on-${name}`);
}

/** @returns the problems of a part found in a fixture, which has the state's classes too */
function checkPart(contract: Contract, part: Part, element: Element, stated: string[] = []): string[] {
	const problems: string[] = [];
	const tag = element.tagName.toLowerCase();
	if (part.tags && !part.tags.includes(tag)) {
		problems.push(`${part.name} is a <${tag}>, not one of ${part.tags.join(', ')}`);
	}
	for (const name of part.classes ?? []) {
		if (!element.classList.contains(name)) {
			problems.push(`${part.name} has no class ${name}`);
		}
	}
	const optional = part['optional-classes'];
	const classes = [...(part.classes ?? []), ...(optional ?? []), ...stated];
	for (const name of optional ? Array.from(element.classList) : []) {
		if (!classes.includes(name)) {
			problems.push(`${part.name} has the class ${name}, which the contract does not allow`);
		}
	}
	for (const [name, rule] of Object.entries(part.attributes ?? {})) {
		const value = element.getAttribute(name);
		if (value === null) {
			if (rule.required) {
				problems.push(`${part.name} has no ${name}`);
			}
		} else if (!allowed(rule, value)) {
			const may = [...(rule.values ?? []), ...(rule.pattern === undefined ? [] : [`/${rule.pattern}/`])];
			problems.push(`${part.name} has ${name}="${value}", not one of ${may.join(', ')}`);
		} else if (rule.server === 'url' && !ofPageOrigin(value)) {
			problems.push(`${part.name} has ${name}="${value}", not a URL of the page's origin`);
		}
	}
	const events = eventAttributes(contract, part);
	for (const { name } of Array.from(element.attributes)) {
		if (name.startsWith('data-antilia-') && !(name in (part.attributes ?? {})) && !events.includes(name)) {
			problems.push(`${part.name} has ${name}, which the contract does not name`);
		}
	}
	return problems;
}

/**
 * @param contract a widget's contract
 * @param state the name of one of its states
 * @param html the markup of a fixture of that state: the body of a page
 * @returns what in the fixture breaks the contract; none when it keeps it
 */
export function checkFixture(contract: Contract, state: string, html: string): string[] {
	const expected = contract.states[state];
	if (!expected) {
		return [`${contract.widget} has no state ${state}`];
	}
	const body = new DOMParser().parseFromString(`<!DOCTYPE html><html><body>${html}</body></html>`, 'text/html').body;
	const problems = checkInline(body);
	for (const name of expected.parts) {
		const part = contract.parts.find((each) => each.name === name);
		const element = find(contract, body, name);
		if (!part) {
			problems.push(`${state} names ${name}, which is no part`);
		} else if (!element) {
			problems.push(`${state} has no ${name} (${part.selector})`);
		} else {
			problems.push(...checkPart(contract, part, element, expected.classes?.[name]));
		}
	}
	for (const name of expected.optional ?? []) {
		const part = contract.parts.find((each) => each.name === name);
		const element = find(contract, body, name);
		if (!part) {
			problems.push(`${state} names ${name}, which is no part`);
		} else if (element) {
			problems.push(...checkPart(contract, part, element, expected.classes?.[name]));
		}
	}
	for (const name of expected.absent ?? []) {
		if (find(contract, body, name)) {
			problems.push(`${state} has ${name}, which it has not`);
		}
	}
	for (const [name, classes] of Object.entries(expected.classes ?? {})) {
		const element = find(contract, body, name);
		for (const each of classes) {
			if (!element?.classList.contains(each)) {
				problems.push(`${name} has no class ${each} in ${state}`);
			}
		}
	}
	for (const [name, classes] of Object.entries(expected.lacks ?? {})) {
		const element = find(contract, body, name);
		for (const each of classes) {
			if (element?.classList.contains(each)) {
				problems.push(`${name} has the class ${each} in ${state}`);
			}
		}
	}
	for (const [name, text] of Object.entries(expected.texts ?? {})) {
		const found = find(contract, body, name)?.textContent ?? null;
		if (found !== text) {
			problems.push(`${name} says ${JSON.stringify(found)} in ${state}, not ${JSON.stringify(text)}`);
		}
	}
	return problems;
}

/**
 * @param contract a widget's contract
 * @param sheet gives the text of a style sheet of styles/ by its path there
 * @returns the rules of the states that the style sheets have not
 */
export function checkStyles(contract: Contract, sheet: (path: string) => string): string[] {
	const problems: string[] = [];
	for (const [state, { styles = [] }] of Object.entries(contract.states)) {
		for (const rule of styles) {
			const parsed = new CSSStyleSheet();
			parsed.replaceSync(sheet(rule.sheet));
			let rules = Array.from(parsed.cssRules);
			if (rule.media) {
				rules = rules
					.filter((each): each is CSSMediaRule => each instanceof CSSMediaRule && each.conditionText === rule.media)
					.flatMap((each) => Array.from(each.cssRules));
			}
			const found = rules.find(
				(each): each is CSSStyleRule =>
					each instanceof CSSStyleRule && each.selectorText.replace(/\s+/g, ' ') === rule.selector
			);
			for (const [property, value] of Object.entries(rule.declarations)) {
				if (found?.style.getPropertyValue(property) !== value) {
					problems.push(`${rule.sheet} has no ${rule.selector} { ${property}: ${value} } for ${state}`);
				}
			}
		}
	}
	return problems;
}
