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
package com.antiliacode.widgets.demo.shop;

import org.apache.wicket.ajax.AjaxRequestTarget;

/**
 * What a dialog that creates a record tells the whole page once it saved one: the type of the
 * record and its pick, which the auto-complete that asked for it chooses.
 *
 * @param type
 *            the type of the record
 * @param pick
 *            the record's key and name
 * @param target
 *            the Ajax request target
 */
public record Created(Class<?> type, Pick pick, AjaxRequestTarget target)
{
}
