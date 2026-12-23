import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        comandos: "commands",
        parar: "stop",
        modelo: "model",
        salir: "exit",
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
        modelo: "modelo",
        salir: "salir",
        version: "VERSIÓN",
        ruta: "RUTA",
        git: "GIT",
        herramientas: "HERRAMIENTAS",
        activas: (n: number) => `${n} ${n === 1 ? "activa" : "activas"}`,
        sinRama: "—",
    },
});
