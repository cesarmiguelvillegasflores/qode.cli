import { copyToClipboard, getLanguageFromPath, highlightCode } from "@earendil-works/pi-coding-agent";
import { join } from "node:path";
import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { isKeyRelease, isKeyRepeat, matchesKey } from "@earendil-works/pi-tui";
import { EDIT_EVENT, SAVED_EVENT, SHOW_CHANGES_EVENT } from "../../shared/files.ts";
import type { EditNotice, SavedNotice, ShowChangesNotice } from "../../shared/files.ts";
import { CHANGES_KEY } from "../../shared/shortcuts.ts";
import { readTrees, readWhole, addUp } from "../../shared/changes.ts";
import type { Tree } from "../../shared/changes.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { requestsOf } from "../../shared/edits.ts";
import { editFile } from "../../shared/editor/file.ts";
import { read } from "../../shared/editor/disk.ts";
import { readOwnEditor } from "../../shared/ownEditor.ts";
import { texts as editorTexts } from "../../shared/editor/texts.ts";
import { LAZYGIT_EVENT, REPOSITORY_EVENT } from "../../shared/git.ts";
import { offerRepository } from "../../shared/offerRepository.ts";
import { canBeCreated } from "../../shared/repository.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { reservedColumns } from "../../shared/side.ts";
import { escapeLine } from "../../shared/text.ts";
import { findContainer, focusedComponent, isEditor, getTui, noQuestions } from "../../shared/tui.ts";
import { comparisonsOf, markReviewed, readCompared } from "./comparison.ts";
import type { Comparison } from "./comparison.ts";
import { query } from "./query.ts";
import { Guide } from "./guide.ts";
import type { Host } from "./guide.ts";
import type { Selectable } from "./list.ts";
import { MemoryEntry } from "./recall.ts";
import { texts } from "./texts.ts";
import { View } from "./view.ts";

// Outside the extension, which pi creates again with each session: they last as long as qode is
// open.
const memoryEntry = new MemoryEntry();
let lastComparison: Comparison = "uncommitted";

const hasFiles = (trees: readonly Tree[] | undefined) => trees?.some(({ changes }) => changes.files.length > 0);

// What git has uncommitted, with each file's diff: /qode:changes or Ctrl+R.
export function changes(pi: ExtensionAPI) {
    let isOpen = false;
    let context: ExtensionContext | undefined;
    let view: View | undefined;
    // null in the open view, and whether it has greeted since qode was opened.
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

    // Without git there is nothing to compare with. It is created only if the user chooses it.
    async function offerFirst(ctx: ExtensionContext) {
        if (ctx.mode !== "tui" || !canBeCreated(ctx.cwd)) {
            return false;
        }
        const lead = texts().offerRepo(escapeLine(abbreviateFolder(ctx.cwd)));
        return (await offerRepository(pi, ctx, lead)) === "created";
    }

    // With `path` (absolute), straight to that file's changes.
    async function show(ctx: ExtensionContext, path?: string) {
        const execute = pi.exec.bind(pi);
        let trees = await readTrees(execute, ctx.cwd);
        if (!trees && path === undefined && (await offerFirst(ctx))) {
            trees = await readTrees(execute, ctx.cwd);
        }
        const t = texts();
        // A file asked for is one of the uncommitted ones. Otherwise it opens with the last
        // comparison chosen or, if that shows nothing, with one that does: after the agent's
        // commits nothing is uncommitted, and there is still something to review.
        const available = trees ? await comparisonsOf(execute, trees) : [];
        let compared: Comparison = "uncommitted";
        if (path === undefined && ctx.mode === "tui") {
            const wanted = [lastComparison, ...available].filter((each) => available.includes(each));
            for (const each of wanted) {
                const theirs = each === "uncommitted" ? trees : await readCompared(execute, ctx.cwd, each);
                if (hasFiles(theirs)) {
                    compared = each;
                    trees = theirs;
                    break;
                }
            }
        }
        const files = trees?.flatMap(({ changes }) => changes.files) ?? [];
        const hasChanges = trees?.some(({ changes }) =>
            changes.files.some((file) => join(changes.root, file.path) === path),
        );
        if (path !== undefined && !hasChanges) {
            // It was committed meanwhile: there are no changes left to show.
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
                    // In a help lesson, null is already on screen.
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
                    reread: (comparison) => readCompared(execute, ctx.cwd, comparison),
                    comparison: {
                        current: compared,
                        available,
                        chosen: (comparison) => (lastComparison = comparison),
                        markReviewed: () => markReviewed(execute, ctx.cwd),
                    },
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
                // With the view already up, null stays in front.
                onHandle: () => guide?.appear(),
                overlayOptions: {
                    // Full screen. During a help lesson, null goes to its left.
                    anchor: "top-right",
                    width: reservation === 0 ? "100%" : Math.max(1, currentTui.terminal.columns - reservation),
                    visible: noQuestions(currentTui),
                },
            },
        );
    }

    pi.events.on(SHOW_CHANGES_EVENT, (data) => {
        // A click can also ask for it during a question.
        if (context && noQuestions(getTui(context))()) {
            void open(context, (data as ShowChangesNotice).path);
        }
    });
    // When coming back from lazygit or the user's editor, for example.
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
            // In the menus the keys are theirs: in /resume it renames.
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
