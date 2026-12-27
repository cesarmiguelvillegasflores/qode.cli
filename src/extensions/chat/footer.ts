import { CustomEditor } from "@earendil-works/pi-coding-agent";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { stripTerminalSequences, truncateToWidth, visibleWidth } from "@earendil-works/pi-tui";
import type { EditorComponent } from "@earendil-works/pi-tui";
import { abbreviateFolder } from "../../shared/folder.ts";
import { wrapMethod } from "../../shared/wrap.ts";
import { MODE_STATUS } from "../../shared/mode.ts";

// The line below the chat: the mode and the statuses other extensions set with `setStatus()`.
// Without them it is empty, but still there: it is what null's feet rest on.
export function footerLine(statuses: ReadonlyMap<string, string>, width: number) {
    const mode = statuses.get(MODE_STATUS);
    const others = [...statuses]
        .filter(([settingKey]) => settingKey !== MODE_STATUS)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, text]) => text.replace(/\s+/g, " ").trim())
        .join(" ");
    // Always first, so it neither moves nor gets trimmed.
    return truncateToWidth([mode, others].filter(Boolean).join("  "), width);
}

// Replaces pi's footer, or another extension's: the folder, branch, context, cost and model are
// already in the top bar. Returns how to know how many columns the mode takes, as it goes
// first.
export function setFooterBar(ctx: ExtensionContext): () => number {
    let readStatuses: () => ReadonlyMap<string, string> = () => new Map();
    ctx.ui.setFooter((_tui, _theme, data) => {
        readStatuses = () => data.getExtensionStatuses();
        return {
            render: (width) => [footerLine(readStatuses(), width)],
            invalidate() {},
        };
    });
    return () => visibleWidth(readStatuses().get(MODE_STATUS) ?? "");
}

type WithBorder = EditorComponent & {
    renderTopBorder(width: number, hiddenOnes: number): string;
};

// An extension may write the folder on the chat's top border, like the one Omarchy ships: the
// top bar says it too, so that border is drawn like pi's. Whatever else it puts there is kept.
// Returns how to undo it.
export function removeFolderFromBorder(editor: EditorComponent, cwd: string): () => void {
    if (!("renderTopBorder" in editor)) {
        return () => {};
    }
    const fromPi = (CustomEditor.prototype as unknown as WithBorder).renderTopBorder;
    const folder = abbreviateFolder(cwd);
    return wrapMethod(editor as WithBorder, "renderTopBorder", (draw) => (width, hiddenOnes) => {
        const line = draw(width, hiddenOnes);
        return stripTerminalSequences(line).includes(` ${folder} `)
            ? fromPi.call(editor as WithBorder, width, hiddenOnes)
            : line;
    });
}
