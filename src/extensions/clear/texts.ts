import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        description: "Clear the chat in a new session (/resume returns to this one)",
        ready: "New session started. Use /resume to return to the previous one.",
    },
    es: {
        description: "Limpiar el chat en una sesión nueva (/resume vuelve a esta)",
        ready: "Sesión nueva iniciada. Usa /resume para volver a la anterior.",
    },
});
