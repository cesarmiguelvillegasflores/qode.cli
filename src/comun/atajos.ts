import { getKeybindings } from "@earendil-works/pi-tui";
import type { Keybinding, KeyId } from "@earendil-works/pi-tui";
import { crearTextos } from "./idioma.ts";

// Abre el menú de comandos (extensión `comandos`); la pantalla de inicio lo
// anuncia.
export const ATAJO_COMANDOS = "ctrl+p" satisfies KeyId;

// Abre el panel de atajos (extensión `atajos`); el menú de comandos lo anuncia.
export const ATAJO_ATAJOS = "f1" satisfies KeyId;

const FLECHAS = { up: "↑", down: "↓", left: "←", right: "→", escape: "esc" };

// Las teclas que cambian de nombre con el idioma. Las demás (ctrl, alt, tab…)
// se llaman igual.
const nombres = crearTextos<Record<string, string>>({
    en: { ...FLECHAS, pageup: "pgup", pagedown: "pgdn", delete: "del" },
    es: {
        ...FLECHAS,
        pageup: "repág",
        pagedown: "avpág",
        home: "inicio",
        end: "fin",
        delete: "supr",
        backspace: "retroceso",
        space: "espacio",
    },
});

// Cómo se muestra una tecla de Pi: «ctrl+left» es «ctrl+←».
export function nombreDeTecla(tecla: string) {
    return tecla
        .split("+")
        .map((parte) => nombres()[parte.toLowerCase()] ?? parte)
        .join("+");
}

// Las teclas de una acción de Pi, que el usuario puede cambiar en
// keybindings.json.
export function teclasDeAccion(accion: string) {
    return getKeybindings().getKeys(accion as Keybinding);
}
