import { Key, matchesKey, visibleWidth } from "@earendil-works/pi-tui";
import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import { saveSetting, readSetting, settingsPath } from "../../shared/settings.ts";
import { LANGUAGE_EVENT } from "../../shared/language.ts";
import { realModel } from "../../shared/model.ts";
import { Scene } from "../../shared/null/scene.ts";
import type { Stage } from "../../shared/null/scene.ts";
import { GAP } from "../../shared/null/balloon.ts";
import { scrolledRowCount } from "../../shared/tui.ts";
import { CHAT_EVENT, NULL_EVENT, ZONES_EVENT } from "../../shared/zones.ts";
import type { ChatNotice, NullNotice, ZonesNotice, Zone } from "../../shared/zones.ts";
import { STEPS, otherStep, isShown } from "./steps.ts";
import type { Situation } from "./steps.ts";
import { texts } from "./texts.ts";

const MIN_ROWS = 20;
const MIN_COLUMNS = 60;
// The qode.json setting that remembers the welcome was already seen. It keeps the name it had,
// so as not to repeat it to whoever saw it.
const SEEN = "tourSeen";

// The welcome starts by itself only the first time qode is used.
function shouldShow() {
    return readSetting(settingsPath(), SEEN) !== true;
}

function rememberSeen() {
    try {
        saveSetting(settingsPath(), SEEN, true);
    } catch {
        // Without being able to save it, it will be seen again on opening qode.
    }
}

// The welcome: null floats across the screen, frames each element and explains it in a balloon
// (src/shared/null/scene.ts). It knows where each thing is from the zones the bar, the start
// screen and the chat publish (src/shared/zones.ts).
export function welcome(pi: ExtensionAPI) {
    const zonesByOrigin = new Map<string, Zone[]>();
    let onZonesChange = () => {};
    let closeCurrent: (() => void) | undefined;

    pi.events.on(ZONES_EVENT, (data) => {
        const { origin, zones } = data as ZonesNotice;
        zonesByOrigin.set(origin, zones);
        onZonesChange();
    });

    function traverse(ctx: ExtensionContext) {
        closeCurrent?.();
        // With messages, null does not explain the start card.
        const withConversation = ctx.sessionManager
            .getEntries()
            .some(({ type }) => type === "message");
        // The header's zones go up with it when what is below does not fit, for example with
        // pi's notices on startup.
        let scrolledRows = 0;
        const locateZone = (id: string): Zone | undefined => {
            for (const [origin, zones] of zonesByOrigin) {
                if (origin === "start" && withConversation) {
                    continue;
                }
                const zone = zones.find((z) => z.id === id);
                if (zone) {
                    return origin === "start" ? { ...zone, row: zone.row - scrolledRows } : zone;
                }
            }
            return undefined;
        };
        // Only if it is seen whole: the bar covers the first row.
        const findZone = (id: string) => {
            const zone = locateZone(id);
            return zone && (zone.row > 0 || zoneInBar(id)) ? zone : undefined;
        };
        const zoneInBar = (id: string) =>
            zonesByOrigin.get("bar")?.some((z) => z.id === id) ?? false;
        // Changes on the fly: the plan usage arrives when the provider replies.
        const situation = (): Situation => ({
            hasZone: (id) => findZone(id) !== undefined,
            hasModel: realModel(ctx) !== undefined,
        });

        // Ends with false if the terminal is too small to show it.
        return ctx.ui.custom<boolean>(
            (tui, _theme, _keys, terminate) => {
                if (tui.terminal.rows < MIN_ROWS || tui.terminal.columns < MIN_COLUMNS) {
                    queueMicrotask(() => terminate(false));
                    return { render: () => [], invalidate() {} };
                }
                scrolledRows = scrolledRowCount(tui);
                let index = otherStep(STEPS, -1, 1, situation()) ?? 0;

                // What null says at the current step.
                function stage(): Stage {
                    scrolledRows = scrolledRowCount(tui);
                    const now = situation();
                    // What it was explaining is no longer on screen, or what it said was
                    // missing appeared: it goes on with the closest.
                    if (!isShown(STEPS[index]!, now)) {
                        index = otherStep(STEPS, index, 1, now) ?? index;
                    }
                    const step = STEPS[index]!;
                    const zone = findZone(step.zone);
                    const visibleOnes = STEPS.filter((other) => isShown(other, now));
                    const num = visibleOnes.indexOf(step) + 1;
                    const t = texts();
                    const under = step.under ? findZone(step.under) : undefined;
                    return {
                        text: t.steps[step.text],
                        footer: {
                            help: num === visibleOnes.length ? t.finalHelp : t.help,
                            counter: `${num}/${visibleOnes.length}`,
                            // The same in every step, so the balloon does not change.
                            width:
                                Math.max(visibleWidth(t.help), visibleWidth(t.finalHelp)) +
                                GAP +
                                visibleWidth(`${visibleOnes.length}/${visibleOnes.length}`),
                        },
                        ...(zone && { zone }),
                        ...(step.noFrame && { noFrame: true }),
                        ...(under && { under }),
                    };
                }

                const scene = new Scene({
                    tui,
                    topic: () => ctx.ui.theme,
                    stage,
                    home: () => findZone("null"),
                    announce: (place) =>
                        pi.events.emit(NULL_EVENT, { place } satisfies NullNotice),
                    onClose: () => {
                        onZonesChange = () => {};
                        closeCurrent = undefined;
                        terminate(true);
                    },
                });

                function finish() {
                    rememberSeen();
                    scene.goBack();
                }

                function advance(direction: 1 | -1) {
                    const other = otherStep(STEPS, index, direction, situation());
                    if (other === undefined) {
                        if (direction === 1) {
                            finish();
                        }
                        return;
                    }
                    index = other;
                    scene.update();
                }

                onZonesChange = () => scene.update();
                closeCurrent = () => scene.close();
                scene.update();

                // The overlay that receives the keys draws nothing.
                return {
                    render: () => [],
                    invalidate: () => scene.invalidateCache(),
                    handleInput(data: string) {
                        if (scene.returning) {
                            return;
                        }
                        if (matchesKey(data, Key.escape)) {
                            finish();
                        } else if (
                            matchesKey(data, Key.enter) ||
                            matchesKey(data, Key.right) ||
                            matchesKey(data, Key.space)
                        ) {
                            advance(1);
                        } else if (matchesKey(data, Key.left) || matchesKey(data, Key.backspace)) {
                            advance(-1);
                        }
                    },
                };
            },
            {
                overlay: true,
                overlayOptions: { anchor: "top-left", width: 1 },
            },
        );
    }

    // The first time, when null arrives beside the chat. If the user did not come in with
    // Enter, they are already doing something else: it waits for the next time.
    let context: ExtensionContext | undefined;
    pi.on("session_start", (_e, ctx) => {
        context = ctx;
    });
    pi.events.on(CHAT_EVENT, (data) => {
        const { status, withEnter } = data as ChatNotice;
        if (context && status === "open" && withEnter && shouldShow()) {
            void traverse(context);
        }
    });

    pi.on("session_shutdown", () => {
        context = undefined;
        closeCurrent?.();
    });

    function register() {
        pi.registerCommand("welcome", {
            description: texts().description,
            handler: async (_args, ctx) => {
                if (ctx.mode !== "tui") {
                    ctx.ui.notify(texts().interactiveOnly, "error");
                    return;
                }
                if (!(await traverse(ctx))) {
                    ctx.ui.notify(
                        texts().small(`${MIN_COLUMNS}×${MIN_ROWS}`),
                        "warning",
                    );
                }
            },
        });
    }
    register();
    pi.events.on(LANGUAGE_EVENT, register);
}
