import { getKeybindings } from "@earendil-works/pi-tui";
import type { Keybinding, KeybindingsManager, KeyId } from "@earendil-works/pi-tui";
import { crearTextos } from "./language.ts";

// Abre el menú de comandos (extensión `comandos`); la pantalla de inicio lo
// anuncia.
export const ATAJO_COMANDOS = "ctrl+p" satisfies KeyId;

// Abren el panel de atajos (extensión `atajos`); el menú de comandos los anuncia.
export const TECLAS_ATAJOS: readonly KeyId[] = ["ctrl+k", "f1"];

// Abre la ayuda con null (extensión `ayuda`). Pi no la usa, pero en las
// terminales antiguas llega igual que Retroceso: ver ayuda/tecla.ts.
export const ATAJO_AYUDA = "ctrl+h" satisfies KeyId;

// Suben y bajan el nivel de razonamiento (extensión `razonamiento`).
export const TECLA_MAS_RAZONAMIENTO = "shift+up" satisfies KeyId;
export const TECLA_MENOS_RAZONAMIENTO = "shift+down" satisfies KeyId;
export const TECLAS_RAZONAMIENTO: readonly KeyId[] = [
    TECLA_MAS_RAZONAMIENTO,
    TECLA_MENOS_RAZONAMIENTO,
];

// Pasa al siguiente modo: plan, manual o auto (extensión `modos`).
export const TECLA_MODO = "shift+tab" satisfies KeyId;

// Abre los cambios sin confirmar (extensión `cambios`). Pi solo la usa dentro de
// /resume, para renombrar.
export const TECLA_CAMBIOS = "ctrl+r" satisfies KeyId;

// Dentro de los cambios, le pide a null que explique el archivo elegido.
export const TECLA_NULL = "ctrl+n" satisfies KeyId;

// También ahí, lo abre en el editor del usuario (extensión `editor`).
export const TECLA_EDITOR = "ctrl+e" satisfies KeyId;

// Le da el teclado al panel de cambios de la derecha (extensión `lateral`).
export const TECLA_PANEL_CAMBIOS = "alt+a" satisfies KeyId;

// Abre las sesiones del proyecto (extensión `sesiones`).
export const TECLA_SESIONES = "alt+r" satisfies KeyId;

// Abre los procesos en segundo plano (extensión `procesos`). Alt+P es de Pi en WSL.
export const TECLA_PROCESOS = "alt+s" satisfies KeyId;

// Abre lazygit (extensión `lazygit`), también desde los cambios.
export const TECLA_LAZYGIT = "alt+g" satisfies KeyId;

// Las teclas de fábrica de Pi que qode quita a sus acciones: porque las usa él
// o porque las cambia por otras, que Pi anuncia entonces en sus menús.
const CAMBIADAS: [accion: string, tecla: KeyId, nuevas: readonly KeyId[]][] = [
    ["app.model.cycleForward", ATAJO_COMANDOS, []],
    ["tui.editor.deleteToLineEnd", "ctrl+k", []],
    ["app.thinking.cycle", TECLA_MODO, TECLAS_RAZONAMIENTO],
];

// Aplica esos cambios, para que el panel de atajos no anuncie una tecla dos
// veces ni una que ya no sirve. Solo en memoria: keybindings.json no se toca, y
// si el usuario puso además otra tecla a la acción, la conserva. Hay que
// llamarla en cada tecla, antes de leerlas: /reload relee keybindings.json tras
// session_start.
export function liberarTeclas(teclas: KeybindingsManager) {
    for (const [accion, tecla, nuevas] of CAMBIADAS) {
        const actuales = teclas.getKeys(accion as Keybinding);
        const libres = actuales.filter((actual) => actual.toLowerCase() !== tecla);
        if (libres.length < actuales.length) {
            teclas.setUserBindings({ ...teclas.getUserBindings(), [accion]: [...libres, ...nuevas] });
        }
    }
}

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
