import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Open or rename this project's sessions, or switch to one by its id",
        soloInteractivo: "/qode:sessions requires interactive mode",
        fallo: (error: string) => `The sessions couldn't be shown: ${error}`,
        menu: {
            buscar: "Search sessions",
            sinResultados: "No matching sessions",
            ayuda: "enter open · tab rename · esc close",
        },
        grupos: { actual: "Current", anteriores: "Earlier in this project", mas: "More" },
        nueva: "New session",
        verTodas: "See all",
        sinMensajes: "No messages",
        ahora: "now",
        renombrar: {
            titulo: "Rename session",
            sinNombre: "Name of the session",
            ayuda: "enter save · esc back",
            ayudaVacio: "enter use its first message · esc back",
            fallo: (error: string) => `The session couldn't be renamed: ${error}`,
        },
        sinSesion: (id: string) => `There's no session "${id}" in this project`,
        yaEsta: "You're already in that session",
        cambiando: {
            titulo: "Stop the agent and switch session?",
            detalle: "It's still working. What it has done so far is saved in this session.",
            si: "Yes, stop it and switch",
            no: "No, let it continue",
        },
    },
    es: {
        descripcion: "Abrir o renombrar las sesiones de este proyecto, o cambiar a una por su id",
        soloInteractivo: "/qode:sessions solo funciona en modo interactivo",
        fallo: (error) => `No se pudieron mostrar las sesiones: ${error}`,
        menu: {
            buscar: "Buscar sesiones",
            sinResultados: "Ninguna sesión coincide",
            ayuda: "enter abrir · tab renombrar · esc cerrar",
        },
        grupos: { actual: "Actual", anteriores: "Anteriores en este proyecto", mas: "Más" },
        nueva: "Nueva sesión",
        verTodas: "Ver todas",
        sinMensajes: "Sin mensajes",
        ahora: "ahora",
        renombrar: {
            titulo: "Renombrar sesión",
            sinNombre: "Nombre de la sesión",
            ayuda: "enter guardar · esc volver",
            ayudaVacio: "enter usar su primer mensaje · esc volver",
            fallo: (error) => `No se pudo renombrar la sesión: ${error}`,
        },
        sinSesion: (id) => `No hay ninguna sesión «${id}» en este proyecto`,
        yaEsta: "Ya estás en esa sesión",
        cambiando: {
            titulo: "¿Detener al agente y cambiar de sesión?",
            detalle: "Sigue trabajando. Lo que ha hecho hasta ahora queda guardado en esta sesión.",
            si: "Sí, detenerlo y cambiar",
            no: "No, que siga",
        },
    },
});
