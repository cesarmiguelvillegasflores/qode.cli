import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        comandos: "commands",
        parar: "stop",
        ayuda: "help",
        salir: "exit",
        empezar: { antes: "Press ", tecla: "Enter", despues: " to start creating" },
        version: "VERSION",
        ruta: "PATH",
        git: "GIT",
        herramientas: "TOOLS",
        activas: (n: number) => `${n} active`,
        // Sin repositorio o con HEAD separado.
        sinRama: "—",
    },
    es: {
        comandos: "comandos",
        parar: "parar",
        ayuda: "ayuda",
        salir: "salir",
        empezar: { antes: "Pulsa ", tecla: "Enter", despues: " para empezar a crear" },
        version: "VERSIÓN",
        ruta: "RUTA",
        git: "GIT",
        herramientas: "HERRAMIENTAS",
        activas: (n: number) => `${n} ${n === 1 ? "activa" : "activas"}`,
        sinRama: "—",
    },
});
