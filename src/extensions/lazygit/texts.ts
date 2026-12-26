import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Open lazygit: commits, branches, push and history",
        sinGit: (tecla: string) => `lazygit needs a git repository, and this folder isn't in one. ${tecla} offers to create it`,
        trabajando: {
            titulo: "The agent is working",
            detalle:
                "It goes on while you are in lazygit, but if it needs your permission it will wait until you come back. " +
                "Avoid switching branches or discarding changes: you would be moving the files it is using.",
            si: "Open lazygit",
            no: "Not now",
        },
        instalar: (orden: string, enlace: string) =>
            "lazygit isn't installed\n\n" +
            "It's a free program to use git without typing commands: commits, branches, push, conflicts and history. " +
            `To install it, run this in another terminal:\n\n${orden}\n\nOther ways: ${enlace}`,
        copiar: "Copy the command",
        cerrar: "Close",
        copiada: (tecla: string) => `Command copied. When it's installed, press ${tecla} again`,
        sinCopiar: "The command couldn't be copied",
        fallo: (motivo: string) => `lazygit closed with an error (${motivo}). Run lazygit in another terminal to see why`,
    },
    es: {
        descripcion: "Abrir lazygit: commits, ramas, push e historial",
        sinGit: (tecla) => `lazygit necesita un repositorio de git, y esta carpeta no está en ninguno. ${tecla} te ofrece crearlo`,
        trabajando: {
            titulo: "El agente está trabajando",
            detalle:
                "Sigue mientras estás en lazygit, pero si necesita tu permiso esperará a que vuelvas. " +
                "Evita cambiar de rama o descartar cambios: moverías los archivos que está usando.",
            si: "Abrir lazygit",
            no: "Ahora no",
        },
        instalar: (orden, enlace) =>
            "lazygit no está instalado\n\n" +
            "Es un programa gratuito para usar git sin escribir comandos: commits, ramas, push, conflictos e historial. " +
            `Para instalarlo, ejecuta esto en otra terminal:\n\n${orden}\n\nOtras formas: ${enlace}`,
        copiar: "Copiar el comando",
        cerrar: "Cerrar",
        copiada: (tecla) => `Comando copiado. Cuando esté instalado, pulsa ${tecla} otra vez`,
        sinCopiar: "No se pudo copiar el comando",
        fallo: (motivo) => `lazygit se cerró con un error (${motivo}). Ejecuta lazygit en otra terminal para ver por qué`,
    },
});
