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
 * antilia-date-picker.js: registers Wicket.DatePicker for DatePickerBehavior, which calls
 * Wicket.DatePicker.attach(id, options), and Wicket.Layer, the layer at the end of the body where
 * the open calendar is shown.
 */

import { DatePicker } from '../date-picker.js';
import { Layer } from '../layer.js';
import { useWicketHost, wicket } from './host.js';

const Wicket = wicket();
if (Wicket.DatePicker === undefined) {
	useWicketHost();
	Wicket.DatePicker = DatePicker;
}
if (Wicket.Layer === undefined) {
	Wicket.Layer = Layer;
}
