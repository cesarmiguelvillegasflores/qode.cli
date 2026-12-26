import { guardarAjuste, leerAjuste, rutaDeAjustes } from "./settings.ts";

// El editor del usuario, frente al que trae qode. Se elige con /editor.

const CLAVE = "editor";

export interface EditorPropio {
    // Su id en el catálogo de la extensión `editor`; sin él, el del sistema.
    id?: string;
    // Editar siempre con él, y no con el de qode.
    siempre: boolean;
}

// Un cambio que no se pudo guardar: vale hasta cerrar qode.
let sinGuardar: EditorPropio | undefined;

export function leerEditorPropio(ruta = rutaDeAjustes()): EditorPropio {
    if (sinGuardar) {
        return sinGuardar;
    }
    const valor = leerAjuste(ruta, CLAVE);
    const { id, siempre } = (typeof valor === "object" && valor !== null ? valor : {}) as Record<string, unknown>;
    return { ...(typeof id === "string" && { id }), siempre: siempre === true };
}

/** Falla si no se puede guardar, pero entonces vale igual hasta cerrar qode. */
export function guardarEditorPropio(elegido: EditorPropio, ruta = rutaDeAjustes()) {
    sinGuardar = elegido;
    guardarAjuste(ruta, CLAVE, elegido);
    sinGuardar = undefined;
}
