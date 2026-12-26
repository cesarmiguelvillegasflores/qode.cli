import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Clear the chat in a new session (/resume returns to this one)",
        listo: "New session started. Use /resume to return to the previous one.",
    },
    es: {
        descripcion: "Limpiar el chat en una sesión nueva (/resume vuelve a esta)",
        listo: "Sesión nueva iniciada. Usa /resume para volver a la anterior.",
    },
});
