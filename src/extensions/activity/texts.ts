import type { Activity } from "../../shared/activity.ts";
import { createTexts } from "../../shared/language.ts";

export const texts = createTexts<Record<Activity, string>>({
    en: {
        thinking: "Thinking",
        exploring: "Exploring",
        building: "Building",
        running: "Running",
        connecting: "Connecting",
    },
    es: {
        thinking: "Pensando",
        exploring: "Explorando",
        building: "Construyendo",
        running: "Ejecutando",
        connecting: "Conectando",
    },
});
