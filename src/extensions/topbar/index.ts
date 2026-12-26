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

// Cada cuánto se pregunta el uso del plan y se rehace la cuenta atrás.
const EVERY_MINUTE = 60_000;
// Mientras el modelo escribe, el consumo se redibuja como mucho así de seguido.
const LIVE = 250;

// Pi vuelve a ejecutar la extensión al cambiar de sesión, y Anthropic responde
// 429 si se le pregunta seguido: lo sabido vive fuera, en el proceso y en un
// archivo, para que una sesión nueva, otra ventana de qode o el modelo al que
// se vuelve muestre el uso al momento.
const KNOWN_USAGE = createMemory(() => join(getAgentDir(), USAGE_FILE));

// Pi no tiene una zona fija arriba: la línea es un overlay sin foco anclado a
// la primera fila, que tapa la fila de la conversación que haya debajo.
export function bar(pi: ExtensionAPI, memory: UsageMemory = KNOWN_USAGE) {
    let data: Data = { folder: "" };
    // Pi pide el overlay en cada fotograma: se guarda hasta que algo cambie.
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
    // Lo gastado en los mensajes ya guardados y en el que se está escribiendo.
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

    // Dice a la bienvenida dónde quedó cada segmento, solo cuando cambia.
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

    // Contexto, costo y uso del plan, a la derecha. Sin modelo no hay nada que
    // medir. Contar el costo recorre toda la sesión, así que solo se hace al
    // terminar un mensaje, no mientras se escribe.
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

    // Para el tiempo real: agrupa los avisos seguidos en un solo redibujado.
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

    // Lo sabido del plan del modelo actual, mientras llega el dato nuevo.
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

    // Lo que otra ventana de qode supo después, o lo guardado al cerrar.
    async function fetchUsage(ctx: ExtensionContext) {
        await memory.update();
        const model = active ? realModel(ctx) : undefined;
        const memoryEntry = model ? memory.remember(planOf(model)) : undefined;
        if (memoryEntry && memoryEntry.usage !== usage) {
            setUsage(memoryEntry.usage);
        }
    }

    // Los proveedores que lo permiten informan del uso sin enviar un mensaje:
    // se les pregunta al empezar, al cambiar de modelo, tras cada turno y cada
    // minuto. Nunca dos consultas a la vez: si el modelo cambia durante una,
    // se pregunta otra vez al terminar.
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
            // Sin red, sin respuesta válida o con 429: se queda lo sabido.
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

    // Sin esperar, para no retrasar a Pi, y nunca dos lecturas a la vez: un
    // aviso que llega durante una lectura la repite al terminar.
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
            // Sin git no se muestra la rama.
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
        // Pi la quita al cambiar de sesión o recargar, sin resolver la promesa.
        void ctx.ui.custom<void>(
            (tui, theme) => {
                redraw = () => tui.requestRender();
                return {
                    render(width) {
                        const language = currentLanguage();
                        // Puede cambiar con el borde del chat, sin avisar.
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
                // También rehace la cuenta atrás hasta cada reinicio.
                readConsumption(ctx, false);
                void fetchUsage(ctx);
                void queryPlan(ctx);
            }
        }, EVERY_MINUTE);
        // Que el reloj no impida a qode terminar.
        clock.unref();
    });

    pi.on("session_shutdown", () => {
        active = false;
        stopClocks();
    });

    pi.on("model_select", (_e, ctx) => {
        readModel(ctx);
        if (active) {
            // El uso era del proveedor anterior.
            rememberUsage(ctx);
            speedometer.forget();
            readConsumption(ctx);
            void queryPlan(ctx);
        }
    });
    pi.on("thinking_level_select", (_e, ctx) => readModel(ctx));

    // Las suscripciones (Claude, ChatGPT) informan del uso en cada respuesta.
    pi.on("after_provider_response", (e, ctx) => {
        const added = active ? headerUsage(e.headers, Date.now()) : undefined;
        if (added) {
            saveUsage(ctx, added);
        }
    });

    // Momentos en que cambian el contexto o el costo.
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

    // En tiempo real: lo que cuesta la respuesta mientras se escribe.
    pi.on("message_update", (e, ctx) => {
        if (!active) {
            return;
        }
        speedometer.write();
        const messageUsage = (e.message as { usage?: { cost?: { total?: number } } }).usage;
        ongoingCost = messageUsage?.cost?.total ?? ongoingCost;
        readLive(ctx);
    });


    // Momentos en que pueden haber cambiado los archivos o la rama.
    function rereadGit(_e: unknown, ctx: ExtensionContext) {
        if (active) {
            void readGit(ctx.cwd);
        }
    }
    // Un resultado de herramienta también ocupa contexto.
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
