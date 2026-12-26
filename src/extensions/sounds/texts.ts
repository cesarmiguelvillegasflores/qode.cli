import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        command: "Sounds when the agent asks or finishes: on or off",
        on: "Sounds on: you will hear when the agent asks you something and when it finishes",
        off: "Sounds off",
        failure: (reason: string) => `The setting could not be saved: ${reason}`,
    },
    es: {
        command: "Sonidos cuando el agente pregunta o termina: activados o no",
        on: "Sonidos activados: oirás cuando el agente te pregunte algo y cuando termine",
        off: "Sonidos desactivados",
        failure: (reason) => `No se pudo guardar el ajuste: ${reason}`,
    },
});
