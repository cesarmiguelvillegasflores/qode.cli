import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        commands: "commands",
        stop: "stop",
        help: "help",
        exit: "exit",
        start: { before: "Press ", key: "Enter", after: " to start creating" },
        version: "VERSION",
        path: "PATH",
        git: "GIT",
        tools: "TOOLS",
        activeOnes: (n: number) => `${n} active`,
        // Without a repository or with a detached HEAD.
        noBranch: "—",
    },
    es: {
        commands: "comandos",
        stop: "parar",
        help: "ayuda",
        exit: "salir",
        start: { before: "Pulsa ", key: "Enter", after: " para empezar a crear" },
        version: "VERSIÓN",
        path: "RUTA",
        git: "GIT",
        tools: "HERRAMIENTAS",
        activeOnes: (n: number) => `${n} ${n === 1 ? "activa" : "activas"}`,
        noBranch: "—",
    },
});
