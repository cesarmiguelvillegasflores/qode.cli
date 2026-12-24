import { crearTextos } from "../../comun/idioma.ts";

interface TextoTema {
    titulo: string;
    // Lo que dice null mientras el tema está marcado: se entiende sin modelo.
    resumen: string;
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
        buscar: "Search topics",
        escribir: "Your question",
        sinResultados: "No matching topics",
        ayuda: "enter learn · type to search",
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
            agente: {
                titulo: "What is an agent?",
                resumen:
                    "An agent is a model that can act: it reads files, runs commands and edits " +
                    "code with tools, step by step, until the task is done.",
            },
            modelo: {
                titulo: "What is a model?",
                resumen:
                    "The model is the AI that thinks and writes the answers. qode.cli is the " +
                    "program around it. You switch it with /model.",
            },
            proveedor: {
                titulo: "What is a provider?",
                resumen:
                    "The provider is the company or server that runs the model, like Anthropic, " +
                    "OpenAI or a local Ollama. You connect one with /login.",
            },
            contexto: {
                titulo: "Tokens and context window",
                resumen:
                    "Models read text in tokens, small pieces of words. The context window is how " +
                    "much they can keep in mind at once.",
            },
            razonamiento: {
                titulo: "Thinking level",
                resumen:
                    "How much the model reasons before answering. More is better for hard " +
                    "problems, but slower. Shift+Tab changes it.",
            },
            herramientas: {
                titulo: "Tools and permissions",
                resumen:
                    "Tools are what the agent can do: read, run commands, edit and write. qode.cli " +
                    "asks you before anything that changes your computer.",
            },
            sesiones: {
                titulo: "Sessions",
                resumen:
                    "Each conversation is saved as a session. /new starts another, /resume brings " +
                    "an old one back and /tree goes back to an earlier message.",
            },
            compactar: {
                titulo: "Compaction",
                resumen:
                    "When the conversation gets too long, it is summarized to free space. It " +
                    "happens on its own, or with /compact.",
            },
            comandos: {
                titulo: "Commands and shortcuts",
                resumen:
                    "Commands start with / in the chat. Ctrl+P lists them all and Ctrl+K shows " +
                    "the keyboard shortcuts.",
            },
            skills: {
                titulo: "What is a skill?",
                resumen:
                    "A skill is a folder of instructions the agent loads only when a task needs " +
                    "it, like a recipe for one kind of job.",
            },
            mcp: {
                titulo: "What is an MCP server?",
                resumen:
                    "MCP connects the agent to outside programs and services, which give it new " +
                    "tools: a database, a browser, your docs…",
            },
            plantillas: {
                titulo: "Prompt templates",
                resumen:
                    "A prompt you reuse, saved as a Markdown file, that becomes its own /command.",
            },
            extensiones: {
                titulo: "Extensions",
                resumen:
                    "Code that adds features to the agent: commands, shortcuts, tools, screens. " +
                    "qode.cli itself is made of extensions.",
            },
            "archivos-contexto": {
                titulo: "AGENTS.md and CLAUDE.md",
                resumen:
                    "Files with instructions about your project that the agent reads in every " +
                    "conversation: how to test, the style, what not to touch.",
            },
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
        buscar: "Buscar temas",
        escribir: "Tu pregunta",
        sinResultados: "Ningún tema coincide",
        ayuda: "enter aprender · escribe para buscar",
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
            agente: {
                titulo: "¿Qué es un agente?",
                resumen:
                    "Un agente es un modelo que puede actuar: lee archivos, ejecuta comandos y " +
                    "edita código con herramientas, paso a paso, hasta terminar la tarea.",
            },
            modelo: {
                titulo: "¿Qué es un modelo?",
                resumen:
                    "El modelo es la IA que piensa y escribe las respuestas. qode.cli es el " +
                    "programa que lo rodea. Se cambia con /model.",
            },
            proveedor: {
                titulo: "¿Qué es un proveedor?",
                resumen:
                    "El proveedor es la empresa o el servidor que ejecuta el modelo, como " +
                    "Anthropic, OpenAI o un Ollama local. Se conecta con /login.",
            },
            contexto: {
                titulo: "Tokens y ventana de contexto",
                resumen:
                    "Los modelos leen el texto en tokens, trocitos de palabras. La ventana de " +
                    "contexto es cuánto pueden tener en mente a la vez.",
            },
            razonamiento: {
                titulo: "Nivel de razonamiento",
                resumen:
                    "Cuánto piensa el modelo antes de responder. Más ayuda con problemas " +
                    "difíciles, pero tarda más. Se cambia con Shift+Tab.",
            },
            herramientas: {
                titulo: "Herramientas y permisos",
                resumen:
                    "Las herramientas son lo que el agente puede hacer: leer, ejecutar comandos, " +
                    "editar y escribir. qode.cli te pregunta antes de cambiar algo en tu equipo.",
            },
            sesiones: {
                titulo: "Sesiones",
                resumen:
                    "Cada conversación se guarda como una sesión. /new empieza otra, /resume " +
                    "recupera una anterior y /tree vuelve a un mensaje anterior.",
            },
            compactar: {
                titulo: "Compactar",
                resumen:
                    "Cuando la conversación es muy larga, se resume para liberar espacio. Pasa " +
                    "solo, o con /compact.",
            },
            comandos: {
                titulo: "Comandos y atajos",
                resumen:
                    "Los comandos empiezan por / en el chat. Ctrl+P los muestra todos y Ctrl+K " +
                    "enseña los atajos de teclado.",
            },
            skills: {
                titulo: "¿Qué es una skill?",
                resumen:
                    "Una skill es una carpeta de instrucciones que el agente carga solo cuando " +
                    "una tarea la necesita, como una receta para un tipo de trabajo.",
            },
            mcp: {
                titulo: "¿Qué es un servidor MCP?",
                resumen:
                    "MCP conecta el agente con programas y servicios externos, que le dan " +
                    "herramientas nuevas: una base de datos, un navegador, tu documentación…",
            },
            plantillas: {
                titulo: "Plantillas de prompt",
                resumen:
                    "Un prompt que reutilizas, guardado en un archivo Markdown, que se convierte " +
                    "en su propio /comando.",
            },
            extensiones: {
                titulo: "Extensiones",
                resumen:
                    "Código que añade funciones al agente: comandos, atajos, herramientas, " +
                    "pantallas. qode.cli está hecho de extensiones.",
            },
            "archivos-contexto": {
                titulo: "AGENTS.md y CLAUDE.md",
                resumen:
                    "Archivos con instrucciones sobre tu proyecto que el agente lee en cada " +
                    "conversación: cómo probar, el estilo, qué no tocar.",
            },
        },
    },
});

export type IdTema = keyof ReturnType<typeof textos>["temas"];
export type IdGrupo = Exclude<keyof ReturnType<typeof textos>["grupos"], "otra">;
