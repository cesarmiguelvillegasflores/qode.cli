import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        gracias: "Thanks for using qode.cli! See you soon.",
        sesion: "SESSION",
        duracion: "TIME",
        actividad: "ACTIVITY",
        modelo: "MODEL",
        carpeta: "FOLDER",
        mensajes: (n: number) => `${n} ${n === 1 ? "message" : "messages"}`,
        herramientas: (n: number) => `${n} ${n === 1 ? "tool call" : "tool calls"}`,
        retomar: "To resume this session:",
    },
    es: {
        gracias: "¡Gracias por usar qode.cli! Hasta pronto.",
        sesion: "SESIÓN",
        duracion: "DURACIÓN",
        actividad: "ACTIVIDAD",
        modelo: "MODELO",
        carpeta: "CARPETA",
        mensajes: (n: number) => `${n} ${n === 1 ? "mensaje" : "mensajes"}`,
        herramientas: (n: number) => `${n} ${n === 1 ? "herramienta" : "herramientas"}`,
        retomar: "Para retomar esta sesión:",
    },
});
