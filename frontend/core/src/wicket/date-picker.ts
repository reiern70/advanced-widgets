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

/*
 * antilia-date-picker.js: the date pickers of @antilia/rendered on the markup DatePickerBehavior writes, started with
 * the Wicket adapter once the document is ready; Wicket.Layer, the layer at the end of the body; and Wicket.DatePicker,
 * deprecated: attach(id, options) and of(input) do nothing, as the server writes the date picker.
 */

import { wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { startDatePickers } from '@antilia/rendered/date-picker';

import { Layer } from '../layer.js';
import { useWicketHost, wicket } from './host.js';

const Wicket = wicket();
if (Wicket.DatePicker === undefined) {
	Wicket.DatePicker = {
		/** @deprecated DatePickerBehavior writes the date picker on the server: nothing to attach. */
		attach(): null {
			return null;
		},
		/** @deprecated DatePickerBehavior writes the date picker on the server: its input holds the date. */
		of(): null {
			return null;
		}
	};
	const start = (): void => {
		startDatePickers(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
if (Wicket.Layer === undefined) {
	useWicketHost();
	Wicket.Layer = Layer;
}
