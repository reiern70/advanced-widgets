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
package com.antiliacode.widgets.dynamicdatatable;

import java.io.Serializable;
import java.util.List;

class OldScriptTable<T, K extends Serializable> extends JsonBasedDynamicDataTable<T, K>
{
	private static final long serialVersionUID = 1L;

	OldScriptTable(String id, List<? extends IDynamicColumn<T>> columns,
		IDynamicDataProvider<T, K> provider, long rowsPerPage)
	{
		super(id, columns, provider, rowsPerPage);
	}

	@Override
	public boolean isRenderedOnServer()
	{
		return false;
	}
}
