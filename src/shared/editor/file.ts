import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { save, read } from "./disk.ts";
import type { ReadResult } from "./disk.ts";
import { Editor } from "./editor.ts";

// Cada cuánto se mira si el archivo cambió por fuera.
const EVERY = 1500;

export interface Options {
    path: string;
    // Como se enseña, sin escapar.
    visible: string;
    line?: number | undefined;
    theme: Theme;
    redraw: () => void;
    close: () => void;
    onSave: () => void;
}

export interface OpenEditor {
    editor: Editor;
    // Hay que llamarla siempre al dejar de usarlo.
    release: () => void;
}

/** Un editor para lo que `leer()` leyó de ese archivo, que guarda en él y lo vigila. */
export function editFile(wasRead: ReadResult, options: Options): OpenEditor {
    const { path, visible, line, theme, redraw, close, onSave } = options;
    let { bytes } = wasRead;
    const syntax = getLanguageFromPath(path);
    const editor = new Editor({
        path: visible,
        content: wasRead.content,
        line,
        save: async (content, force) => {
            const result = await save(path, content, bytes, force);
            if (result.kind === "saved") {
                bytes = result.bytes;
                onSave();
            }
            return result;
        },
        // Lo nuevo del disco pasa a ser lo que se está editando.
        reload: async () => {
            const added = await read(path);
            if ("reason" in added) {
                return undefined;
            }
            bytes = added.bytes;
            return added.content;
        },
        colorize: (text) => (syntax ? highlightCode(text, syntax) : []),
        copy: (text) => void copyToClipboard(text).catch(() => {}),
        theme,
        redraw,
        close,
    });

    // Con cambios propios se avisa una vez, y al guardar se pregunta.
    let warned: Buffer | undefined;
    let looking = false;
    const watch = setInterval(async () => {
        if (looking) {
            return;
        }
        looking = true;
        const knownItems = bytes;
        const added = await read(path);
        looking = false;
        // Mientras se leía pudo guardarse o recargarse.
        if ("reason" in added || bytes !== knownItems || added.bytes.equals(bytes) || warned?.equals(added.bytes)) {
            return;
        }
        if (editor.modified) {
            warned = added.bytes;
        } else {
            bytes = added.bytes;
        }
        editor.externalChange(added.content);
    }, EVERY);
    watch.unref();

    return {
        editor,
        release: () => {
            clearInterval(watch);
            editor.dispose();
        },
    };
}
