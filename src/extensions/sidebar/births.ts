import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import { travel } from "../../shared/null/travel.ts";
import { MINI_WIDTH } from "../../shared/pet.ts";
import { agentColor } from "../../shared/roles.ts";
import { isUnderway } from "../../shared/subagents.ts";
import type { Run } from "../../shared/subagents.ts";
import type { Zone } from "../../shared/zones.ts";

// Long enough to see it go from the chat to the panel.
const DURATION = 800;

// Where a null has to arrive, in the screen.
export interface Slot {
    id: string;
    row: number;
    col: number;
}

// A new subagent's null comes out of the one beside the chat, in its own color, and slides to
// its place in the panel. While it travels, its place is empty.
export class Births {
    readonly arriving = new Set<string>();
    private readonly seen = new Set<string>();
    private readonly agents = new Map<string, string>();
    private readonly trips = new Map<string, () => void>();
    // Where the chat's null is, if it is there.
    origin: Zone | undefined;

    /** `canShow` says whether the panel is on screen. */
    notice(runs: readonly Run[], canShow: boolean) {
        for (const run of runs) {
            if (this.seen.has(run.id)) {
                continue;
            }
            this.seen.add(run.id);
            if (isUnderway(run) && canShow && this.origin) {
                this.agents.set(run.id, run.agent);
                this.arriving.add(run.id);
            }
        }
    }

    /** After drawing the panel: sends on their way those that have somewhere to go. */
    place(slots: readonly Slot[], tui: TUI, topic: () => Theme) {
        for (const id of this.arriving) {
            if (this.trips.has(id)) {
                continue;
            }
            const slot = slots.find((candidate) => candidate.id === id);
            const from = this.origin;
            if (!slot || !from) {
                this.arriving.delete(id);
                queueMicrotask(() => tui.requestRender());
                continue;
            }
            this.trips.set(id, () => {});
            const color = agentColor(this.agents.get(id) ?? "");
            // Not while drawing: it opens another layer.
            queueMicrotask(() => {
                if (!this.trips.has(id)) {
                    return;
                }
                const stop = travel({
                    tui,
                    topic,
                    from,
                    upTo: () => ({ id: "null", row: slot.row, col: slot.col, width: MINI_WIDTH, height: 4 }),
                    paint: (line) => topic().fg(color, line),
                    duration: DURATION,
                    onArrive: () => {
                        this.arriving.delete(id);
                        this.trips.delete(id);
                        tui.requestRender();
                    },
                });
                this.trips.set(id, stop);
            });
        }
    }

    stop() {
        this.trips.forEach((interrupt) => interrupt());
        this.trips.clear();
        this.arriving.clear();
    }
}
