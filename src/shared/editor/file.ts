import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { save, read } from "./disk.ts";
import type { ReadResult } from "./disk.ts";
import { Editor } from "./editor.ts";

// How often the file is checked for outside changes.
const EVERY = 1500;

export interface Options {
    path: string;
    // As it is shown, unescaped.
    visible: string;
    line?: number | undefined;
    theme: Theme;
    redraw: () => void;
    close: () => void;
    onSave: () => void;
}

export interface OpenEditor {
    editor: Editor;
    // Must always be called when done with it.
    release: () => void;
}

/** An editor for what `read()` read from that file, which saves into it and watches it. */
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
        // What is new on disk becomes what is being edited.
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

    // With changes of our own it warns once, and asks on saving.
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
        // While it was being read it may have been saved or reloaded.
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
