import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        other: "Other answer…",
        writing: "Your answer",
        reply: (text: string) => `Answered: ${text}`,
        noReply: "Not answered · write what you want",
    },
    es: {
        other: "Otra respuesta…",
        writing: "Tu respuesta",
        reply: (text) => `Respuesta: ${text}`,
        noReply: "Sin responder · escribe lo que quieras",
    },
});
