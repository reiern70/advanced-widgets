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
 * antilia-session-guard.js: the session guard of a Wicket page (SessionGuard), with the settings
 * of the page's meta antilia-session-guard. Each Ajax request of the page renews the session; the
 * web socket's push of the session's end sends the page away; the files a field sends hold the
 * session while they go. Registers Wicket.SessionGuard with hold(), for a script's own long work.
 */

import { readSettings, SessionGuardWatch } from '../session-guard.js';
import { UPLOAD_END_EVENT, UPLOAD_START_EVENT } from '../upload.js';
import { onWicketTopic, wicket, wicketHost } from './host.js';

/** The meta whose content is the guard's settings: SessionGuardBehavior.META. */
export const META = 'antilia-session-guard';

/** The push of the session's end: SessionActivity.ENDED. */
export function isEnd(message: unknown): boolean {
	if (typeof message !== 'string' || !message.includes('antiliaSession')) {
		return false;
	}
	try {
		const read: unknown = JSON.parse(message);
		return read !== null && typeof read === 'object' &&
			(read as Record<string, unknown>).antiliaSession === 'ended';
	} catch {
		return false;
	}
}

/**
 * Starts the guard of the page, when its meta has settings.
 *
 * @returns the guard, null without settings
 */
export function startSessionGuard(document: Document = window.document): SessionGuardWatch | null {
	const meta = document.querySelector<HTMLMetaElement>(`meta[name="${META}"]`);
	const settings = readSettings(meta?.content);
	if (settings === null) {
		return null;
	}
	const watch = new SessionGuardWatch(document, settings,
		(url, init) => window.fetch(url, init), (url) => window.location.assign(url));
	onWicketTopic('AJAX_CALL_COMPLETE', '/ajax/call/complete', () => watch.arm());
	wicketHost.onMessage((message) => {
		if (isEnd(message)) {
			watch.ended();
		}
	});
	const held = new Map<string, () => void>();
	document.addEventListener(UPLOAD_START_EVENT, (event) => {
		const source = String((event as CustomEvent).detail?.source ?? '');
		held.get(source)?.();
		held.set(source, watch.hold());
	});
	document.addEventListener(UPLOAD_END_EVENT, (event) => {
		const source = String((event as CustomEvent).detail?.source ?? '');
		held.get(source)?.();
		held.delete(source);
	});
	wicket().SessionGuard = { hold: () => watch.hold() };
	window.addEventListener('pagehide', () => watch.stop());
	window.addEventListener('pageshow', (event) => event.persisted && watch.arm());
	watch.arm();
	return watch;
}

if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', () => startSessionGuard(), { once: true });
} else {
	startSessionGuard();
}
