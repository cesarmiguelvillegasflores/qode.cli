import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { MENU_WIDTH, Menu } from "../../shared/menu.ts";
import type { Item } from "../../shared/rows.ts";
import { scrollX } from "../../shared/side.ts";
import { makeTransparent } from "../../shared/transparency.ts";
import { getTui, noQuestions } from "../../shared/tui.ts";
import { texts } from "./texts.ts";

export interface Option<T> extends Item {
    value: T;
}

/** A list with search over the screen. Returns what was chosen, or undefined on leaving. */
export function pick<T>(ctx: ExtensionContext, items: Option<T>[], selected?: T) {
    const tui = getTui(ctx);
    makeTransparent(tui);
    return ctx.ui.custom<T | undefined>(
        (_tui, theme, _keys, terminate) =>
            new Menu<Option<T>>({
                id: "profiles",
                items,
                picked: Math.max(0, items.findIndex((item) => item.value === selected)),
                filter: (all, search) => {
                    const words = search.toLowerCase().split(/\s+/).filter(Boolean);
                    return words.length === 0
                        ? all
                        : all.filter(({ group, title, detail = "" }) =>
                              words.every((word) => `${group} ${title} ${detail}`.toLowerCase().includes(word)),
                          );
                },
                keysOf: () => [],
                texts: texts().menu,
                shortcuts: [],
                theme,
                terminalRows: () => tui.terminal.rows,
                border: (text) => theme.fg("borderAccent", text),
                onChoose: (item) => terminate(item.value),
                close: () => terminate(undefined),
            }),
        {
            overlay: true,
            overlayOptions: {
                anchor: "center",
                width: MENU_WIDTH,
                visible: noQuestions(tui),
                // During a help lesson, null goes to its left.
                offsetX: scrollX(MENU_WIDTH, tui.terminal.columns),
            },
        },
    );
}
