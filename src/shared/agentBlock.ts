import type { Theme } from "@earendil-works/pi-coding-agent";
import { visibleWidth } from "@earendil-works/pi-tui";
import { paintRgb } from "./null/icon.ts";
import type { AgentArt } from "./null/icon.ts";
import { agentRgb } from "./roles.ts";
import { callsOf, doingOf, factsOf, iconOf, nameOf } from "./subagents.ts";
import type { Run } from "./subagents.ts";
import { escapeLine, trim } from "./text.ts";

// A subagent as its own null, in its color, with what it is doing beside it. The side panel and
// the subagents' screen draw it the same way. With the null as an image it takes two rows; in
// characters, four.

// A free column before the null and after it.
const PADDING = 1;

export interface BlockOptions {
    theme: Theme;
    art: AgentArt;
    now: number;
    // Its null is still on the way.
    empty?: boolean;
    // One more row with its model and how much it thinks: the screen has room for it.
    detail?: boolean;
}

export const blockMinWidth = (art: AgentArt) => art.width + 2 * PADDING + 20;

/** The rows of a run, as many as its null takes, of `width` columns at most. */
export function drawBlock(run: Run, width: number, { theme, art, now, empty, detail }: BlockOptions): string[] {
    const paint = (text: string) => paintRgb(theme, agentRgb(run.agent, theme), text);
    const drawing = empty ? [] : art.draw(run, theme, now);
    const indent = PADDING + art.width + PADDING;
    const room = Math.max(0, width - indent);
    const [icon, iconColor] = iconOf(run);
    const name = trim(nameOf(run), Math.max(1, room - 2), "end");
    const heading = `${theme.fg(iconColor, icon)} ${paint(theme.bold(name))}`;
    const title = escapeLine(run.title);
    // The time goes with what it is doing, so the spending is not cut off.
    // In two rows there is less room: the calls are left out and the tokens shortened.
    const facts = factsOf(run, now)
        .filter((fact) => art.rows > 2 || fact !== callsOf(run))
        .map((fact) => (art.rows > 2 ? fact : fact.replace(/ tokens$/, " tok")));
    const time = run.startedAt === undefined ? "" : ` · ${facts.shift()}`;
    const doing = (most: number) => theme.fg("muted", trim(doingOf(run), Math.max(1, most), "end") + time);
    const text =
        art.rows > 2
            ? [
                  heading,
                  theme.fg("text", trim(title, room, "end")),
                  doing(room - visibleWidth(time)),
                  theme.fg("dim", trim(facts.join(" · "), room, "end")),
              ]
            : [
                  `${heading} ${theme.fg("text", trim(title, Math.max(0, room - name.length - 3), "end"))}`,
                  doing(room - visibleWidth(time) - visibleWidth(facts.join(" · ")) - 3) +
                      theme.fg("dim", facts.length > 0 ? ` · ${facts.join(" · ")}` : ""),
              ];
    const thinker = [run.model && escapeLine(run.model), run.thinking].filter(Boolean).join(" · ");
    if (detail) {
        text.push(theme.fg("dim", trim(thinker, room, "end")));
    }
    return text.map((line, row) => {
        const left = drawing[row] === undefined ? " ".repeat(indent) : `${" ".repeat(PADDING)}${drawing[row]}${" ".repeat(PADDING)}`;
        return left + line;
    });
}
