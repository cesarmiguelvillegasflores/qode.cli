import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { markOf } from "../../shared/live.ts";
import type { LiveNotice } from "../../shared/live.ts";
import { AGENTS_KEY, keyName } from "../../shared/shortcuts.ts";
import { escapeLine, trim } from "../../shared/text.ts";
import { INNER } from "./box.ts";
import type { Line } from "./box.ts";
import { onBothSides } from "./list.ts";
import { texts } from "./texts.ts";

export type Sessions = LiveNotice["sessions"];

export interface SessionsDrawing {
    lines: Line[];
    // What a click on each line leads to: the session of a process, or the agents' screen.
    targets: ({ pid: number } | "agents" | undefined)[];
}

/** Each open session of the project and how it is doing, in `height` rows at most. */
export function drawSessions(sessions: Sessions, height: number, theme: Theme): SessionsDrawing {
    const t = texts();
    // If they do not all fit, those that want the user come first.
    const ordered = sessions.length <= height ? sessions : [...sessions].sort((a, b) => Number(b.state === "waiting") - Number(a.state === "waiting"));
    const fitting = ordered.length <= height ? ordered.length : Math.max(0, height - 1);

    const drawing: SessionsDrawing = { lines: [], targets: [] };
    const add = (line: Line, target?: SessionsDrawing["targets"][number]) => {
        drawing.lines.push(line);
        drawing.targets.push(target);
    };
    for (const session of ordered.slice(0, fitting)) {
        const [sign, color] = markOf(session.state);
        const note = session.current
            ? theme.fg("dim", t.thisOne)
            : session.state === "waiting"
              ? theme.fg("warning", t.wantsYou)
              : "";
        const title = [session.branch, session.title || t.newSessionFlag].filter(Boolean).join(" · ");
        const visible = trim(escapeLine(title), Math.max(1, INNER - 2 - visibleWidth(note) - 2), "end");
        add(onBothSides(`${theme.fg(color, sign)} ${theme.fg("text", visible)}`, note), { pid: session.pid });
    }
    if (fitting < ordered.length) {
        add(theme.fg("dim", t.after(ordered.length - fitting)));
    } else if (drawing.lines.length < height) {
        add(onBothSides(theme.fg("muted", t.agents), theme.fg("muted", keyName(AGENTS_KEY))), "agents");
    }
    return drawing;
}
