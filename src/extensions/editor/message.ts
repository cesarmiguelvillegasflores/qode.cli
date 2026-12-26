import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { readOwnEditor } from "../../shared/ownEditor.ts";
import { thisMachine, installed } from "./catalog.ts";

const fromPi = SettingsManager.prototype.getExternalEditorCommand;

/**
 * Pi escribe el mensaje en otro editor con Ctrl+G: aquí, en el elegido con /editor. Sin
 * elegir ninguno, o si ya no está, en el que use Pi. No escribe en settings.json.
 */
export function writeInChosen(machine = thisMachine, picked = readOwnEditor) {
    SettingsManager.prototype.getExternalEditorCommand = function (this: SettingsManager) {
        const editor = installed(picked().id, machine());
        return editor?.forWaiting ?? fromPi.call(this);
    };
}
