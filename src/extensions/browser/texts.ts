import { createTexts } from "../../shared/language.ts";

// Playwright's server reads it when it starts.
export const RECONNECT = "/mcp reconnect playwright";

export const texts = createTexts({
    en: {
        command: "See the browser while the agent uses Playwright, or hide it: on or off",
        on: `Browser visible: you will see what the agent does in it. If Playwright is already running, apply it with ${RECONNECT}`,
        off: `Browser hidden: the agent uses it without opening a window. If Playwright is already running, apply it with ${RECONNECT}`,
        failure: (reason: string) => `The setting could not be saved: ${reason}`,
    },
    es: {
        command: "Ver el navegador mientras el agente usa Playwright, u ocultarlo: on u off",
        on: `Navegador visible: verás lo que hace el agente en él. Si Playwright ya está en marcha, aplícalo con ${RECONNECT}`,
        off: `Navegador oculto: el agente lo usa sin abrir una ventana. Si Playwright ya está en marcha, aplícalo con ${RECONNECT}`,
        failure: (reason) => `No se pudo guardar el ajuste: ${reason}`,
    },
});
