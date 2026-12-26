// Lo que las extensiones se piden sobre los archivos del proyecto, por el bus de
// eventos de Pi (`pi.events`). Las rutas son absolutas.

// Ver sus cambios sin confirmar (extensión `cambios`); sin ruta, la lista.
export const SHOW_CHANGES_EVENT = "qode:show-changes";
export interface ShowChangesNotice {
    path?: string;
}

// Abrirlo para editarlo (extensión `editor`), en esa línea, desde 1.
export const EDIT_EVENT = "qode:edit";
export interface EditNotice {
    path: string;
    line?: number;
    // Con el editor del usuario, aunque prefiera el de qode.
    inItsOwn?: boolean;
    // Dónde se dice lo que pase; si no, en el chat.
    announce?: (text: string) => void;
}

// El usuario lo guardó desde el editor.
export const SAVED_EVENT = "qode:saved";
export interface SavedNotice {
    path: string;
}
