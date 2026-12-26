import { statSync, unwatchFile, watchFile } from "node:fs";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { fuzzyFilter } from "@earendil-works/pi-tui";
import { SAVED_EVENT } from "../../shared/files.ts";
import type { EditNotice, SavedNotice } from "../../shared/files.ts";
import { saveOwnEditor, readOwnEditor } from "../../shared/ownEditor.ts";
import type { OwnEditor } from "../../shared/ownEditor.ts";
import type { Item } from "../../shared/rows.ts";
import { REPOSITORY_EVENT } from "../../shared/git.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { scrollX } from "../../shared/side.ts";
import { MENU_WIDTH, Menu } from "../../shared/menu.ts";
import { visiblePath } from "../../shared/paths.ts";
import { openWindow, lendTerminal } from "../../shared/terminal.ts";
import { escapeLine } from "../../shared/text.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { fromSystem, thisMachine, installed, installedOnes } from "./catalog.ts";
import type { Editor } from "./catalog.ts";
import { writeWithoutFlush } from "./write.ts";
import { writeInChosen } from "./message.ts";
import { texts } from "./texts.ts";

const EVERY = 1000;

interface Row extends Item {
    // Sin él, el del sistema.
    editor?: Editor;
    always?: boolean;
}

/**
 * El editor del usuario: /editor lo elige, y la función que devuelve abre con él un
 * archivo. Uno de terminal la ocupa hasta que se cierra; uno con ventana se abre aparte.
 */
export function ownEditor(pi: ExtensionAPI) {
    writeInChosen();
    writeWithoutFlush();
    // Abiertos en una ventana: no se sabe cuándo se guardan.
    const watched = new Set<string>();

    const systemOne = () => fromSystem(thisMachine(), pi.getSettings().externalEditor);
    // Si se desinstaló el elegido, el del sistema.
    const picked = () => installed(readOwnEditor().id, thisMachine()) ?? systemOne();

    async function open(ctx: ExtensionContext, { path, line = 1, announce }: EditNotice) {
        const t = texts();
        const say = (text: string, kind: "info" | "warning" | "error") =>
            announce ? announce(text) : ctx.ui.notify(text, kind);
        const editor = picked();
        if (!editor) {
            say(t.noOne, "warning");
            return;
        }
        const before = markerOf(path);
        if (before === undefined) {
            say(t.isMissing(escapeLine(visiblePath(path, ctx.cwd))), "warning");
            return;
        }
        const program = { program: editor.program, args: editor.args(path, line), folder: ctx.cwd };
        const name = escapeLine(editor.name);
        const reportFailure = (failure: string | undefined) => {
            if (failure !== undefined) {
                say(t.failure(name, escapeLine(failure)), "error");
            }
        };
        if (editor.windowInfo) {
            watch(path, ctx.cwd);
            say(t.inWindow(name), "info");
            // Algunos no acaban hasta que se cierra la ventana.
            void openWindow(program).then(reportFailure);
            return;
        }
        const failure = await lendTerminal(getTui(ctx), program);
        if (markerOf(path) !== before) {
            pi.events.emit(SAVED_EVENT, { path } satisfies SavedNotice);
        }
        // Desde él se puede tocar cualquier otro archivo.
        pi.events.emit(REPOSITORY_EVENT, ctx.cwd);
        reportFailure(failure);
    }

    function watch(path: string, folder: string) {
        if (!watched.has(path)) {
            watched.add(path);
            watchFile(path, { interval: EVERY, persistent: false }, () => pi.events.emit(REPOSITORY_EVENT, folder));
        }
    }
    pi.on("session_shutdown", () => {
        watched.forEach((path) => unwatchFile(path));
        watched.clear();
    });

    function save(ctx: ExtensionContext, added: OwnEditor) {
        try {
            saveOwnEditor(added);
            return true;
        } catch (error) {
            ctx.ui.notify(texts().unsaved(escapeLine(error instanceof Error ? error.message : String(error))), "warning");
            return false;
        }
    }

    function use(ctx: ExtensionContext, editor: Editor | undefined) {
        const { always } = readOwnEditor();
        const name = (editor ?? systemOne())?.name;
        if (save(ctx, { ...(editor?.id !== undefined && { id: editor.id }), always }) && name !== undefined) {
            ctx.ui.notify(texts().picked(escapeLine(name)), "info");
        }
    }

    async function choose(ctx: ExtensionContext) {
        const currentTui = getTui(ctx);
        makeTransparent(currentTui);
        const options = installedOnes(thisMachine());
        const system = systemOne();
        const row = await ctx.ui.custom<Row | undefined>(
            (tui, theme, _keys, terminate) => {
                const chat = findContainer(tui)?.children.find(isEditor);
                const menu: Menu<Row> = new Menu<Row>({
                    id: "editors",
                    items: createRows(options, system),
                    filter: (rows, search) =>
                        search.trim() === "" ? rows : fuzzyFilter(rows, search, ({ title }) => title),
                    keysOf: () => [],
                    beside: ({ editor, always }) => {
                        const { id, always: isActive } = readOwnEditor();
                        if (always) {
                            const t = texts();
                            return isActive ? theme.fg("success", t.yes) : theme.fg("muted", t.no);
                        }
                        return editor?.id === id ? theme.fg("success", "✓") : "";
                    },
                    texts: texts().menu,
                    shortcuts: [],
                    theme,
                    terminalRows: () => tui.terminal.rows,
                    border: (text) => chat?.borderColor?.(text) ?? text,
                    onChoose: (row) => {
                        if (row.always) {
                            const current = readOwnEditor();
                            save(ctx, { ...current, always: !current.always });
                            tui.requestRender();
                        } else {
                            terminate(row);
                        }
                    },
                    close: () => terminate(undefined),
                });
                return menu;
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "center",
                    width: MENU_WIDTH,
                    visible: noQuestions(currentTui),
                    // Durante una lección de la ayuda, null va a su izquierda.
                    offsetX: scrollX(MENU_WIDTH, currentTui.terminal.columns),
                },
            },
        );
        if (row) {
            use(ctx, row.editor);
        }
    }

    function register() {
        pi.registerCommand("editor", {
            description: texts().description,
            handler: async (args, ctx) => {
                const id = args.trim();
                if (id === "") {
                    if (ctx.mode === "tui") {
                        await choose(ctx);
                    }
                    return;
                }
                const editor = installed(id, thisMachine());
                if (editor) {
                    use(ctx, editor);
                } else {
                    const valid = installedOnes(thisMachine()).map((candidate) => candidate.id).join(", ");
                    ctx.ui.notify(texts().unknown(escapeLine(id), valid), "error");
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    return open;
}

function createRows(options: readonly Editor[], system: Editor | undefined): Row[] {
    const t = texts();
    return [
        { group: t.groups.editors, title: t.system, ...(system && { detail: escapeLine(system.name) }) },
        ...options.map((editor): Row => ({
            group: t.groups.editors,
            title: editor.name,
            detail: editor.program,
            editor,
        })),
        { group: t.groups.mode, title: t.always, detail: t.alwaysDetail, always: true },
    ];
}

// Cambia al guardarlo. undefined si no está.
function markerOf(path: string) {
    try {
        const { mtimeMs, size, ino } = statSync(path);
        return `${mtimeMs} ${size} ${ino}`;
    } catch {
        return undefined;
    }
}
