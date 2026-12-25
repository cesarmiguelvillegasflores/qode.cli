import type { TipoCambio } from "../../comun/cambios.ts";
import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Review the changes not yet committed in git",
        sinGit: "This folder isn't in a git repository",
        sinCambios: "There are no uncommitted changes",
        fallo: (error: string) => `The changes couldn't be shown: ${error}`,
        // Fuera de la interfaz.
        resumen: (archivos: number, mas: number, menos: number) =>
            `${archivos} ${archivos === 1 ? "file" : "files"} · +${mas} -${menos}`,
        titulo: "CHANGES",
        archivos: (n: number) => `${n} ${n === 1 ? "file" : "files"}`,
        buscar: "Search changed files",
        sinResultados: "No matching files",
        ayudaLista: "↑↓ file · enter read it · pgup/pgdn scroll · esc close",
        grupos: {
            modificado: "Modified",
            nuevo: "New",
            renombrado: "Renamed",
            borrado: "Deleted",
        } satisfies Record<TipoCambio, string>,
        ayudaDiff: (cierra: boolean) => `↑↓ scroll · ←→ file · esc ${cierra ? "close" : "back"}`,
        editarLista: "tab edit",
        editarDiff: "e edit",
        leyendo: "Reading…",
        opaco: "Its content can't be shown: it's binary, too large or can't be read",
        sinLineas: "No line changed",
        recortado: (lineas: number) => `… ${lineas} more lines`,
    },
    es: {
        descripcion: "Revisar los cambios sin confirmar en git",
        sinGit: "Esta carpeta no está en un repositorio de git",
        sinCambios: "No hay cambios sin confirmar",
        fallo: (error) => `No se pudieron mostrar los cambios: ${error}`,
        resumen: (archivos, mas, menos) =>
            `${archivos} ${archivos === 1 ? "archivo" : "archivos"} · +${mas} -${menos}`,
        titulo: "CAMBIOS",
        archivos: (n) => `${n} ${n === 1 ? "archivo" : "archivos"}`,
        buscar: "Buscar archivos cambiados",
        sinResultados: "Ningún archivo coincide",
        ayudaLista: "↑↓ archivo · enter leerlo · re pág/av pág desplazar · esc cerrar",
        grupos: {
            modificado: "Modificados",
            nuevo: "Nuevos",
            renombrado: "Renombrados",
            borrado: "Borrados",
        },
        ayudaDiff: (cierra) => `↑↓ desplazar · ←→ archivo · esc ${cierra ? "cerrar" : "volver"}`,
        editarLista: "tab editar",
        editarDiff: "e editar",
        leyendo: "Leyendo…",
        opaco: "Su contenido no se puede mostrar: es binario, muy grande o no se puede leer",
        sinLineas: "No cambió ninguna línea",
        recortado: (lineas) => `… ${lineas} líneas más`,
    },
});
