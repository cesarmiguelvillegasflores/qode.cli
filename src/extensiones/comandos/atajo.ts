import type { KeybindingsManager } from "@earendil-works/pi-tui";
import { ATAJO_COMANDOS } from "../../comun/atajos.ts";

const CAMBIAR_MODELO = "app.model.cycleForward";

// Quita el atajo del menú al cambio de modelo de Pi, para que /hotkeys no lo
// anuncie. Solo en memoria: keybindings.json no se toca, y si el usuario puso
// además otra tecla para cambiar de modelo, la conserva.
export function liberarAtajo(teclas: KeybindingsManager) {
    const actuales = teclas.getKeys(CAMBIAR_MODELO);
    const libres = actuales.filter((tecla) => tecla.toLowerCase() !== ATAJO_COMANDOS);
    if (libres.length < actuales.length) {
        teclas.setUserBindings({ ...teclas.getUserBindings(), [CAMBIAR_MODELO]: libres });
    }
}
