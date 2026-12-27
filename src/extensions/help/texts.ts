import type { GuideId } from "../../shared/guides.ts";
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
        submenuHelp: "enter choose · esc back",
        back: "‹ Back",
        readingHelp: "↑↓ scroll · esc back",
        readOnly: "Read only. To change how qode.cli works, write your own rules.",
        rulesTemplate:
            "<!--\nYour own rules for qode.cli, for all your projects. Write them below this comment,\n" +
            "in any language. They are sent with every request, as you write them, and win over\n" +
            "qode.cli's workflow. Examples:\n  - Ask me before adding a dependency.\n" +
            "  - Write the comments in English.\n\nSave with Ctrl+S: they count from your next message. " +
            "What is inside a comment like this one\nis not sent. They don't change the permissions or " +
            "what qode.cli enforces.\n-->\n\n",
        menus: {
            workflow: "The qode workflow",
            guides: "The guides the AI follows",
            "about-skills": "Skills",
            "about-mcp": "MCP servers",
            "about-extensions": "Extensions and packages",
            "my-rules": "My rules",
        },
        docs: "Documentation: read about everything",
        entries: {
            odd: "What is ODD",
            skills: "What skills are",
            "skills-install": "How to install a skill",
            "skills-create": "How to create a skill",
            "skills-parts": "The parts of a skill",
            mcp: "What MCP servers are",
            "mcp-install": "How to add an MCP server",
            extensions: "What extensions and packages are",
            "extensions-install": "How to install a package or plugin",
            "extensions-write": "How to write your own extension",
        },
        see: {
            skills: "See and manage your skills",
            mcp: "See and manage your MCP servers",
            extensions: "See and manage your extensions",
        },
        guides: {
            rules: "The fixed rules",
            "large-task": "A large task",
            verify: "Checking a change",
            review: "Reviewing a change",
            "pull-request": "Pull requests",
            explorer: "Explorer",
            writer: "Writer",
            verifier: "Verifier",
            "review-risk": "Reviewer: risk",
            "review-reliability": "Reviewer: reliability",
            "review-resilience": "Reviewer: resilience",
            "review-readability": "Reviewer: readability",
        } satisfies Record<GuideId, string>,
        questionHelp: "enter ask · esc back",
        lesson: "Lesson",
        question: "Question",
        groups: {
            basics: "Basics",
            use: "Using qode.cli",
            extend: "Extending the agent",
            other: "Something else",
            workflow: "The qode workflow",
            yours: "Read it and change it",
            rules: "Rules and skills",
            agents: "Subagents",
            read: "Read in the documentation",
            withNull: "With null",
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
            odd: { title: "ODD (Organic Driven Development)" },
            subagents: { title: "Subagents" },
            profiles: { title: "Models and profiles" },
            review: { title: "RDD: code review" },
            "pull-requests": { title: "Pull requests" },
            skills: { title: "What is a skill?" },
            mcp: { title: "What is an MCP server?" },
            templates: { title: "Prompt templates" },
            extensions: { title: "Extensions" },
            "context-files": { title: "AGENTS.md: your project's notes" },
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
        submenuHelp: "enter elegir · esc volver",
        back: "‹ Volver",
        readingHelp: "↑↓ desplazar · esc volver",
        readOnly: "Solo lectura. Para cambiar cómo trabaja qode.cli, escribe tus propias reglas.",
        rulesTemplate:
            "<!--\nTus propias reglas para qode.cli, para todos tus proyectos. Escríbelas debajo de este\n" +
            "comentario, en el idioma que quieras. Se envían en cada petición, tal como las escribes,\n" +
            "y mandan sobre el flujo de trabajo de qode.cli. Ejemplos:\n" +
            "  - Pregúntame antes de añadir una dependencia.\n  - Escribe los comentarios en español.\n\n" +
            "Guarda con Ctrl+S: cuentan desde tu siguiente mensaje. Lo que está dentro de un comentario\n" +
            "como este no se envía. No cambian los permisos ni lo que qode.cli obliga.\n-->\n\n",
        menus: {
            workflow: "Flujo de trabajo con qode",
            guides: "Las guías que sigue la IA",
            "about-skills": "Skills",
            "about-mcp": "Servidores MCP",
            "about-extensions": "Extensiones y paquetes",
            "my-rules": "Mis reglas",
        },
        docs: "Documentación: leer sobre todo",
        entries: {
            odd: "Qué es ODD",
            skills: "Qué son las skills",
            "skills-install": "Cómo instalar una skill",
            "skills-create": "Cómo crear una skill",
            "skills-parts": "Las partes de una skill",
            mcp: "Qué son los servidores MCP",
            "mcp-install": "Cómo añadir un servidor MCP",
            extensions: "Qué son las extensiones y los paquetes",
            "extensions-install": "Cómo instalar un paquete o plugin",
            "extensions-write": "Cómo escribir tu propia extensión",
        },
        see: {
            skills: "Ver y gestionar tus skills",
            mcp: "Ver y gestionar tus servidores MCP",
            extensions: "Ver y gestionar tus extensiones",
        },
        guides: {
            rules: "Las reglas fijas",
            "large-task": "Una tarea grande",
            verify: "Comprobar un cambio",
            review: "Revisar un cambio",
            "pull-request": "Pull requests",
            explorer: "Explorador",
            writer: "Escritor",
            verifier: "Verificador",
            "review-risk": "Revisor: riesgos",
            "review-reliability": "Revisor: fiabilidad",
            "review-resilience": "Revisor: resiliencia",
            "review-readability": "Revisor: legibilidad",
        },
        questionHelp: "enter preguntar · esc volver",
        lesson: "Lección",
        question: "Pregunta",
        groups: {
            basics: "Lo básico",
            use: "Usar qode.cli",
            extend: "Ampliar el agente",
            other: "Otra cosa",
            workflow: "Flujo de trabajo con qode",
            yours: "Verlo y cambiarlo",
            rules: "Reglas y skills",
            agents: "Subagentes",
            read: "Leer en la documentación",
            withNull: "Con null",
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
            odd: { title: "ODD (Organic Driven Development)" },
            subagents: { title: "Subagentes" },
            profiles: { title: "Modelos y perfiles" },
            review: { title: "RDD: revisión del código" },
            "pull-requests": { title: "Pull requests" },
            skills: { title: "¿Qué es una skill?" },
            mcp: { title: "¿Qué es un servidor MCP?" },
            templates: { title: "Plantillas de prompt" },
            extensions: { title: "Extensiones" },
            "context-files": { title: "AGENTS.md: notas de tu proyecto" },
        },
    },
});

export type TopicId = keyof ReturnType<typeof texts>["topics"];
export type GroupId = Exclude<keyof ReturnType<typeof texts>["groups"], "other">;
// The lists that open from another: the first one is not among them.
export type SubmenuId = Exclude<keyof ReturnType<typeof texts>["menus"], "my-rules">;
// A page of the documentation, or one of its sections, offered in a submenu.
export type EntryId = keyof ReturnType<typeof texts>["entries"];
