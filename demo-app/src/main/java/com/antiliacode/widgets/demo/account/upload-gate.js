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
 * Brings the visitor to the panel asking for the letters of the image (UploadGatePanel) when the
 * server refused a file for want of them: any request answered 403, of Wicket's Ajax, of fetch or
 * of XMLHttpRequest, while the panel is on the page.
 */
(function () {
	'use strict';

	if (window.AntiliaUploadGate) {
		return;
	}
	window.AntiliaUploadGate = true;

	function refused(status) {
		const gate = status === 403 ? document.querySelector('[data-upload-gate]') : null;
		if (!gate) {
			return;
		}
		gate.querySelector('.upload-gate__refused').hidden = false;
		gate.scrollIntoView({ block: 'center' });
		const answer = gate.querySelector('input[type="text"]');
		if (answer) {
			answer.focus({ preventScroll: true });
		}
	}

	const send = XMLHttpRequest.prototype.send;
	XMLHttpRequest.prototype.send = function () {
		this.addEventListener('load', () => refused(this.status));
		return send.apply(this, arguments);
	};
	if (window.fetch) {
		const fetched = window.fetch;
		window.fetch = function () {
			return fetched.apply(this, arguments).then((response) => {
				refused(response.status);
				return response;
			});
		};
	}
})();
