import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        unaVez: "Allow once",
        sesion: "Allow for this session",
        bloquear: "Block",
        sinInterfaz: (herramienta: string) =>
            `${herramienta} needs the user's permission and there is no interface to ask for it`,
        rechazado: "The user did not allow it",
        permitir: (herramienta: string) => `Allow ${herramienta}?`,
        fuera: (herramienta: string) =>
            `Allow ${herramienta} outside the project? (always asks)`,
        incierta: (herramienta: string) =>
            `Allow ${herramienta}? Could not verify that it stays in the project (always asks)`,
        peligroso: "Allow dangerous command? (always asks)",
    },
    es: {
        unaVez: "Permitir una vez",
        sesion: "Permitir para esta sesión",
        bloquear: "Bloquear",
        sinInterfaz: (herramienta) =>
            `${herramienta} necesita el permiso del usuario y no hay ninguna interfaz para solicitarlo`,
        rechazado: "El usuario no lo permitió",
        permitir: (herramienta) => `¿Permitir ${herramienta}?`,
        fuera: (herramienta) =>
            `¿Permitir ${herramienta} fuera del proyecto? (siempre pregunta)`,
        incierta: (herramienta) =>
            `¿Permitir ${herramienta}? No se ha podido verificar que permanezca en el proyecto (siempre pregunta)`,
        peligroso: "¿Permitir comando peligroso? (siempre pregunta)",
    },
});
