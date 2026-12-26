import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        thanks: "Thanks for using qode.cli! See you soon.",
        session: "SESSION",
        duration: "TIME",
        activity: "ACTIVITY",
        model: "MODEL",
        folder: "FOLDER",
        messages: (n: number) => `${n} ${n === 1 ? "message" : "messages"}`,
        tools: (n: number) => `${n} ${n === 1 ? "tool call" : "tool calls"}`,
        resumeSession: "To resume this session:",
    },
    es: {
        thanks: "¡Gracias por usar qode.cli! Hasta pronto.",
        session: "SESIÓN",
        duration: "DURACIÓN",
        activity: "ACTIVIDAD",
        model: "MODELO",
        folder: "CARPETA",
        messages: (n: number) => `${n} ${n === 1 ? "mensaje" : "mensajes"}`,
        tools: (n: number) => `${n} ${n === 1 ? "herramienta" : "herramientas"}`,
        resumeSession: "Para retomar esta sesión:",
    },
});
