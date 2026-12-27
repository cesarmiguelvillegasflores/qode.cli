import { join } from "node:path";
import { getAgentDir } from "@earendil-works/pi-coding-agent";
import type {
    ExtensionAPI,
    ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import { USAGE_FILE, createMemory } from "./memory.ts";
import type { UsageMemory } from "./memory.ts";
import { gradientColor } from "./gradient.ts";
import { queryUsage, planOf, canBeQueried } from "./plans.ts";
import { headerUsage, currentUsage } from "./usage.ts";
import type { Usage } from "./usage.ts";
import { createSpeedometer } from "./speed.ts";
import { abbreviateFolder } from "../../shared/folder.ts";
import { sessionConsumption } from "../../shared/consumption.ts";
import { REPOSITORY_EVENT, readBranch } from "../../shared/git.ts";
import { currentLanguage } from "../../shared/language.ts";
import { realModel } from "../../shared/model.ts";
import { paintWith } from "../../shared/roles.ts";
import { ZONES_EVENT, zonesKey } from "../../shared/zones.ts";
import type { ZonesNotice } from "../../shared/zones.ts";
import { drawLine, lineZones } from "./line.ts";
import type { Data } from "./line.ts";

// How often the plan usage is asked for and the countdown redone.
const EVERY_MINUTE = 60_000;
// While the model writes, the consumption is redrawn at most this often.
const LIVE = 250;

// Pi runs the extension again on switching sessions, and Anthropic replies 429 if asked too
// often: what is known lives outside, in the process and in a file, so a new session, another
// qode window or the model one goes back to shows the usage at once.
const KNOWN_USAGE = createMemory(() => join(getAgentDir(), USAGE_FILE));

// Pi has no fixed area at the top: the line is an overlay without focus anchored to the first
// row, which covers whatever conversation row is below.
export function bar(pi: ExtensionAPI, memory: UsageMemory = KNOWN_USAGE) {
    let data: Data = { folder: "" };
    // Pi asks for the overlay on each frame: it is kept until something changes.
    let lines: string[] | undefined;
    let drawnWidth = 0;
    let drawnLanguage = currentLanguage();
    let drawnLogo: string | undefined;
    let announcedZones = "";
    let redraw = () => {};
    let active = false;
    let isReading = false;
    let repeat = false;
    let usage: Usage | undefined;
    let querying = false;
    let requery = false;
    // What was spent on the saved messages and on the one being written.
    let savedCost = 0;
    let ongoingCost = 0;
    const speedometer = createSpeedometer();
    let pending: ReturnType<typeof setTimeout> | undefined;
    let lastLive = 0;
    let clock: ReturnType<typeof setInterval> | undefined;

    function change() {
        lines = undefined;
        redraw();
    }

    // Tells the welcome where each segment ended up, only when it changes.
    function announceZones(width: number) {
        const zones = lineZones(data, width);
        const settingKey = zonesKey(zones);
        if (settingKey !== announcedZones) {
            announcedZones = settingKey;
            pi.events.emit(ZONES_EVENT, { origin: "bar", zones } satisfies ZonesNotice);
        }
    }

    function readModel(ctx: ExtensionContext) {
        const model = realModel(ctx);
        data.model = model?.id;
        data.level = model?.reasoning ? pi.getThinkingLevel() : undefined;
        change();
    }

    // Context, cost and plan usage, on the right. Without a model there is nothing to measure.
    // Counting the cost goes through the whole session, so it is only done when a message ends,
    // not while it is written.
    function readConsumption(ctx: ExtensionContext, recount = true) {
        if (recount) {
            savedCost = sessionConsumption(ctx.sessionManager.getEntries()).cost;
        }
        data.consumption = realModel(ctx)
            ? {
                  context: ctx.getContextUsage()?.percent ?? null,
                  cost: savedCost + ongoingCost,
                  speed: speedometer.speed,
                  usage: currentUsage(usage, Date.now()),
                  now: Date.now(),
              }
            : undefined;
        change();
    }

    // For real time: groups consecutive notices into a single redraw.
    function readLive(ctx: ExtensionContext) {
        if (pending) {
            return;
        }
        const waiting = Math.max(0, LIVE - (Date.now() - lastLive));
        pending = setTimeout(() => {
            pending = undefined;
            lastLive = Date.now();
            if (active) {
                readConsumption(ctx, false);
            }
        }, waiting);
    }

    function setUsage(added: Usage | undefined) {
        usage = added;
        if (data.consumption) {
            data.consumption.usage = currentUsage(added, Date.now());
        }
        change();
    }

    // What is known of the current model's plan, while the new datum arrives.
    function rememberUsage(ctx: ExtensionContext) {
        const model = realModel(ctx);
        usage = model ? memory.remember(planOf(model))?.usage : undefined;
    }

    function saveUsage(ctx: ExtensionContext, added: Usage) {
        const model = realModel(ctx);
        if (model) {
            void memory.save(planOf(model), added);
        }
        setUsage(added);
    }

    // What another qode window learned later, or what was saved on closing.
    async function fetchUsage(ctx: ExtensionContext) {
        await memory.update();
        const model = active ? realModel(ctx) : undefined;
        const memoryEntry = model ? memory.remember(planOf(model)) : undefined;
        if (memoryEntry && memoryEntry.usage !== usage) {
            setUsage(memoryEntry.usage);
        }
    }

    // The providers that allow it report usage without sending a message: they are asked on
    // starting, on changing model, after each turn and every minute. Never two queries at once:
    // if the model changes during one, it is asked again when it ends.
    async function queryPlan(ctx: ExtensionContext) {
        const model = realModel(ctx);
        if (querying) {
            requery = true;
            return;
        }
        if (!model || !canBeQueried(model, ctx.modelRegistry)) {
            return;
        }
        querying = true;
        try {
            const added = await queryUsage(model, ctx.modelRegistry);
            const current = realModel(ctx);
            if (added && active && current && planOf(current) === planOf(model)) {
                saveUsage(ctx, added);
            }
        } catch {
            // Without network, without a valid reply or with a 429: what is known stays.
        } finally {
            querying = false;
        }
        if (requery && active) {
            requery = false;
            void queryPlan(ctx);
        }
    }

    function stopClocks() {
        clearInterval(clock);
        clearTimeout(pending);
        clock = undefined;
        pending = undefined;
    }

    // Without waiting, so as not to delay pi, and never two reads at once: a notice arriving
    // during a read repeats it when it ends.
    async function readGit(folder: string) {
        if (isReading) {
            repeat = true;
            return;
        }
        isReading = true;
        try {
            const branch = await readBranch(pi.exec.bind(pi), folder);
            if (active) {
                data.branch = branch;
                change();
            }
        } catch {
            // Without git the branch is not shown.
        } finally {
            isReading = false;
        }
        if (repeat && active) {
            repeat = false;
            void readGit(folder);
        }
    }

    pi.on("session_start", (_e, ctx) => {
        if (ctx.mode !== "tui") {
            return;
        }

        active = true;
        announcedZones = "";
        data = { folder: abbreviateFolder(ctx.cwd) };
        rememberUsage(ctx);
        readModel(ctx);
        readConsumption(ctx);
        // Pi removes it on switching sessions or reloading, without resolving the promise.
        void ctx.ui.custom<void>(
            (tui, theme) => {
                redraw = () => tui.requestRender();
                return {
                    render(width) {
                        const language = currentLanguage();
                        // It can change with the chat's border, without notice.
                        const logo = paintWith(tui, theme, "logo", "■");
                        if (!lines || width !== drawnWidth || language !== drawnLanguage || logo !== drawnLogo) {
                            drawnWidth = width;
                            drawnLanguage = language;
                            drawnLogo = logo;
                            lines = [
                                drawLine(data, width, (color, text) =>
                                    typeof color === "number"
                                        ? theme.style(text, { fg: gradientColor(theme.colors, color) })
                                        : paintWith(tui, theme, color, text),
                                ),
                            ];
                            announceZones(width);
                        }
                        return lines;
                    },
                    invalidate: () => (lines = undefined),
                };
            },
            {
                overlay: true,
                overlayOptions: {
                    anchor: "top-left",
                    width: "100%",
                    nonCapturing: true,
                },
            },
        );
        void readGit(ctx.cwd);
        void fetchUsage(ctx);
        void queryPlan(ctx);
        stopClocks();
        clock = setInterval(() => {
            if (active) {
                // It also redoes the countdown to each reset.
                readConsumption(ctx, false);
                void fetchUsage(ctx);
                void queryPlan(ctx);
            }
        }, EVERY_MINUTE);
        // The clock must not keep qode from exiting.
        clock.unref();
    });

    pi.on("session_shutdown", () => {
        active = false;
        stopClocks();
    });

    pi.on("model_select", (_e, ctx) => {
        readModel(ctx);
        if (active) {
            // The usage was the previous provider's.
            rememberUsage(ctx);
            speedometer.forget();
            readConsumption(ctx);
            void queryPlan(ctx);
        }
    });
    pi.on("thinking_level_select", (_e, ctx) => readModel(ctx));

    // Subscriptions (Claude, ChatGPT) report usage on each reply.
    pi.on("after_provider_response", (e, ctx) => {
        const added = active ? headerUsage(e.headers, Date.now()) : undefined;
        if (added) {
            saveUsage(ctx, added);
        }
    });

    // Moments at which the context or the cost change.
    function rereadConsumption(_e: unknown, ctx: ExtensionContext) {
        if (active) {
            readConsumption(ctx);
        }
    }
    pi.on("message_start", (e) => {
        if (e.message.role === "assistant") {
            speedometer.start();
        }
    });
    pi.on("message_end", (e, ctx) => {
        ongoingCost = 0;
        if (e.message.role === "assistant") {
            speedometer.terminate(e.message);
        }
        rereadConsumption(e, ctx);
    });
    pi.on("session_compact", rereadConsumption);
    pi.on("agent_settled", (e, ctx) => {
        rereadConsumption(e, ctx);
        if (active) {
            void queryPlan(ctx);
        }
    });

    // In real time: what the reply costs while it is written.
    pi.on("message_update", (e, ctx) => {
        if (!active) {
            return;
        }
        speedometer.write();
        const messageUsage = (e.message as { usage?: { cost?: { total?: number } } }).usage;
        ongoingCost = messageUsage?.cost?.total ?? ongoingCost;
        readLive(ctx);
    });


    // Moments at which the files or the branch may have changed.
    function rereadGit(_e: unknown, ctx: ExtensionContext) {
        if (active) {
            void readGit(ctx.cwd);
        }
    }
    // A tool result takes up context too.
    pi.on("tool_result", (e, ctx) => {
        rereadGit(e, ctx);
        if (active) {
            readLive(ctx);
        }
    });
    pi.on("agent_end", rereadGit);
    pi.on("input", rereadGit);
    pi.events.on(REPOSITORY_EVENT, (folder) => {
        if (active) {
            void readGit(folder as string);
        }
    });
}
