import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        other: "Other answer…",
        writing: "Your answer",
        own: "Write your own answer…",
        recommended: "(recommended)",
        keys: "↑↓ move  enter send  esc cancel",
        keysMultiple: "↑↓ move  space/enter mark  esc cancel",
        send: "Send",
        reply: (text: string) => `Answered: ${text}`,
        noReply: "Not answered · write what you want",
    },
    es: {
        other: "Otra respuesta…",
        writing: "Tu respuesta",
        own: "Escribe tu propia respuesta…",
        recommended: "(recomendado)",
        keys: "↑↓ moverse  enter enviar  esc cancelar",
        keysMultiple: "↑↓ moverse  espacio/enter marcar  esc cancelar",
        send: "Enviar",
        reply: (text) => `Respuesta: ${text}`,
        noReply: "Sin responder · escribe lo que quieras",
    },
});
