import { matchesKey } from "@earendil-works/pi-tui";
import { ATAJO_AYUDA } from "../../shared/shortcuts.ts";

// Si `datos` es Ctrl+H. En las terminales sin el protocolo de teclado de kitty,
// Ctrl+H y Retroceso envían el mismo byte (0x08), y en Windows Terminal es
// Ctrl+Retroceso: ese byte solo cuenta como Ctrl+H con el campo de texto vacío,
// donde Retroceso no haría nada, y fuera de Windows Terminal.
export function esTeclaAyuda(datos: string, campoVacio: boolean, entorno: NodeJS.ProcessEnv) {
    if (!matchesKey(datos, ATAJO_AYUDA)) {
        return false;
    }
    return datos !== "\x08" || (campoVacio && !entorno.WT_SESSION);
}
