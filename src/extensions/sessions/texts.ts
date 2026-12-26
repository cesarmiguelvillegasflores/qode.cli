import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        description: "Open or rename this project's sessions, or switch to one by its id",
        interactiveOnly: "/qode:sessions requires interactive mode",
        failure: (error: string) => `The sessions couldn't be shown: ${error}`,
        menu: {
            find: "Search sessions",
            noResults: "No matching sessions",
            help: "enter open · tab rename · esc close",
        },
        groups: { current: "Current", previousOnes: "Earlier in this project", more: "More" },
        new: "New session",
        viewAll: "See all",
        noMessages: "No messages",
        now: "now",
        rename: {
            title: "Rename session",
            unnamed: "Name of the session",
            help: "enter save · esc back",
            emptyHelp: "enter use its first message · esc back",
            failure: (error: string) => `The session couldn't be renamed: ${error}`,
        },
        noSession: (id: string) => `There's no session "${id}" in this project`,
        alreadyThere: "You're already in that session",
        changing: {
            title: "Stop the agent and switch session?",
            detail: "It's still working. What it has done so far is saved in this session.",
            yes: "Yes, stop it and switch",
            no: "No, let it continue",
        },
    },
    es: {
        description: "Abrir o renombrar las sesiones de este proyecto, o cambiar a una por su id",
        interactiveOnly: "/qode:sessions solo funciona en modo interactivo",
        failure: (error) => `No se pudieron mostrar las sesiones: ${error}`,
        menu: {
            find: "Buscar sesiones",
            noResults: "Ninguna sesión coincide",
            help: "enter abrir · tab renombrar · esc cerrar",
        },
        groups: { current: "Actual", previousOnes: "Anteriores en este proyecto", more: "Más" },
        new: "Nueva sesión",
        viewAll: "Ver todas",
        noMessages: "Sin mensajes",
        now: "ahora",
        rename: {
            title: "Renombrar sesión",
            unnamed: "Nombre de la sesión",
            help: "enter guardar · esc volver",
            emptyHelp: "enter usar su primer mensaje · esc volver",
            failure: (error) => `No se pudo renombrar la sesión: ${error}`,
        },
        noSession: (id) => `No hay ninguna sesión «${id}» en este proyecto`,
        alreadyThere: "Ya estás en esa sesión",
        changing: {
            title: "¿Detener al agente y cambiar de sesión?",
            detail: "Sigue trabajando. Lo que ha hecho hasta ahora queda guardado en esta sesión.",
            yes: "Sí, detenerlo y cambiar",
            no: "No, que siga",
        },
    },
});
