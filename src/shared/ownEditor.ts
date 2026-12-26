import { saveSetting, readSetting, settingsPath } from "./settings.ts";

// El editor del usuario, frente al que trae qode. Se elige con /editor.

const KEY = "editor";

export interface OwnEditor {
    // Su id en el catálogo de la extensión `editor`; sin él, el del sistema.
    id?: string;
    // Editar siempre con él, y no con el de qode.
    always: boolean;
}

// Un cambio que no se pudo guardar: vale hasta cerrar qode.
let unsaved: OwnEditor | undefined;

export function readOwnEditor(path = settingsPath()): OwnEditor {
    if (unsaved) {
        return unsaved;
    }
    const value = readSetting(path, KEY);
    const { id, always } = (typeof value === "object" && value !== null ? value : {}) as Record<string, unknown>;
    return { ...(typeof id === "string" && { id }), always: always === true };
}

/** Falla si no se puede guardar, pero entonces vale igual hasta cerrar qode. */
export function saveOwnEditor(picked: OwnEditor, path = settingsPath()) {
    unsaved = picked;
    saveSetting(path, KEY, picked);
    unsaved = undefined;
}
