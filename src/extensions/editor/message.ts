import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { readOwnEditor } from "../../shared/ownEditor.ts";
import { thisMachine, installed } from "./catalog.ts";

const fromPi = SettingsManager.prototype.getExternalEditorCommand;

/**
 * Pi writes the message in another editor with Ctrl+G: here, in the one chosen with /editor.
 * With none chosen, or if it is gone, in the one pi uses. It does not write to settings.json.
 */
export function writeInChosen(machine = thisMachine, picked = readOwnEditor) {
    SettingsManager.prototype.getExternalEditorCommand = function (this: SettingsManager) {
        const editor = installed(picked().id, machine());
        return editor?.forWaiting ?? fromPi.call(this);
    };
}
