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
 * Client side of ThemeEditorPanel: reads the theme properties the preview gets from its theme
 * into the editor's fields, sets the edited ones on the preview through the CSS object model, so
 * no inline style is needed, and writes the CSS class defining the theme. Each editor is known by
 * the markup id of its element.
 */
;(function () {
	'use strict';

	if (typeof(Wicket.ThemeEditor) !== 'undefined') {
		return;
	}

	const HEX = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i;

	const HEX6 = /^#[0-9a-f]{6}$/i;

	/*
	 * A color as the #rrggbb a color field takes: a theme may write it otherwise, such as the
	 * Bootstrap themes, whose colors are Bootstrap's or mixed from them with color-mix(); a
	 * canvas paints it and tells its channels.
	 */
	function hex(value) {
		const short = value.replace(HEX, '#$1$1$2$2$3$3');
		if (HEX6.test(short) || !value) {
			return short;
		}
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 1;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (!context) {
			return short;
		}
		context.fillStyle = value;
		context.fillRect(0, 0, 1, 1);
		const pixel = context.getImageData(0, 0, 1, 1).data;
		return '#' + [pixel[0], pixel[1], pixel[2]].map(function (channel) {
			return channel.toString(16).padStart(2, '0');
		}).join('');
	}

	const editors = {};

	function fields(cfg) {
		return Array.prototype.slice.call(document.getElementById(cfg.editor)
			.querySelectorAll('[data-theme-property]'));
	}

	function preview(cfg) {
		return document.getElementById(cfg.preview);
	}

	/* the colors whose red, green and blue a theme gives too, for colors with an alpha */
	const RGB = ['primary', 'accent', 'accent-hover', 'text', 'surface', 'success', 'error', 'warning',
		'info'];

	function channels(value) {
		const color = hex(value);
		return [1, 3, 5].map(function (start) {
			return parseInt(color.substring(start, start + 2), 16);
		}).join(', ');
	}

	function css(cfg) {
		const editor = document.getElementById(cfg.editor);
		const name = editor.querySelector('.theme-editor-class').value.trim() || 'my-theme';
		const all = fields(cfg);
		const lines = all.map(function (field) {
			return '\t' + field.getAttribute('data-theme-property') + ': ' + field.value + ';';
		});
		RGB.forEach(function (property) {
			const field = all.filter(function (each) {
				return each.getAttribute('data-theme-property') === '--antilia-theme-' + property;
			})[0];
			if (field && field.value) {
				lines.push('\t--antilia-theme-' + property + '-rgb: ' + channels(field.value) + ';');
			}
		});
		return '/* put the classes "antilia-theme ' + name + '" on a page or a component */\n' +
			'.' + name + ' {\n' + lines.join('\n') + '\n}\n';
	}

	function update(cfg) {
		document.getElementById(cfg.editor).querySelector('.theme-editor-css').value = css(cfg);
	}

	function apply(cfg, field) {
		preview(cfg).style.setProperty(field.getAttribute('data-theme-property'), field.value);
		update(cfg);
	}

	Wicket.ThemeEditor = {

		init: function (cfg) {
			editors[cfg.editor] = cfg;
			const editor = document.getElementById(cfg.editor);
			['input', 'change'].forEach(function (type) {
				editor.addEventListener(type, function (event) {
					if (event.target.hasAttribute('data-theme-property')) {
						apply(cfg, event.target);
					} else if (event.target.classList.contains('theme-editor-class')) {
						update(cfg);
					}
				});
			});
			// the CSS of the moment, which the clipboard's listener on the document copies next
			editor.querySelector('.theme-editor-copy').addEventListener('click', function (event) {
				event.currentTarget.setAttribute('data-antilia-copy',
					editor.querySelector('.theme-editor-css').value);
			});
			this.load(cfg.editor);
		},

		/**
		 * Drops the edits and reads the values of the preview's theme into the fields.
		 *
		 * @param id the markup id of the editor
		 */
		load: function (id) {
			const cfg = editors[id];
			const target = preview(cfg);
			const all = fields(cfg);
			all.forEach(function (field) {
				target.style.removeProperty(field.getAttribute('data-theme-property'));
			});
			const style = window.getComputedStyle(target);
			all.forEach(function (field) {
				const value = style.getPropertyValue(field.getAttribute('data-theme-property')).trim();
				field.value = field.type === 'color' ? hex(value) : value;
				// a drop-down follows the selected attributes of its select's options
				if (field.tagName === 'SELECT') {
					Array.prototype.forEach.call(field.options, function (option) {
						option.toggleAttribute('selected', option.selected);
					});
				}
			});
			update(cfg);
		}
	};
})();
