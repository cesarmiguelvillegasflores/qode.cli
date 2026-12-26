import { crearTextos } from "../../shared/language.ts";

interface TextoTema {
    titulo: string;
}

export const textos = crearTextos({
    en: {
        descripcion: "Ask null to explain a concept and practice it",
        soloInteractivo: "/help requires interactive mode",
        desconocido: (tema: string, temas: string) => `Unknown topic "${tema}". Topics: ${temas}`,
        saludo: "Hi! I'm null. What would you like to learn? Pick a topic and I'll teach you by doing.",
        preguntaLibre: "What do you want to know? Write your question and press Enter.",
        sinModelo:
            "For this I need the agent, and you haven't connected a model yet. Close this with Esc, " +
            "type /login to connect a provider and /model to pick a model. Or pick «What is a " +
            "provider?»: that one works without a model.",
        buscar: "Type to search",
        escribir: "Your question",
        ayuda: "enter learn · esc close",
        ayudaPregunta: "enter ask · esc back",
        leccion: "Lesson",
        pregunta: "Question",
        grupos: {
            basicos: "Basics",
            usar: "Using qode.cli",
            ampliar: "Extending the agent",
            otra: "Something else",
        },
        otra: "Ask about something else…",
        temas: {
            agente: { titulo: "What is an agent?" },
            modelo: { titulo: "What is a model?" },
            proveedor: { titulo: "What is a provider?" },
            contexto: { titulo: "Tokens and context window" },
            razonamiento: { titulo: "Thinking level" },
            herramientas: { titulo: "Tools and permissions" },
            sesiones: { titulo: "Sessions" },
            compactar: { titulo: "Compaction" },
            comandos: { titulo: "Commands and shortcuts" },
            flujo: { titulo: "How qode works on a task" },
            skills: { titulo: "What is a skill?" },
            mcp: { titulo: "What is an MCP server?" },
            plantillas: { titulo: "Prompt templates" },
            extensiones: { titulo: "Extensions" },
            "archivos-contexto": { titulo: "AGENTS.md and CLAUDE.md" },
        } satisfies Record<string, TextoTema>,
    },
    es: {
        descripcion: "Pedir a null que te explique un concepto y lo practiques",
        soloInteractivo: "/help solo funciona en modo interactivo",
        desconocido: (tema, temas) => `No hay ningún tema «${tema}». Temas: ${temas}`,
        saludo:
            "¡Hola! Soy null. ¿Qué quieres aprender? Elige un tema y te lo enseño con la práctica.",
        preguntaLibre: "¿Qué quieres saber? Escribe tu pregunta y pulsa Enter.",
        sinModelo:
            "Para esto necesito al agente, y aún no has conectado ningún modelo. Cierra esto con " +
            "Esc, escribe /login para conectar un proveedor y /model para elegir un modelo. O elige " +
            "«¿Qué es un proveedor?»: esa funciona sin modelo.",
        buscar: "Escribe para buscar",
        escribir: "Tu pregunta",
        ayuda: "enter aprender · esc cerrar",
        ayudaPregunta: "enter preguntar · esc volver",
        leccion: "Lección",
        pregunta: "Pregunta",
        grupos: {
            basicos: "Lo básico",
            usar: "Usar qode.cli",
            ampliar: "Ampliar el agente",
            otra: "Otra cosa",
        },
        otra: "Preguntar otra cosa…",
        temas: {
            agente: { titulo: "¿Qué es un agente?" },
            modelo: { titulo: "¿Qué es un modelo?" },
            proveedor: { titulo: "¿Qué es un proveedor?" },
            contexto: { titulo: "Tokens y ventana de contexto" },
            razonamiento: { titulo: "Nivel de razonamiento" },
            herramientas: { titulo: "Herramientas y permisos" },
            sesiones: { titulo: "Sesiones" },
            compactar: { titulo: "Compactar" },
            comandos: { titulo: "Comandos y atajos" },
            flujo: { titulo: "Cómo trabaja qode una tarea" },
            skills: { titulo: "¿Qué es una skill?" },
            mcp: { titulo: "¿Qué es un servidor MCP?" },
            plantillas: { titulo: "Plantillas de prompt" },
            extensiones: { titulo: "Extensiones" },
            "archivos-contexto": { titulo: "AGENTS.md y CLAUDE.md" },
        },
    },
});

export type IdTema = keyof ReturnType<typeof textos>["temas"];
export type IdGrupo = Exclude<keyof ReturnType<typeof textos>["grupos"], "otra">;
