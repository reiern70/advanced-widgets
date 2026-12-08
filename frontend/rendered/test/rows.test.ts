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

import { describe, expect, it } from 'vitest';

import { answerOf, COUNT_MOST, VALUE_MOST } from '../src/data-table.js';
import rows from '../contract/data-table/rows.schema.json';
import { check, type Schema, SUPPORTED, unsupported } from './schema.js';

const SCHEMA = rows as Schema;

const FIXTURES = import.meta.glob<unknown>('../contract/data-table/rows/*.json', { import: 'default', eager: true });

function definition(name: string): Schema {
	return (SCHEMA.$defs as Record<string, Schema>)[name];
}

function kindOf(path: string): string {
	return /\/rows\/([a-z]+)[^/]*\.json$/.exec(path)![1];
}

const PAGE = FIXTURES['../contract/data-table/rows/answer-page.json'] as Record<string, unknown>;

const ROW = (PAGE.rows as unknown[])[0] as Record<string, unknown>;

const BROKEN: unknown[] = [
	null,
	[],
	'rows',
	{},
	{ rows: [] },
	{ itemCount: 0 },
	{ rows: {}, itemCount: 0 },
	{ rows: [], itemCount: -1 },
	{ rows: [], itemCount: 1.5 },
	{ rows: [], itemCount: '3' },
	{ rows: [], itemCount: 0, currentPage: -1 },
	{ rows: [], itemCount: 0, footer: [] },
	{ rows: [], itemCount: 0, footer: 'total' },
	{ rows: [], itemCount: 0, top: 'yes' },
	{ rows: Array.from({ length: COUNT_MOST + 1 }, () => ROW), itemCount: 0 },
	{ rows: [null], itemCount: 0 },
	{ rows: [{ ...ROW, key: undefined }], itemCount: 0 },
	{ rows: [{ ...ROW, key: '' }], itemCount: 0 },
	{ rows: [{ ...ROW, key: 3 }], itemCount: 0 },
	{ rows: [{ ...ROW, key: 'é'.repeat(VALUE_MOST + 1) }], itemCount: 0 },
	{ rows: [{ ...ROW, data: undefined }], itemCount: 0 },
	{ rows: [{ ...ROW, data: [] }], itemCount: 0 },
	{ rows: [{ ...ROW, number: 0 }], itemCount: 0 },
	{ rows: [{ ...ROW, selected: 'yes' }], itemCount: 0 },
	{ rows: [{ ...ROW, hiddenActions: 'greet' }], itemCount: 0 },
	{ rows: [{ ...ROW, hiddenActions: [1] }], itemCount: 0 },
	{ rows: [{ ...ROW, disabledActions: ['greet'] }], itemCount: 0 },
	{ rows: [{ ...ROW, disabledActions: { greet: true } }], itemCount: 0 }
];

describe('the schema of the rows', () => {
	it('has only keywords the checker knows', () => {
		expect(unsupported(SCHEMA)).toEqual([]);
	});

	it('is refused by the checker with a keyword it does not know, wherever it is', () => {
		const other: Schema = { type: 'object', properties: { a: { type: 'string', format: 'email' } },
			$defs: { b: { oneOf: [] } }, items: { const: 1 }, additionalProperties: { not: {} }, if: {} };

		expect(unsupported(other)).toEqual(['#/properties/a/format', '#/$defs/b/oneOf', '#/items/const',
			'#/additionalProperties/not', '#/if']);
		expect(check(other, other, {})).toHaveLength(5);
		expect(SUPPORTED).not.toContain('format');
	});

	it('is kept by its fixtures, each of the definition its name starts with', () => {
		const kinds = Object.keys(FIXTURES).map(kindOf);
		expect(new Set(kinds)).toEqual(new Set(['request', 'answer', 'error']));
		for (const [path, fixture] of Object.entries(FIXTURES)) {
			expect(check(SCHEMA, definition(kindOf(path)), fixture), path).toEqual([]);
		}
	});

	it('tells where a value breaks it', () => {
		expect(check(SCHEMA, definition('request'), { first: -1, count: 1001, sort: 3, other: true })).toEqual([
			'$.first: -1 is less than 0', '$.count: 1001 is more than 1000', '$.sort: 3 is no string',
			'$: other, which the schema does not name']);
		expect(check(SCHEMA, definition('request'), { key: '' })).toEqual(['$.key: shorter than 1']);
		expect(check(SCHEMA, definition('error'), { error: 'x'.repeat(1001) })).toEqual(['$.error: longer than 1000']);
		expect(check(SCHEMA, definition('answer'), { rows: [{ key: '1', data: {}, disabledActions: { a: 1 } }] }))
			.toEqual(['$: no itemCount', '$.rows[0].disabledActions.a: 1 is no string']);
		expect(check(SCHEMA, { $ref: '#/$defs/none' }, 1)).toEqual(['$: no #/$defs/none']);
		expect(check(SCHEMA, { enum: ['a'] }, 'b')).toEqual(['$: "b" is not one of ["a"]']);
		expect(check(SCHEMA, { type: 'array', maxItems: 1 }, [1, 2])).toEqual(['$: more than 1 items']);
		expect(check(SCHEMA, { type: 'number' }, 1.5)).toEqual([]);
		expect(check(SCHEMA, { type: 'null' }, null)).toEqual([]);
	});

	it('is read by the module as the checker reads it', () => {
		const answers = [...Object.entries(FIXTURES).filter(([path]) => kindOf(path) === 'answer').map(([, each]) => each),
			...BROKEN];
		for (const sent of answers) {
			const kept = check(SCHEMA, definition('answer'), sent).length === 0;
			expect(answerOf(sent, COUNT_MOST) !== null, JSON.stringify(sent)?.slice(0, 200)).toBe(kept);
		}
	});

	it('is read by the module with the rows asked for at most', () => {
		expect(answerOf(PAGE, 2)?.rows.map(({ key }) => key)).toEqual(['1', '2']);
		expect(answerOf(PAGE, -1)?.rows).toEqual([]);
	});
});
