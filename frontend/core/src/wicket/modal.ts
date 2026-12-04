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
 * antilia-modal.js: registers Wicket.Modal for the Modal of ui-components, which calls
 * Wicket.Modal.attach(overlayId, options) each time it renders open. The behaviors stop, and the
 * focus goes back, when an update of the page removes the overlay, as closing the dialog does. The
 * body gets the scroll bars of Wicket.Scrollbar, when the page loaded them; a content repainting
 * itself alone, a ModalWizard at each step, calls Wicket.Modal.refresh(overlayId) so its new body
 * gets them again.
 *
 * While open, the dialog is shown in the layer at the end of the body (see Layer): the element of
 * the Modal, its markup id and classes kept, moves there with the overlay, so that no element of
 * the page around it, such as a panel of a tabbed panel, covers it or cuts it off. It comes back
 * to its place just before an update of the page replaces it, closing the dialog, and goes away
 * with its place when an update replaces an element around it; a dialog opened and closed in the
 * browser alone, with attach and detach, comes back to its place when it is detached. A Modal
 * inside a form stays where it is, as the fields of its dialog have to stay in the form to be
 * posted with it.
 */

import { onRemoving } from '../host.js';
import { Layer, type RaisedElement } from '../layer.js';
import { isModified, MODAL_CLASSES, ModalDialog, type ModalOptions } from '../modal.js';
import type { ScrollbarHandle } from '../scrollbar.js';
import { useWicketHost, wicket } from './host.js';

interface ScrollbarGlobal {
	attach(element: HTMLElement): ScrollbarHandle | undefined;
}

const dialogs = new Map<string, ModalDialog>();

/** The elements of the open dialogs in the layer, by the markup id of their overlay. */
const raised = new Map<string, RaisedElement>();

/**
 * Labels a dialog by its title, if it has one with an id.
 *
 * @param overlay the overlay of the dialog
 */
function labelByTitle(overlay: HTMLElement): void {
	const title = overlay.querySelector('.' + MODAL_CLASSES.title);
	if (title?.id) {
		overlay.querySelector('.' + MODAL_CLASSES.dialog)?.setAttribute('aria-labelledby',
			title.id);
	}
}

/**
 * Shows the element of a Modal, the parent of its overlay, in the layer at the end of the body,
 * unless it is inside a form, whose fields have to stay in it.
 *
 * @param overlay the overlay of the open dialog
 * @param onGone called when an update of the page removed the place of the Modal
 */
function raise(overlay: HTMLElement, onGone: () => void): RaisedElement | null {
	const element = overlay.parentElement;
	return element?.id && !element.closest('form') ? Layer.raise(element, { onGone }) : null;
}

const WicketModal = {

	/**
	 * Gives an open dialog its behaviors.
	 *
	 * @param id the markup id of the overlay
	 * @param options how the dialog behaves; onClose asks the server to close it
	 */
	attach(id: string, options: ModalOptions): void {
		WicketModal.detach(id);
		const overlay = document.getElementById(id);
		if (!overlay) {
			return;
		}
		labelByTitle(overlay);
		const element = raise(overlay, () => {
			if (dialogs.get(id)?.overlay === overlay) {
				WicketModal.detach(id);
			}
		});
		if (element) {
			raised.set(id, element);
		}
		const modal = new ModalDialog(overlay, options);
		dialogs.set(id, modal);
		onRemoving(overlay, () => {
			if (dialogs.get(id) === modal) {
				WicketModal.detach(id);
			}
		});
	},

	/**
	 * Takes in the parts of an open dialog that an Ajax update put in place of the old ones, as
	 * a content repainting itself does: its new body gets its scroll bars, its title labels it.
	 *
	 * @param id the markup id of the overlay
	 */
	refresh(id: string): void {
		const overlay = document.getElementById(id);
		if (overlay) {
			labelByTitle(overlay);
		}
		dialogs.get(id)?.refresh();
	},

	/**
	 * @param id the markup id of the overlay
	 * @returns the behaviors of the dialog open there, if any
	 */
	of(id: string): ModalDialog | undefined {
		return dialogs.get(id);
	},

	/**
	 * Asks to close a dialog, as its close button does, if canClose lets it.
	 *
	 * @param id the markup id of the overlay
	 * @returns whether the dialog is being closed
	 */
	requestClose(id: string): boolean {
		return dialogs.get(id)?.requestClose() ?? false;
	},

	/** Whether the user changed a field in a container since it was rendered, for canClose. */
	isModified,

	/**
	 * Stops the behaviors of a dialog, gives the focus back, and puts the element of the dialog
	 * back in its place if it is still in the layer, as it is when the dialog was closed in the
	 * browser alone.
	 *
	 * @param id the markup id of the overlay
	 */
	detach(id: string): void {
		dialogs.get(id)?.destroy();
		dialogs.delete(id);
		raised.get(id)?.lower();
		raised.delete(id);
	}
};

const Wicket = wicket();
if (Wicket.Modal === undefined) {
	useWicketHost();
	ModalDialog.attachScrollbar = (body) =>
		(window.Wicket?.Scrollbar as ScrollbarGlobal | undefined)?.attach(body);
	Wicket.Modal = WicketModal;
}
if (Wicket.Layer === undefined) {
	Wicket.Layer = Layer;
}
