import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        otra: "Other answer…",
        escribe: "Your answer",
        respuesta: (texto: string) => `Answered: ${texto}`,
        sinRespuesta: "Not answered · write what you want",
    },
    es: {
        otra: "Otra respuesta…",
        escribe: "Tu respuesta",
        respuesta: (texto) => `Respuesta: ${texto}`,
        sinRespuesta: "Sin responder · escribe lo que quieras",
    },
});
