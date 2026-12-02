/// <reference types="vite/client" />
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

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import css from '../styles/tabs.css?raw';

/**
 * @returns the markup of Wicket's TabbedPanel, the second tab selected, with the classes given
 *          its element and the markup given in its panel
 */
function wicketTabs(id: string, classes: string, panel = ''): string {
	return '<div id="' + id + '" class="' + classes + '"><div class="tab-row"><ul>' +
		'<li class="tab0"><a href="#">One</a></li><li class="tab1 selected"><a href="#">Two</a></li>' +
		'</ul></div><div class="tab-panel">' + panel + '</div></div>';
}

/**
 * @returns the markup of Antilia's TabbedPanel in the design of tabs, with the markup given in
 *          its panel
 */
function antiliaTabs(id: string, panel: string): string {
	return '<div id="' + id + '" class="antilia-tabs antilia-tabs-tabs antilia-tabs-horizontal">' +
		'<div class="antilia-tabs-list" role="tablist"></div><div class="antilia-tabs-panels">' +
		'<div class="antilia-tabs-panel">' + panel + '</div></div></div>';
}

function row(id: string): HTMLElement {
	return document.querySelector('#' + id + ' > .tab-row')!;
}

function panel(id: string): HTMLElement {
	return document.querySelector('#' + id + ' > .tab-panel')!;
}

function selected(id: string): HTMLElement {
	return row(id).querySelector('li.selected a')!;
}

function style(element: Element): CSSStyleDeclaration {
	return getComputedStyle(element);
}

describe('the looks of Wicket\'s TabbedPanel (#171)', () => {
	beforeEach(() => {
		const sheet = document.createElement('style');
		sheet.textContent = css;
		document.head.append(sheet);
	});

	afterEach(() => {
		document.head.innerHTML = '';
		document.body.innerHTML = '';
	});

	it('names the row and the panel only as children of the tabbed panel', () => {
		const sheet = document.querySelector('style')!.sheet!;
		const selectors = [...sheet.cssRules]
			.filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule)
			.flatMap(rule => rule.selectorText.split(','))
			.map(selector => selector.trim())
			.filter(selector => /\.tab-(row|panel)\b/.test(selector));

		expect(selectors.length).toBeGreaterThan(20);
		for (const selector of selectors) {
			expect(selector).toMatch(/^\.antilia-tabs(-[a-z]+)? > \.tab-(row|panel)\b/);
		}
	});

	it('gives its look to its own row and panel', () => {
		document.body.innerHTML = wicketTabs('outer', 'antilia-tabs antilia-tabs-tabs');

		expect(style(row('outer').querySelector('ul')!).display).toBe('flex');
		expect(style(row('outer').querySelector('ul')!).paddingLeft).toBe('8px');
		expect(style(row('outer').querySelector('li')!).marginBottom).toBe('-1px');
		expect(style(selected('outer')).paddingLeft).toBe('16px');
		expect(style(selected('outer')).fontWeight).toBe('600');
		expect(style(panel('outer')).paddingTop).toBe('16px');
	});

	it('leaves a Wicket tabbed panel in one of its panels, and any tab-panel there, alone', () => {
		document.body.innerHTML = wicketTabs('outer', 'antilia-tabs antilia-tabs-tabs',
			wicketTabs('inner', 'own-style') + '<div id="other" class="tab-panel"></div>');

		expect(style(row('inner').querySelector('ul')!).display).not.toBe('flex');
		expect(style(row('inner').querySelector('ul')!).paddingLeft).not.toBe('8px');
		expect(style(row('inner').querySelector('li')!).marginBottom).not.toBe('-1px');
		expect(style(selected('inner')).paddingLeft).not.toBe('16px');
		expect(style(selected('inner')).fontWeight).not.toBe('600');
		expect(style(panel('inner')).paddingTop).not.toBe('16px');
		expect(style(document.getElementById('other')!).paddingTop).not.toBe('16px');
	});

	it('leaves a Wicket tabbed panel in a panel of Antilia\'s TabbedPanel alone', () => {
		document.body.innerHTML = antiliaTabs('outer', wicketTabs('inner', 'own-style'));

		expect(style(row('inner').querySelector('ul')!).paddingLeft).not.toBe('8px');
		expect(style(row('inner').querySelector('li')!).marginBottom).not.toBe('-1px');
		expect(style(panel('inner')).paddingTop).not.toBe('16px');
	});

	it('gives a styled Wicket tabbed panel in one of its panels its own look only', () => {
		document.body.innerHTML = wicketTabs('outer', 'antilia-tabs antilia-tabs-tabs',
			wicketTabs('inner', 'antilia-tabs antilia-tabs-pills'));

		expect(style(row('inner').querySelector('ul')!).display).toBe('flex');
		expect(style(row('inner').querySelector('ul')!).paddingLeft).toBe('0px');
		expect(style(row('inner').querySelector('li')!).marginBottom).toBe('0px');
		expect(style(selected('inner')).fontWeight).toBe('600');
		expect(style(panel('inner')).paddingLeft).toBe('4px');
		expect(style(panel('outer')).paddingLeft).toBe('16px');
	});
});
