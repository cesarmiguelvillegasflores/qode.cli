import { lstatSync } from "node:fs";
import { join, relative } from "node:path";
import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { CHANGES_KEY, keyName } from "../../shared/shortcuts.ts";
import { addUp } from "../../shared/changes.ts";
import type { File, Changes } from "../../shared/changes.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { resolveIt } from "../../shared/edits.ts";
import { exists } from "../../shared/paths.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { INNER } from "./box.ts";
import { onBothSides } from "./list.ts";
import type { List } from "./list.ts";
import { texts } from "./texts.ts";

export interface SeenFile {
    // Absolute and without links.
    path: string;
    visible: string;
    // The agent edited it in this session.
    byAi: boolean;
    // What it has uncommitted, if there is git.
    change?: File;
}

// Those the panel shows; the rest are seen in the changes view.
const LAST = 5;

// What can be chosen besides a file.
export const VIEW_CHANGES = "all";

// When it changed. A deleted one no longer says, and goes last.
function moment(path: string) {
    return lstatSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
}

/**
 * What is uncommitted, from the latest change to the first: on committing it goes away. Without
 * git it is not known, and these are those the agent edited.
 */
export function collect(byAi: readonly string[], changes: Changes | undefined, project: string): SeenFile[] {
    const real = resolveIt(project, project) ?? project;
    const theirItems = new Set(byAi);
    const seenItems = changes
        ? changes.files.map((change): SeenFile => {
              const path = join(changes.root, change.path);
              return { path, visible: relative(real, path), byAi: theirItems.has(path), change };
          })
        : // One it created that is gone can be neither seen nor edited.
          byAi.filter(exists).map((path): SeenFile => {
              const visible = relative(real, path);
              return { path, visible: visible.startsWith("..") ? abbreviateFolder(path) : visible, byAi: true };
          });
    const moments = new Map(seenItems.map(({ path }) => [path, moment(path)]));
    return seenItems.sort((a, b) => moments.get(b.path)! - moments.get(a.path)!);
}

export function changeList(files: readonly SeenFile[] | undefined, theme: Theme): List {
    const t = texts();
    const uncommitted = (files ?? []).flatMap(({ change }) => change ?? []);
    return {
        half: (files ?? []).slice(0, LAST).map(({ path, visible, byAi, change }) => {
            const lines = change && !change.opaque ? paintLines(change, theme) : "";
            const name = trim(escapeLine(visible), INNER - 2 - visibleWidth(lines) - 2, "start");
            const marker = byAi ? theme.fg("accent", "✦") : " ";
            const painted =
                change?.kind === "deleted"
                    ? theme.fg("dim", theme.strikethrough(name))
                    : theme.fg(change ? "text" : "muted", name);
            return { id: path, line: onBothSides(`${marker} ${painted}`, lines) };
        }),
        down: uncommitted.length > 0 ? [{ id: VIEW_CHANGES, line: paintTotal(uncommitted, theme) }] : [],
        blank: theme.fg("dim", files ? t.noChanges : t.isReading),
    };
}

function paintTotal(uncommitted: readonly File[], theme: Theme) {
    const total = paintLines(addUp(uncommitted), theme);
    const text = texts().viewChanges(keyName(CHANGES_KEY));
    return onBothSides(theme.fg("dim", trim(text, INNER - visibleWidth(total) - 1, "end")), total);
}

function paintLines({ more, less }: { more: number; less: number }, theme: Theme) {
    return [
        ...(more > 0 ? [theme.fg("toolDiffAdded", `+${more}`)] : []),
        ...(less > 0 ? [theme.fg("toolDiffRemoved", `-${less}`)] : []),
    ].join(" ");
}
