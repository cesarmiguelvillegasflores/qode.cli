import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        once: "Allow once",
        session: "Allow for this session",
        block: "Block",
        alwaysHere: (rules: string) => `Always allow in this project: ${rules}`,
        denied: "A rule of the user forbids it",
        rules: {
            description: "See and remove the saved permissions of this project",
            title: "Saved permissions of this project · choose one to remove it",
            noneOf: "There are no saved permissions in this project",
            allow: "allow",
            deny: "deny",
            removedOne: (rule: string) => `Removed: ${rule}`,
            damaged: (path: string) => `${path} is damaged: none of its rules apply until you fix it`,
            unsaved: (path: string) => `It lasts only this session, it couldn't be saved in ${path}`,
        },
        noUi: (tool: string) =>
            `${tool} needs the user's permission and there is no interface to ask for it`,
        rejected: "The user did not allow it",
        autoBlocked: (tool: string, reason: string) => `Auto mode blocked ${tool}: ${reason}`,
        // The model reads it: always in English.
        autoReason: (reason: string) =>
            `Auto mode blocked this call: ${reason}. Do not try to get the same done another way: ` +
            "do something else, or tell the user and let them decide.",
        autoStopped: (reason: string) => `Auto mode has blocked several actions in a row. This one: ${reason}. You decide.`,
        autoUnchecked: "Auto mode could not check this action.",
        allow: (tool: string) => `Allow ${tool}?`,
        outside: (tool: string) =>
            `Allow ${tool} outside the project? (always asks)`,
        uncertain: (tool: string) =>
            `Allow ${tool}? Could not verify that it stays in the project (always asks)`,
        dangerous: "Allow dangerous command? (always asks)",
        secrets: (tool: string) =>
            `Allow ${tool} on a file that may hold keys or passwords? (always asks)`,
        sensitiveEdit: (tool: string) =>
            `Allow ${tool} on a sensitive file of the project? (always asks)`,
        onlyReads:
            "This subagent only reads: it cannot change files or run commands that change something. Use read, " +
            "grep, find, ls or simple read-only commands without redirections, variables or wildcards",
        editsNothing:
            "This subagent checks: it edits no file. Report what should change instead",
        runsNothing:
            "This subagent only edits files: it cannot run commands that change something. Say in your report what " +
            "has to be run",
        notItsPath: (paths: string) =>
            `This subagent may only edit these paths: ${paths}. If another file has to change, say so in your report`,
        inPlan:
            "Plan mode is on: nothing can be changed until the user approves a plan. Use read, grep, " +
            "find, ls or simple read-only commands (git status, git diff, git log, cat…) without " +
            "redirections, variables or wildcards",
        hiddenOnes: (files: string) =>
            `[Matches hidden in files that may hold keys or passwords: ${files}. The read tool ` +
            "asks the user for permission to see them]",
    },
    es: {
        once: "Permitir una vez",
        session: "Permitir durante esta sesión",
        block: "Bloquear",
        alwaysHere: (rules) => `Permitir siempre en este proyecto: ${rules}`,
        denied: "Una regla del usuario lo prohíbe",
        rules: {
            description: "Ver y quitar los permisos guardados de este proyecto",
            title: "Permisos guardados de este proyecto · elige uno para quitarlo",
            noneOf: "No hay permisos guardados en este proyecto",
            allow: "permitir",
            deny: "prohibir",
            removedOne: (rule) => `Quitado: ${rule}`,
            damaged: (path) => `${path} está dañado: ninguna de sus reglas vale hasta que lo arregles`,
            unsaved: (path) => `Dura solo esta sesión, no se pudo guardar en ${path}`,
        },
        noUi: (tool) =>
            `${tool} necesita el permiso del usuario y no hay una interfaz para pedirlo`,
        rejected: "El usuario no lo permitió",
        autoBlocked: (tool, reason) => `El modo auto bloqueó ${tool}: ${reason}`,
        autoReason: (reason) =>
            `Auto mode blocked this call: ${reason}. Do not try to get the same done another way: ` +
            "do something else, or tell the user and let them decide.",
        autoStopped: (reason) => `El modo auto bloqueó varias acciones seguidas. Esta: ${reason}. Tú decides.`,
        autoUnchecked: "El modo auto no pudo revisar esta acción.",
        allow: (tool) => `¿Permitir ${tool}?`,
        outside: (tool) =>
            `¿Permitir ${tool} fuera del proyecto? (siempre pregunta)`,
        uncertain: (tool) =>
            `¿Permitir ${tool}? No se pudo comprobar que quede dentro del proyecto (siempre pregunta)`,
        dangerous: "¿Permitir este comando peligroso? (siempre pregunta)",
        secrets: (tool) =>
            `¿Permitir ${tool} en un archivo que puede tener claves o contraseñas? (siempre pregunta)`,
        sensitiveEdit: (tool) =>
            `¿Permitir ${tool} en un archivo delicado del proyecto? (siempre pregunta)`,
        onlyReads:
            "Este subagente solo lee: no puede cambiar archivos ni ejecutar comandos que cambien algo. Usa read, " +
            "grep, find, ls o comandos sencillos de solo lectura, sin redirecciones, variables ni comodines",
        editsNothing:
            "Este subagente comprueba: no edita ningún archivo. Di en tu informe qué debería cambiar",
        runsNothing:
            "Este subagente solo edita archivos: no puede ejecutar comandos que cambien algo. Di en tu informe qué " +
            "hay que ejecutar",
        notItsPath: (paths) =>
            `Este subagente solo puede editar estas rutas: ${paths}. Si hay que cambiar otro archivo, dilo en tu informe`,
        inPlan:
            "El modo plan está activo: no se puede cambiar nada hasta que el usuario apruebe un plan. " +
            "Usa read, grep, find, ls o comandos sencillos de solo lectura (git status, git diff, " +
            "git log, cat…), sin redirecciones, variables ni comodines",
        hiddenOnes: (files) =>
            `[Coincidencias ocultas en archivos que pueden tener claves o contraseñas: ${files}. ` +
            "La herramienta read pide permiso al usuario para verlos]",
    },
});
