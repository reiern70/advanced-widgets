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
 * The dialogs opened in the browser alone (BrowserModal): a click on an element with
 * data-browser-modal shows the native <dialog> of that markup id as a modal; Escape, the × or a
 * click around it close it. The dialog has the class of the theme of the Modal only while it is
 * open, and the width the page gives it, if it is a length.
 */
(function () {
	'use strict';

	var THEME_CLASS = 'dialog-theme-default';
	var LENGTH = /^\d{1,5}(?:\.\d{1,4})?(?:px|%|rem|em|vw|ch)$/;

	function open(id) {
		var modal = document.getElementById(id);
		var dialog = modal && modal.querySelector('dialog.modal-dialog-overlay');
		if (!dialog || typeof dialog.showModal !== 'function') {
			return false;
		}
		if (dialog.open) {
			return true;
		}
		var width = modal.getAttribute('data-modal-width') || '';
		var box = dialog.querySelector('.modal-dialog');
		if (box && LENGTH.test(width)) {
			box.style.setProperty('width', width);
		}
		modal.classList.add(THEME_CLASS);
		dialog.addEventListener('close', function () {
			modal.classList.remove(THEME_CLASS);
		}, { once: true });
		dialog.showModal();
		return true;
	}

	document.addEventListener('click', function (event) {
		var target = event.target;
		if (!(target instanceof Element)) {
			return;
		}
		var opener = target.closest('[data-browser-modal]');
		if (opener && open(opener.getAttribute('data-browser-modal'))) {
			event.preventDefault();
			return;
		}
		var dialog = target.closest('dialog.modal-dialog-overlay');
		if (dialog && (target === dialog || target.closest('.modal-dialog-close, [data-modal-close]'))) {
			dialog.close();
		}
	});

	window.AntiliaBrowserModal = { open: open };
})();
