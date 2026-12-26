import { getKeybindings } from "@earendil-works/pi-tui";
import type { Keybinding, KeybindingsManager, KeyId } from "@earendil-works/pi-tui";
import { createTexts } from "./language.ts";

// Abre el menú de comandos (extensión `comandos`); la pantalla de inicio lo
// anuncia.
export const COMMANDS_SHORTCUT = "ctrl+p" satisfies KeyId;

// Abren el panel de atajos (extensión `atajos`); el menú de comandos los anuncia.
export const SHORTCUTS_KEYS: readonly KeyId[] = ["ctrl+k", "f1"];

// Abre la ayuda con null (extensión `ayuda`). Pi no la usa, pero en las
// terminales antiguas llega igual que Retroceso: ver ayuda/tecla.ts.
export const HELP_SHORTCUT = "ctrl+h" satisfies KeyId;

// Suben y bajan el nivel de razonamiento (extensión `razonamiento`).
export const MORE_THINKING_KEY = "shift+up" satisfies KeyId;
export const LESS_THINKING_KEY = "shift+down" satisfies KeyId;
export const THINKING_KEYS: readonly KeyId[] = [
    MORE_THINKING_KEY,
    LESS_THINKING_KEY,
];

// Pasa al siguiente modo: plan, manual o auto (extensión `modos`).
export const MODE_KEY = "shift+tab" satisfies KeyId;

// Abre los cambios sin confirmar (extensión `cambios`). Pi solo la usa dentro de
// /resume, para renombrar.
export const CHANGES_KEY = "ctrl+r" satisfies KeyId;

// Dentro de los cambios, le pide a null que explique el archivo elegido.
export const NULL_KEY = "ctrl+n" satisfies KeyId;

// También ahí, lo abre en el editor del usuario (extensión `editor`).
export const EDITOR_KEY = "ctrl+e" satisfies KeyId;

// Le da el teclado al panel de cambios de la derecha (extensión `lateral`).
export const CHANGES_PANEL_KEY = "alt+a" satisfies KeyId;

// Abre las sesiones del proyecto (extensión `sesiones`).
export const SESSIONS_KEY = "alt+r" satisfies KeyId;

// Abre los procesos en segundo plano (extensión `procesos`). Alt+P es de Pi en WSL.
export const PROCESSES_KEY = "alt+s" satisfies KeyId;

// Abre lazygit (extensión `lazygit`), también desde los cambios.
export const LAZYGIT_KEY = "alt+g" satisfies KeyId;

// Las teclas de fábrica de Pi que qode quita a sus acciones: porque las usa él
// o porque las cambia por otras, que Pi anuncia entonces en sus menús.
const CHANGED: [action: string, key: KeyId, newOnes: readonly KeyId[]][] = [
    ["app.model.cycleForward", COMMANDS_SHORTCUT, []],
    ["tui.editor.deleteToLineEnd", "ctrl+k", []],
    ["app.thinking.cycle", MODE_KEY, THINKING_KEYS],
];

// Aplica esos cambios, para que el panel de atajos no anuncie una tecla dos
// veces ni una que ya no sirve. Solo en memoria: keybindings.json no se toca, y
// si el usuario puso además otra tecla a la acción, la conserva. Hay que
// llamarla en cada tecla, antes de leerlas: /reload relee keybindings.json tras
// session_start.
export function releaseKeys(keys: KeybindingsManager) {
    for (const [action, key, newOnes] of CHANGED) {
        const currentOnes = keys.getKeys(action as Keybinding);
        const freeItems = currentOnes.filter((current) => current.toLowerCase() !== key);
        if (freeItems.length < currentOnes.length) {
            keys.setUserBindings({ ...keys.getUserBindings(), [action]: [...freeItems, ...newOnes] });
        }
    }
}

const ARROWS = { up: "↑", down: "↓", left: "←", right: "→", escape: "esc" };

// Las teclas que cambian de nombre con el idioma. Las demás (ctrl, alt, tab…)
// se llaman igual.
const names = createTexts<Record<string, string>>({
    en: { ...ARROWS, pageup: "pgup", pagedown: "pgdn", delete: "del" },
    es: {
        ...ARROWS,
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
export function keyName(key: string) {
    return key
        .split("+")
        .map((part) => names()[part.toLowerCase()] ?? part)
        .join("+");
}

// Las teclas de una acción de Pi, que el usuario puede cambiar en
// keybindings.json.
export function actionKeys(action: string) {
    return getKeybindings().getKeys(action as Keybinding);
}
