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

export type Schema = { [keyword: string]: unknown };

export const SUPPORTED = ['$schema', 'title', '$defs', '$ref', 'type', 'properties', 'required',
	'additionalProperties', 'items', 'maxItems', 'minimum', 'maximum', 'minLength', 'maxLength', 'enum'];

export function unsupported(schema: Schema, at = '#'): string[] {
	const found: string[] = [];
	for (const [keyword, value] of Object.entries(schema)) {
		if (!SUPPORTED.includes(keyword)) {
			found.push(`${at}/${keyword}`);
		} else if (keyword === '$defs' || keyword === 'properties') {
			for (const [name, each] of Object.entries(value as Record<string, Schema>)) {
				found.push(...unsupported(each, `${at}/${keyword}/${name}`));
			}
		} else if ((keyword === 'items' || keyword === 'additionalProperties') && typeof value === 'object') {
			found.push(...unsupported(value as Schema, `${at}/${keyword}`));
		}
	}
	return found;
}

function typesOf(value: unknown): string[] {
	if (value === null) {
		return ['null'];
	}
	if (Array.isArray(value)) {
		return ['array'];
	}
	if (typeof value === 'number') {
		return Number.isInteger(value) ? ['integer', 'number'] : ['number'];
	}
	return [typeof value];
}

export function check(root: Schema, schema: Schema, value: unknown, at = '$'): string[] {
	const bad = unsupported(schema);
	if (bad.length > 0) {
		return bad.map((keyword) => `${at}: the schema has ${keyword}, which the checker does not know`);
	}
	if (typeof schema.$ref === 'string') {
		const path = schema.$ref.replace(/^#\//, '').split('/');
		const found = path.reduce<unknown>((each, name) => (each as Schema | undefined)?.[name], root);
		return found ? check(root, found as Schema, value, at) : [`${at}: no ${schema.$ref}`];
	}
	if (schema.type !== undefined) {
		const types = Array.isArray(schema.type) ? schema.type as string[] : [schema.type as string];
		if (!typesOf(value).some((type) => types.includes(type))) {
			return [`${at}: ${JSON.stringify(value)} is no ${types.join(' or ')}`];
		}
	}
	const problems: string[] = [];
	if (Array.isArray(schema.enum) && !schema.enum.some((each) => each === value)) {
		problems.push(`${at}: ${JSON.stringify(value)} is not one of ${JSON.stringify(schema.enum)}`);
	}
	if (typeof value === 'number') {
		if (typeof schema.minimum === 'number' && value < schema.minimum) {
			problems.push(`${at}: ${value} is less than ${schema.minimum}`);
		}
		if (typeof schema.maximum === 'number' && value > schema.maximum) {
			problems.push(`${at}: ${value} is more than ${schema.maximum}`);
		}
	}
	if (typeof value === 'string') {
		const length = Array.from(value).length;
		if (typeof schema.minLength === 'number' && length < schema.minLength) {
			problems.push(`${at}: shorter than ${schema.minLength}`);
		}
		if (typeof schema.maxLength === 'number' && length > schema.maxLength) {
			problems.push(`${at}: longer than ${schema.maxLength}`);
		}
	}
	if (Array.isArray(value)) {
		if (typeof schema.maxItems === 'number' && value.length > schema.maxItems) {
			problems.push(`${at}: more than ${schema.maxItems} items`);
		}
		if (typeof schema.items === 'object') {
			value.forEach((each, index) => problems.push(...check(root, schema.items as Schema, each, `${at}[${index}]`)));
		}
	}
	if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
		const object = value as Record<string, unknown>;
		const properties = (schema.properties ?? {}) as Record<string, Schema>;
		for (const name of (schema.required ?? []) as string[]) {
			if (!Object.hasOwn(object, name)) {
				problems.push(`${at}: no ${name}`);
			}
		}
		for (const [name, each] of Object.entries(object)) {
			if (Object.hasOwn(properties, name)) {
				problems.push(...check(root, properties[name], each, `${at}.${name}`));
			} else if (schema.additionalProperties === false) {
				problems.push(`${at}: ${name}, which the schema does not name`);
			} else if (typeof schema.additionalProperties === 'object') {
				problems.push(...check(root, schema.additionalProperties as Schema, each, `${at}.${name}`));
			}
		}
	}
	return problems;
}
