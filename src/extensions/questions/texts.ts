import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        other: "Other answer…",
        writing: "Your answer",
        own: "Write your own answer…",
        recommended: "(recommended)",
        keys: "↑↓ move  enter send  esc cancel",
        reply: (text: string) => `Answered: ${text}`,
        noReply: "Not answered · write what you want",
    },
    es: {
        other: "Otra respuesta…",
        writing: "Tu respuesta",
        own: "Escribe tu propia respuesta…",
        recommended: "(recomendado)",
        keys: "↑↓ moverse  enter enviar  esc cancelar",
        reply: (text) => `Respuesta: ${text}`,
        noReply: "Sin responder · escribe lo que quieras",
    },
});
