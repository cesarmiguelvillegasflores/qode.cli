import { SettingsManager } from "@earendil-works/pi-coding-agent";
import { leerEditorPropio } from "../../comun/editorPropio.ts";
import { esteEquipo, instalado } from "./catalogo.ts";

const dePi = SettingsManager.prototype.getExternalEditorCommand;

/**
 * Pi escribe el mensaje en otro editor con Ctrl+G: aquí, en el elegido con /editor. Sin
 * elegir ninguno, o si ya no está, en el que use Pi. No escribe en settings.json.
 */
export function escribirEnElElegido(equipo = esteEquipo, elegido = leerEditorPropio) {
    SettingsManager.prototype.getExternalEditorCommand = function (this: SettingsManager) {
        const editor = instalado(elegido().id, equipo());
        return editor?.paraEsperar ?? dePi.call(this);
    };
}
