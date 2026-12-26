import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        unaVez: "Allow once",
        sesion: "Allow for this session",
        bloquear: "Block",
        siempreAqui: (reglas: string) => `Always allow in this project: ${reglas}`,
        denegado: "A rule of the user forbids it",
        reglas: {
            descripcion: "See and remove the saved permissions of this project",
            titulo: "Saved permissions of this project · choose one to remove it",
            ninguna: "There are no saved permissions in this project",
            allow: "allow",
            deny: "deny",
            quitada: (regla: string) => `Removed: ${regla}`,
            danado: (ruta: string) => `${ruta} is damaged: none of its rules apply until you fix it`,
            sinGuardar: (ruta: string) => `It lasts only this session, it couldn't be saved in ${ruta}`,
        },
        sinInterfaz: (herramienta: string) =>
            `${herramienta} needs the user's permission and there is no interface to ask for it`,
        rechazado: "The user did not allow it",
        permitir: (herramienta: string) => `Allow ${herramienta}?`,
        fuera: (herramienta: string) =>
            `Allow ${herramienta} outside the project? (always asks)`,
        incierta: (herramienta: string) =>
            `Allow ${herramienta}? Could not verify that it stays in the project (always asks)`,
        peligroso: "Allow dangerous command? (always asks)",
        claves: (herramienta: string) =>
            `Allow ${herramienta} on a file that may hold keys or passwords? (always asks)`,
        delicado: (herramienta: string) =>
            `Allow ${herramienta} on a sensitive file of the project? (always asks)`,
        enPlan:
            "Plan mode is on: nothing can be changed until the user approves a plan. Use read, grep, " +
            "find, ls or simple read-only commands (git status, git diff, git log, cat…) without " +
            "redirections, variables or wildcards",
        ocultas: (archivos: string) =>
            `[Matches hidden in files that may hold keys or passwords: ${archivos}. The read tool ` +
            "asks the user for permission to see them]",
    },
    es: {
        unaVez: "Permitir una vez",
        sesion: "Permitir durante esta sesión",
        bloquear: "Bloquear",
        siempreAqui: (reglas) => `Permitir siempre en este proyecto: ${reglas}`,
        denegado: "Una regla del usuario lo prohíbe",
        reglas: {
            descripcion: "Ver y quitar los permisos guardados de este proyecto",
            titulo: "Permisos guardados de este proyecto · elige uno para quitarlo",
            ninguna: "No hay permisos guardados en este proyecto",
            allow: "permitir",
            deny: "prohibir",
            quitada: (regla) => `Quitado: ${regla}`,
            danado: (ruta) => `${ruta} está dañado: ninguna de sus reglas vale hasta que lo arregles`,
            sinGuardar: (ruta) => `Dura solo esta sesión, no se pudo guardar en ${ruta}`,
        },
        sinInterfaz: (herramienta) =>
            `${herramienta} necesita el permiso del usuario y no hay una interfaz para pedirlo`,
        rechazado: "El usuario no lo permitió",
        permitir: (herramienta) => `¿Permitir ${herramienta}?`,
        fuera: (herramienta) =>
            `¿Permitir ${herramienta} fuera del proyecto? (siempre pregunta)`,
        incierta: (herramienta) =>
            `¿Permitir ${herramienta}? No se pudo comprobar que quede dentro del proyecto (siempre pregunta)`,
        peligroso: "¿Permitir este comando peligroso? (siempre pregunta)",
        claves: (herramienta) =>
            `¿Permitir ${herramienta} en un archivo que puede tener claves o contraseñas? (siempre pregunta)`,
        delicado: (herramienta) =>
            `¿Permitir ${herramienta} en un archivo delicado del proyecto? (siempre pregunta)`,
        enPlan:
            "El modo plan está activo: no se puede cambiar nada hasta que el usuario apruebe un plan. " +
            "Usa read, grep, find, ls o comandos sencillos de solo lectura (git status, git diff, " +
            "git log, cat…), sin redirecciones, variables ni comodines",
        ocultas: (archivos) =>
            `[Coincidencias ocultas en archivos que pueden tener claves o contraseñas: ${archivos}. ` +
            "La herramienta read pide permiso al usuario para verlos]",
    },
});
