import type { Theme } from "@earendil-works/pi-coding-agent";
import type { TUI } from "@earendil-works/pi-tui";
import type { AgentArt } from "../../shared/null/icon.ts";
import { TRAVEL_FRAME, move, openLayer } from "../../shared/null/layer.ts";
import { interpolate } from "../../shared/null/motion.ts";
import { travel } from "../../shared/null/travel.ts";
import { MINI_WIDTH } from "../../shared/pet.ts";
import { agentRgb } from "../../shared/roles.ts";
import { paintRgb } from "../../shared/null/icon.ts";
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

export interface Stage {
    tui: TUI;
    topic: () => Theme;
    art: AgentArt;
}

// A new subagent's null comes out of the one beside the chat, in its own color, and slides to
// its place in the panel. While it travels, its place is empty.
export class Births {
    readonly arriving = new Set<string>();
    private readonly seen = new Set<string>();
    private readonly runs = new Map<string, Run>();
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
                this.runs.set(run.id, run);
                this.arriving.add(run.id);
            }
        }
    }

    /** After drawing the panel: sends on their way those that have somewhere to go. */
    place(slots: readonly Slot[], stage: Stage) {
        for (const id of this.arriving) {
            if (this.trips.has(id)) {
                continue;
            }
            const slot = slots.find((candidate) => candidate.id === id);
            const from = this.origin;
            if (!slot || !from) {
                this.arriving.delete(id);
                queueMicrotask(() => stage.tui.requestRender());
                continue;
            }
            this.trips.set(id, () => {});
            const run = this.runs.get(id)!;
            const arrive = () => {
                this.arriving.delete(id);
                this.trips.delete(id);
                stage.tui.requestRender();
            };
            // Not while drawing: it opens another layer.
            queueMicrotask(() => {
                if (this.trips.has(id)) {
                    this.trips.set(id, stage.art.isImage ? slide(stage, run, from, slot, arrive) : walk(stage, run, from, slot, arrive));
                }
            });
        }
    }

    stop() {
        this.trips.forEach((interrupt) => interrupt());
        this.trips.clear();
        this.arriving.clear();
    }
}

// In characters, the miniature, as the main null travels.
function walk({ tui, topic }: Stage, { agent }: Run, from: Zone, slot: Slot, onArrive: () => void) {
    return travel({
        tui,
        topic,
        from,
        upTo: () => ({ id: "null", row: slot.row, col: slot.col, width: MINI_WIDTH, height: 4 }),
        paint: (line) => paintRgb(topic(), agentRgb(agent, topic()), line),
        duration: DURATION,
        onArrive,
    });
}

// As an image, the icon comes out from the middle of the chat's null. Returns how to stop it.
function slide({ tui, topic, art }: Stage, run: Run, from: Zone, slot: Slot, onArrive: () => void) {
    const layer = openLayer(tui);
    const beginning = Date.now();
    const start = { row: from.row + 1, col: from.col };

    function draw() {
        const progress = (Date.now() - beginning) / DURATION;
        if (progress >= 1) {
            stop();
            onArrive();
            return;
        }
        const still = art.draw({ ...run, status: "waiting" }, topic(), Date.now());
        move(layer, interpolate(start, slot, progress), still);
        tui.requestRender();
    }
    function stop() {
        clearInterval(clock);
        layer.handle.hide();
    }

    const clock = setInterval(draw, TRAVEL_FRAME);
    clock.unref();
    draw();
    return stop;
}
