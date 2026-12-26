import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        agents: { explorer: "Explorer" } as Record<string, string>,
        waiting: "waiting",
        starting: "starting",
        done: "done",
        failed: "failed",
        stopped: "stopped",
        tools: (count: number) => `${count} ${count === 1 ? "call" : "calls"}`,
        asks: (who: string) => `${who} asks:`,
    },
    es: {
        agents: { explorer: "Explorador" },
        waiting: "en espera",
        starting: "empezando",
        done: "terminado",
        failed: "falló",
        stopped: "detenido",
        tools: (count) => `${count} ${count === 1 ? "llamada" : "llamadas"}`,
        asks: (who) => `${who} pregunta:`,
    },
});
