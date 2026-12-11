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
package com.antiliacode.widgets.crud;

/**
 * What came of {@link ICrudProvider#delete(java.io.Serializable, long)}.
 */
public enum Written
{
	/** The record was deleted. */
	DONE,
	/** Nothing was deleted: the record was changed since its version was read. */
	CHANGED,
	/**
	 * Nothing was deleted: there is no record with the id, or the user may not see it, one answer
	 * for both.
	 */
	GONE
}
