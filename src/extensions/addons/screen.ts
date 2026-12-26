import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Markdown } from "@earendil-works/pi-tui";
import { Browser } from "../../shared/browser.ts";
import type { BrowserItem, BrowserOptions } from "../../shared/browser.ts";
import { ADDONS_KEY } from "../../shared/shortcuts.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, getTui, isEditor, noQuestions } from "../../shared/tui.ts";

export interface Listing<T extends BrowserItem> {
    title: string;
    items: T[];
    // What the chosen one says on the right, in Markdown.
    markdown: (item: T) => string;
    texts: BrowserOptions<T>["texts"];
    picked?: string | undefined;
    note?: string | undefined;
}

// The full screen of the add-ons and of the store. Returns the item chosen with Enter, or
// undefined if it was closed.
export function browse<T extends BrowserItem>(ctx: ExtensionContext, { markdown, ...listing }: Listing<T>) {
    const current = getTui(ctx);
    makeTransparent(current);
    return ctx.ui.custom<T | undefined>(
        (tui, theme, _keys, terminate) => {
            const editor = findContainer(tui)?.children.find(isEditor);
            return new Browser<T>({
                ...listing,
                content: (item, width) => new Markdown(markdown(item), 0, 0, getMarkdownTheme()).render(width),
                choose: (item) => terminate(item),
                closeKeys: [ADDONS_KEY],
                theme,
                terminalRows: () => tui.terminal.rows,
                border: (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                redraw: () => tui.requestRender(),
                close: () => terminate(undefined),
            });
        },
        {
            overlay: true,
            overlayOptions: { anchor: "top-left", width: "100%", visible: noQuestions(current) },
        },
    );
}
