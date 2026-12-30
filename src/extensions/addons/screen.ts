import type { Component } from "@earendil-works/pi-tui";
import { getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { Markdown } from "@earendil-works/pi-tui";
import { Browser } from "../../shared/browser.ts";
import type { BrowserItem, BrowserOptions, Tabs } from "../../shared/browser.ts";
import { ADDONS_KEY } from "../../shared/shortcuts.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { findContainer, getTui, isEditor, noQuestions } from "../../shared/tui.ts";
import { createDwell } from "./dwell.ts";
import type { Load } from "./dwell.ts";

export interface Listing<T extends BrowserItem> {
    title: string;
    items: T[];
    // What the chosen one says on the right, in Markdown.
    markdown: (item: T) => string;
    // What brings the rest of what it says, once the user stops on it.
    missing?: ((item: T) => Load | undefined) | undefined;
    texts: BrowserOptions<T>["texts"];
    picked?: string | undefined;
    note?: string | undefined;
    tabs?: Omit<Tabs, "choose"> | undefined;
    // Only to be looked at: Enter goes to what the chosen one says.
    lookOnly?: boolean | undefined;
    // Told what is drawn, to keep it in view once it closes.
    shown?: (screen: Component) => void;
    // The list once more has arrived; the screen shows `items` meanwhile.
    later?: Promise<T[] | undefined> | undefined;
}

export type Chosen<T> = { item: T } | { tab: number } | undefined;

// The full screen of the add-ons and of what is looked at before installing. Returns the item
// chosen with Enter, another tab, or undefined if it was closed.
export function browse<T extends BrowserItem>(ctx: ExtensionContext, { markdown, missing, tabs, later, lookOnly, shown, ...listing }: Listing<T>) {
    const current = getTui(ctx);
    makeTransparent(current);
    return ctx.ui.custom<Chosen<T>>(
        (tui, theme, _keys, terminate) => {
            const editor = findContainer(tui)?.children.find(isEditor);
            let closed = false;
            const done = (chosen: Chosen<T>) => {
                closed = true;
                dwell?.stop();
                terminate(chosen);
            };
            const dwell =
                missing &&
                createDwell<T>(missing, () => {
                    browser.invalidate();
                    tui.requestRender();
                });
            const browser = new Browser<T>({
                ...listing,
                ...(tabs && { tabs: { ...tabs, choose: (tab) => done({ tab }) } }),
                content: (item, width) => new Markdown(markdown(item), 0, 0, getMarkdownTheme()).render(width),
                shows: dwell?.on,
                ...(!lookOnly && { choose: (item: T) => done({ item }) }),
                closeKeys: [ADDONS_KEY],
                theme,
                terminalRows: () => tui.terminal.rows,
                border: (text) => editor?.borderColor?.(text) ?? theme.fg("border", text),
                redraw: () => tui.requestRender(),
                close: () => done(undefined),
            });
            void later?.then((items) => {
                if (items && !closed) {
                    browser.replace(items);
                    tui.requestRender();
                }
            });
            shown?.(browser);
            return browser;
        },
        {
            overlay: true,
            overlayOptions: { anchor: "top-left", width: "100%", visible: noQuestions(current) },
        },
    );
}
