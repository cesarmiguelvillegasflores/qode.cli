import { createTexts } from "../../shared/language.ts";

interface TopicText {
    title: string;
}

export const texts = createTexts({
    en: {
        description: "Ask null to explain a concept and practice it",
        interactiveOnly: "/help requires interactive mode",
        unknown: (topic: string, topics: string) => `Unknown topic "${topic}". Topics: ${topics}`,
        greeting: "Hi! I'm null. What would you like to learn? Pick a topic and I'll teach you by doing.",
        freeQuestion: "What do you want to know? Write your question and press Enter.",
        noModel:
            "For this I need the agent, and you haven't connected a model yet. Close this with Esc, " +
            "type /login to connect a provider and /model to pick a model. Or pick «What is a " +
            "provider?»: that one works without a model.",
        find: "Type to search",
        write: "Your question",
        help: "enter learn · esc close",
        questionHelp: "enter ask · esc back",
        lesson: "Lesson",
        question: "Question",
        groups: {
            basics: "Basics",
            use: "Using qode.cli",
            extend: "Extending the agent",
            other: "Something else",
        },
        other: "Ask about something else…",
        topics: {
            agent: { title: "What is an agent?" },
            model: { title: "What is a model?" },
            provider: { title: "What is a provider?" },
            context: { title: "Tokens and context window" },
            reasoning: { title: "Thinking level" },
            tools: { title: "Tools and permissions" },
            sessions: { title: "Sessions" },
            compaction: { title: "Compaction" },
            commands: { title: "Commands and shortcuts" },
            workflow: { title: "How qode works on a task" },
            skills: { title: "What is a skill?" },
            mcp: { title: "What is an MCP server?" },
            templates: { title: "Prompt templates" },
            extensions: { title: "Extensions" },
            "context-files": { title: "AGENTS.md and CLAUDE.md" },
        } satisfies Record<string, TopicText>,
    },
    es: {
        description: "Pedir a null que te explique un concepto y lo practiques",
        interactiveOnly: "/help solo funciona en modo interactivo",
        unknown: (topic, topics) => `No hay ningún tema «${topic}». Temas: ${topics}`,
        greeting:
            "¡Hola! Soy null. ¿Qué quieres aprender? Elige un tema y te lo enseño con la práctica.",
        freeQuestion: "¿Qué quieres saber? Escribe tu pregunta y pulsa Enter.",
        noModel:
            "Para esto necesito al agente, y aún no has conectado ningún modelo. Cierra esto con " +
            "Esc, escribe /login para conectar un proveedor y /model para elegir un modelo. O elige " +
            "«¿Qué es un proveedor?»: esa funciona sin modelo.",
        find: "Escribe para buscar",
        write: "Tu pregunta",
        help: "enter aprender · esc cerrar",
        questionHelp: "enter preguntar · esc volver",
        lesson: "Lección",
        question: "Pregunta",
        groups: {
            basics: "Lo básico",
            use: "Usar qode.cli",
            extend: "Ampliar el agente",
            other: "Otra cosa",
        },
        other: "Preguntar otra cosa…",
        topics: {
            agent: { title: "¿Qué es un agente?" },
            model: { title: "¿Qué es un modelo?" },
            provider: { title: "¿Qué es un proveedor?" },
            context: { title: "Tokens y ventana de contexto" },
            reasoning: { title: "Nivel de razonamiento" },
            tools: { title: "Herramientas y permisos" },
            sessions: { title: "Sesiones" },
            compaction: { title: "Compactar" },
            commands: { title: "Comandos y atajos" },
            workflow: { title: "Cómo trabaja qode una tarea" },
            skills: { title: "¿Qué es una skill?" },
            mcp: { title: "¿Qué es un servidor MCP?" },
            templates: { title: "Plantillas de prompt" },
            extensions: { title: "Extensiones" },
            "context-files": { title: "AGENTS.md y CLAUDE.md" },
        },
    },
});

export type TopicId = keyof ReturnType<typeof texts>["topics"];
export type GroupId = Exclude<keyof ReturnType<typeof texts>["groups"], "other">;
