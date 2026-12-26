import { matchesKey } from "@earendil-works/pi-tui";
import { HELP_SHORTCUT } from "../../shared/shortcuts.ts";

// Si `datos` es Ctrl+H. En las terminales sin el protocolo de teclado de kitty,
// Ctrl+H y Retroceso envían el mismo byte (0x08), y en Windows Terminal es
// Ctrl+Retroceso: ese byte solo cuenta como Ctrl+H con el campo de texto vacío,
// donde Retroceso no haría nada, y fuera de Windows Terminal.
export function isHelpKey(data: string, emptyField: boolean, environment: NodeJS.ProcessEnv) {
    if (!matchesKey(data, HELP_SHORTCUT)) {
        return false;
    }
    return data !== "\x08" || (emptyField && !environment.WT_SESSION);
}
