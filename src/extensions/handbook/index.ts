import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionAPI, ExtensionContext, Theme } from "@earendil-works/pi-coding-agent";
import { Markdown, isKeyRelease, isKeyRepeat, matchesKey, stripTerminalSequences } from "@earendil-works/pi-tui";
import { Browser } from "../../shared/browser.ts";
import { LANGUAGE_EVENT, currentLanguage } from "../../shared/language.ts";
import { DOCS_EVENT } from "../../shared/screens.ts";
import type { DocsNotice } from "../../shared/screens.ts";
import { DOCS_KEY } from "../../shared/shortcuts.ts";
import { escapeLine, escapeText } from "../../shared/text.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, getTui, isEditor, noQuestions, canOpenScreen, overQuestion } from "../../shared/tui.ts";
import { pageText, readIndex, sectionTitles } from "./pages.ts";
import type { Page } from "./pages.ts";
import { texts } from "./texts.ts";

// The documentation inside qode.cli (Alt+H, /qode:docs): the pages of `docs/`, in the user's
// language, with the list on the left and the chosen one on the right.
export function handbook(pi: ExtensionAPI) {
    let context: ExtensionContext | undefined;
    let isOpen = false;

    const notify = (ctx: ExtensionContext, message: string) => ctx.ui.notify(message, "error");

    function render(page: Page, width: number) {
        let text: string;
        try {
            text = pageText(page.file);
        } catch {
            return [texts().cannotRead];
        }
        return new Markdown(escapeText(text), 0, 0, getMarkdownTheme()).render(width);
    }

    // The line where the n-th `##` section is drawn.
    function sectionLine(page: Page, section: number, lines: readonly string[]) {
        const title = sectionTitles(pageText(page.file))[section - 1];
        const found = lines.findIndex((line) => stripTerminalSequences(line).replace(/^#+ /, "").trim() === title);
        return Math.max(0, found);
    }

    async function open(ctx: ExtensionContext, { page, section }: DocsNotice = {}) {
        if (ctx.mode !== "tui") {
            notify(ctx, texts().interactiveOnly);
            return;
        }
        if (isOpen) {
            return;
        }
        let pages: Page[];
        try {
            pages = readIndex(currentLanguage());
        } catch (error) {
            notify(ctx, escapeLine(error instanceof Error ? error.message : String(error)));
            return;
        }
        const wanted = page === undefined ? undefined : pages.find(({ id }) => id === page || id.endsWith(`/${page}`));
        if (page !== undefined && !wanted) {
            notify(ctx, texts().unknown(escapeLine(page)));
            return;
        }
        const current = getTui(ctx);
        makeTransparent(current);
        isOpen = true;
        try {
            await ctx.ui.custom<void>(
                (tui, theme: Theme, _keys, terminate) => {
                    const editor = findContainer(tui)?.children.find(isEditor);
                    return new Browser({
                        title: texts().title,
                        items: pages.map((each) => ({ ...each, group: each.section, title: each.title, page: each })),
                        content: (item, width) => render(item.page, width),
                        picked: wanted?.id,
                        reading: wanted !== undefined,
                        ...(wanted &&
                            section !== undefined && {
                                startLine: (lines: readonly string[]) => sectionLine(wanted, section, lines),
                            }),
                        texts: texts(),
                        closeKeys: [DOCS_KEY],
                        theme,
                        terminalRows: () => tui.terminal.rows,
                        border: (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                        redraw: () => tui.requestRender(),
                        close: () => terminate(),
                    });
                },
                {
                    overlay: true,
                    overlayOptions: { anchor: "top-left", width: "100%", visible: noQuestions(current) },
                },
            );
        } finally {
            isOpen = false;
        }
    }

    function register() {
        pi.registerCommand("qode:docs", {
            description: texts().description,
            getArgumentCompletions: (prefix) => {
                const written = prefix.trim();
                const matches = readIndex(currentLanguage()).filter(({ id }) => id.startsWith(written) && id !== written);
                return matches.length > 0
                    ? matches.map(({ id, title }) => ({ value: id, label: id, description: title }))
                    : null;
            },
            handler: (args, ctx) => open(ctx, args.trim() === "" ? {} : { page: args.trim() }),
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);

    pi.events.on(DOCS_EVENT, (data) => {
        if (context) {
            void open(context, data as DocsNotice);
        }
    });

    pi.on("session_start", (_event, ctx) => {
        context = ctx;
        if (ctx.mode !== "tui") {
            return;
        }
        ctx.ui.onTerminalInput((data) => {
            if (isKeyRelease(data) || !matchesKey(data, DOCS_KEY) || !canOpenScreen(getTui(ctx))) {
                return undefined;
            }
            if (!isKeyRepeat(data)) {
                void overQuestion(getTui(ctx), () => open(ctx));
            }
            return { consume: true };
        });
    });
    pi.on("session_shutdown", () => {
        context = undefined;
    });
}
