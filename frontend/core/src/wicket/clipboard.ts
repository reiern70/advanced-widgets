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
 * antilia-clipboard.js: the copy buttons of @antilia/rendered on the markup ClipboardCopyBehavior writes, started with
 * the Wicket adapter once the document is ready; and Wicket.Clipboard.copy(text), deprecated, which copies a text as
 * ClipboardCopyBehavior.copy(target, text) does.
 */

import { WICKET_CALL_TOPIC, wicketAdapter } from '@antilia/rendered/adapters/wicket';
import { COPY_CALL, startClipboard } from '@antilia/rendered/clipboard';

import { wicket } from './host.js';

type Publish = (topic: string, ...payload: unknown[]) => void;

const Wicket = wicket();
if (Wicket.Clipboard === undefined) {
	Wicket.Clipboard = {
		/** @deprecated ClipboardCopyBehavior.copy(target, text) on the server; copies the text, the element aside. */
		copy(text: unknown): Promise<void> {
			(Wicket.Event as { publish?: Publish } | undefined)?.publish?.(WICKET_CALL_TOPIC + COPY_CALL, { text });
			return Promise.resolve();
		}
	};
	const start = (): void => {
		startClipboard(wicketAdapter());
	};
	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start, { once: true });
	} else {
		start();
	}
}
