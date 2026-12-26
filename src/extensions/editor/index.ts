import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { EDIT_EVENT, SAVED_EVENT } from "../../shared/files.ts";
import type { EditNotice, SavedNotice } from "../../shared/files.ts";
import { editFile } from "../../shared/editor/file.ts";
import { read } from "../../shared/editor/disk.ts";
import { texts } from "../../shared/editor/texts.ts";
import { readOwnEditor } from "../../shared/ownEditor.ts";
import { scrollX } from "../../shared/side.ts";
import { visiblePath } from "../../shared/paths.ts";
import { escapeLine } from "../../shared/text.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { EDITOR_WIDTH, Panel } from "./panel.ts";
import { ownEditor } from "./own.ts";

// Edita un archivo en un panel. Lo abre `cambios` con `EVENTO_EDITAR` cuando el
// archivo no tiene cambios; los que sí, los edita en su vista, salvo que el usuario
// quiera su editor (`propio.ts`). El editor de Pi no
// sirve: cambia los tabuladores y los finales de línea de lo que edita.
export function editor(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    let isOpen = false;
    const openInItsOwn = ownEditor(pi);
    // Los que guardó el usuario desde el último mensaje.
    const savedItems = new Set<string>();

    pi.on("session_start", (_e, ctx) => {
        context = ctx.mode === "tui" ? ctx : undefined;
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });

    // También los guardados desde la vista de cambios.
    pi.events.on(SAVED_EVENT, (data) => {
        if (context) {
            savedItems.add(visiblePath((data as SavedNotice).path, context.cwd));
        }
    });

    // El agente cree que los archivos siguen como los dejó.
    pi.on("before_agent_start", () => {
        if (savedItems.size === 0) {
            return undefined;
        }
        const paths = [...savedItems].map((path) => `- ${JSON.stringify(path)}`).join("\n");
        savedItems.clear();
        return {
            message: {
                customType: "qode-edited-files",
                content:
                    `The user edited these files by hand since your last turn. Read them again before you change them, and keep their edits:\n${paths}`,
                display: false,
            },
        };
    });

    pi.events.on(EDIT_EVENT, (data) => {
        const ctx = context;
        if (!ctx || isOpen) {
            return;
        }
        isOpen = true;
        const notice = data as EditNotice;
        (notice.inItsOwn || readOwnEditor().always ? openInItsOwn : edit)(ctx, notice)
            .catch((error: unknown) => {
                const message = error instanceof Error ? error.message : String(error);
                ctx.ui.notify(texts().failure(escapeLine(message)), "error");
            })
            .finally(() => {
                isOpen = false;
            });
    });

    async function edit(ctx: ExtensionContext, { path, line }: EditNotice) {
        const wasRead = await read(path);
        const visible = visiblePath(path, ctx.cwd);
        if ("reason" in wasRead) {
            const t = texts();
            ctx.ui.notify(t.doesNotOpen(escapeLine(visible), t.reasons[wasRead.reason]), "warning");
            return;
        }
        const currentTui = getTui(ctx);
        makeTransparent(currentTui);
        let release = () => {};
        try {
            await ctx.ui.custom<void>(
                (tui, theme, _keys, terminate) => {
                    const chat = findContainer(tui)?.children.find(isEditor);
                    const isOpen = editFile(wasRead, {
                        path,
                        visible,
                        line,
                        theme,
                        redraw: () => tui.requestRender(),
                        close: () => terminate(),
                        onSave: () => pi.events.emit(SAVED_EVENT, { path } satisfies SavedNotice),
                    });
                    release = isOpen.release;
                    return new Panel({
                        editor: isOpen.editor,
                        terminalRows: () => tui.terminal.rows,
                        border: (text) => chat?.borderColor?.(text) ?? text,
                    });
                },
                {
                    overlay: true,
                    overlayOptions: {
                        anchor: "center",
                        width: EDITOR_WIDTH,
                        visible: noQuestions(currentTui),
                        // Durante una lección de la ayuda, null va a su izquierda.
                        offsetX: scrollX(EDITOR_WIDTH, currentTui.terminal.columns),
                    },
                },
            );
        } finally {
            release();
        }
    }
}
