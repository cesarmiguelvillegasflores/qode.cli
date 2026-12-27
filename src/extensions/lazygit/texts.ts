import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        description: "Open lazygit: commits, branches, push and history",
        noGit: (key: string) => `lazygit needs a git repository, and this folder isn't in one. ${key} offers to create it`,
        working: {
            title: "The agent is working",
            detail:
                "It goes on while you are in lazygit, but if it needs your permission it will wait until you come back. " +
                "Avoid switching branches or discarding changes: you would be moving the files it is using.",
            yes: "Open lazygit",
            no: "Not now",
        },
        install: (order: string, link: string) =>
            "lazygit isn't installed\n\n" +
            "It's a free program to use git without typing commands: commits, branches, push, conflicts and history. " +
            `To install it, run this in another terminal:\n\n${order}\n\nOther ways: ${link}`,
        copy: "Copy the command",
        close: "Close",
        copiedOne: (key: string) => `Command copied. When it's installed, press ${key} again`,
        notCopying: "The command couldn't be copied",
        failure: (reason: string) => `lazygit closed with an error (${reason}). Run lazygit in another terminal to see why`,
    },
    es: {
        description: "Abrir lazygit: commits, ramas, push e historial",
        noGit: (key) => `lazygit necesita un repositorio de git, y esta carpeta no está en ninguno. ${key} te ofrece crearlo`,
        working: {
            title: "El agente está trabajando",
            detail:
                "Sigue mientras estás en lazygit, pero si necesita tu permiso esperará a que vuelvas. " +
                "Evita cambiar de rama o descartar cambios: moverías los archivos que está usando.",
            yes: "Abrir lazygit",
            no: "Ahora no",
        },
        install: (order, link) =>
            "lazygit no está instalado\n\n" +
            "Es un programa gratuito para usar git sin escribir comandos: commits, ramas, push, conflictos e historial. " +
            `Para instalarlo, ejecuta esto en otra terminal:\n\n${order}\n\nOtras formas: ${link}`,
        copy: "Copiar el comando",
        close: "Cerrar",
        copiedOne: (key) => `Comando copiado. Cuando esté instalado, pulsa ${key} otra vez`,
        notCopying: "No se pudo copiar el comando",
        failure: (reason) => `lazygit se cerró con un error (${reason}). Ejecuta lazygit en otra terminal para ver por qué`,
    },
});
