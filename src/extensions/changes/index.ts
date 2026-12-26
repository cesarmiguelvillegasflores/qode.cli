import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { EDIT_EVENT, SAVED_EVENT, SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { EditNotice, SavedNotice, ShowChangesNotice } from "../../shared/files.ts";
import { CHANGES_KEY } from "../../shared/shortcuts.ts";
import { readTrees, readWhole, addUp } from "../../shared/changes.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { requestsOf } from "../../shared/edits.ts";
import { editFile } from "../../shared/editor/file.ts";
import { read } from "../../shared/editor/disk.ts";
import { readOwnEditor } from "../../shared/ownEditor.ts";
import { texts as editorTexts } from "../../shared/editor/texts.ts";
import { LAZYGIT_EVENT, REPOSITORY_EVENT } from "../../shared/git.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { reservedColumns } from "../../shared/side.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { query } from "./query.ts";
import { Guide } from "./guide.ts";
import type { Host } from "./guide.ts";
import type { Selectable } from "./list.ts";
import { MemoryEntry } from "./recall.ts";
import { createRepository, canBeCreated } from "./repository.ts";
import { texts } from "./texts.ts";
import { View } from "./view.ts";

// Fuera de la extensión, que pi vuelve a crear con cada sesión: dura lo que qode abierto.
const memoryEntry = new MemoryEntry();

// Lo que hay sin confirmar en git, con el diff de cada archivo: /qode:changes o
// Ctrl+R.
export function changes(pi: ExtensionAPI) {
    let isOpen = false;
    let context: ExtensionContext | undefined;
    let view: View | undefined;
    // null en la vista abierta, y si ya saludó desde que se abrió qode.
    let guide: Guide | undefined;
    let greeted = false;

    async function open(ctx: ExtensionContext, path?: string) {
        if (isOpen) {
            return;
        }
        isOpen = true;
        try {
            await show(ctx, path);
        } catch (error) {
            ctx.ui.notify(
                texts().failure(escapeLine(error instanceof Error ? error.message : String(error))),
                "error",
            );
        } finally {
            view = undefined;
            isOpen = false;
        }
    }

    // Sin git no hay con qué comparar. Se crea solo si el usuario lo elige.
    async function offerRepository(ctx: ExtensionContext) {
        if (ctx.mode !== "tui" || !canBeCreated(ctx.cwd)) {
            return false;
        }
        const t = texts();
        const options = [t.createRepo, t.doNotCreateRepo];
        const chosen = await ctx.ui.select(t.offerRepo(escapeLine(abbreviateFolder(ctx.cwd))), options);
        if (chosen !== t.createRepo) {
            return false;
        }
        if (!(await createRepository(pi.exec.bind(pi), ctx.cwd))) {
            throw new Error(t.repoFailed);
        }
        pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
        ctx.ui.notify(t.repoCreated, "info");
        return true;
    }

    // Con `ruta` (absoluta), directamente los cambios de ese archivo.
    async function show(ctx: ExtensionContext, path?: string) {
        const execute = pi.exec.bind(pi);
        let trees = await readTrees(execute, ctx.cwd);
        if (!trees && path === undefined && (await offerRepository(ctx))) {
            trees = await readTrees(execute, ctx.cwd);
        }
        const files = trees?.flatMap(({ changes }) => changes.files) ?? [];
        const t = texts();
        const hasChanges = trees?.some(({ changes }) =>
            changes.files.some((file) => join(changes.root, file.path) === path),
        );
        if (path !== undefined && !hasChanges) {
            // Se confirmó mientras tanto: ya no hay cambios que enseñar.
            pi.events.emit(EDIT_EVENT, { path } satisfies EditNotice);
            return;
        }
        if (!trees || files.length === 0) {
            ctx.ui.notify(trees ? t.noChanges : t.noGit, "info");
            return;
        }
        if (ctx.mode !== "tui") {
            const { more, less } = addUp(files);
            ctx.ui.notify(t.summary(files.length, more, less), "info");
            return;
        }
        const currentTui = getTui(ctx);
        const reservation = reservedColumns();
        const openEditor = async (
            theme: Theme,
            redraw: () => void,
            { file, path }: Selectable,
            line: number | undefined,
            close: () => void,
        ) => {
            const wasRead = await read(path);
            if ("reason" in wasRead) {
                return texts().notEditable(editorTexts().reasons[wasRead.reason]);
            }
            return editFile(wasRead, {
                path,
                visible: file.path,
                line,
                theme,
                redraw,
                close,
                onSave: () => pi.events.emit(SAVED_EVENT, { path } satisfies SavedNotice),
            });
        };
        guide = undefined;
        await ctx.ui.custom<void>(
            (tui, theme, _keys, terminate) => {
                const editor = findContainer(tui)?.children.find(isEditor);
                const redraw = () => tui.requestRender();
                const createGuide = (host: Host) =>
                    (guide = new Guide(
                        {
                            tui,
                            topic: () => ctx.ui.theme,
                            memoryEntry,
                            greet: !greeted,
                            onGreet: () => (greeted = true),
                            query: (requested, signal) => query(ctx, requested, signal),
                            requestsOf: (file) =>
                                requestsOf(ctx.sessionManager.getBranch(), ctx.cwd, file),
                        },
                        host,
                    ));
                view = new View({
                    // En una lección de la ayuda, null ya está en pantalla.
                    ...(reservation === 0 && { createGuide }),
                    trees,
                    initial: path,
                    openEditor: (...requested) => openEditor(theme, redraw, ...requested),
                    openInItsOwn: ({ path }, line) =>
                        pi.events.emit(EDIT_EVENT, {
                            path,
                            ...(line !== undefined && { line }),
                            inItsOwn: true,
                            announce: (text) => view?.announce(text),
                        } satisfies EditNotice),
                    alwaysInItsOwn: () => readOwnEditor().always,
                    reread: () => readTrees(execute, ctx.cwd),
                    readDiff: ({ changes, file }) => readWhole(execute, changes, file),
                    colorize: (file, text) => {
                        const syntax = getLanguageFromPath(file);
                        return syntax ? highlightCode(text, syntax) : [];
                    },
                    copy: (text) => void copyToClipboard(text).catch(() => {}),
                    theme,
                    terminalRows: () => tui.terminal.rows,
                    border: (text) => editor?.borderColor?.(text) ?? text,
                    redraw,
                    openLazygit: () => pi.events.emit(LAZYGIT_EVENT, undefined),
                    close: () => terminate(),
                });
                return view;
            },
            {
                overlay: true,
                // Con la vista ya puesta, null queda delante.
                onHandle: () => guide?.appear(),
                overlayOptions: {
                    // A pantalla completa. Durante una lección de la ayuda, null va
                    // a su izquierda.
                    anchor: "top-right",
                    width: reservation === 0 ? "100%" : Math.max(1, currentTui.terminal.columns - reservation),
                    visible: noQuestions(currentTui),
                },
            },
        );
    }

    pi.events.on(SHOW_CHANGES_EVENT, (data) => {
        // Con un clic se puede pedir también durante una pregunta.
        if (context && noQuestions(getTui(context))()) {
            void open(context, (data as ShowChangesNotice).path);
        }
    });
    // Al volver de lazygit o del editor del usuario, por ejemplo.
    pi.events.on(REPOSITORY_EVENT, () => void view?.reread());
    pi.on("session_shutdown", () => {
        context = undefined;
        guide?.close();
    });

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }
        context = ctx;
        const tui = getTui(ctx);
        ctx.ui.onTerminalInput((data) => {
            // En los menús las teclas son suyas: en /resume renombra.
            if (
                !matchesKey(data, CHANGES_KEY) ||
                isKeyRelease(data) ||
                !isEditor(focusedComponent(tui))
            ) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void open(ctx);
            }
            return { consume: true };
        });
    });

    function register() {
        pi.registerCommand("qode:changes", {
            description: texts().description,
            handler: (_args, ctx) => open(ctx),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
