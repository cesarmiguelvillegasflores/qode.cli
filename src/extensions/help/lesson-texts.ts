import { createTexts } from "../../shared/language.ts";
import type { State } from "./state.ts";
import type { Info } from "./lessons.ts";

// What null says at each step of each lesson, written beforehand. The functions receive what is
// known about the user (model, skills, keys…) and what is going on (which screen is open, what
// they have already done).
type Text = string | ((info: Info, status: State) => string);

export const lessonTexts = createTexts({
    en: {
        continueFooter: "enter next · ← back · esc exit",
        finalFooter: "enter done · ← back",
        waitFooter: "your turn · → skip · esc exit",
        agentFooter: "the agent is working · → skip",
        // With something typed, Enter sends it: to go on the chat must be emptied.
        typedChatFooter: "empty the chat to go on · → skip",
        // With a menu open, the keys belong to the menu: Ctrl+H gives them to null.
        menuFooter: "ctrl+h to skip or exit the lesson",
        // The same with the pointer: the first two are pressed in the balloon.
        menuMouseFooter: "skip · exit · ctrl+h use the keys",
        // null has the keyboard.
        controlFooter: "→ skip · ← back · esc exit · ctrl+h back to qode.cli",
        closing: "Done! Press Ctrl+H whenever you want to learn something else or ask me anything.",
        // What null says if the user opens something the lesson did not expect.
        reactions: {
            login: "This is the list of providers you can connect. When you close it (Esc), we'll carry on.",
            models: "This is the list of models. Pick one or press Esc; then we'll carry on.",
            reasoning: "Here you choose how much the model thinks. Close it with Esc and we'll carry on.",
            settings: "These are qode.cli's settings. Change whatever you like; when you close them, we'll carry on.",
            sessions: "These are your saved conversations. Press Esc to stay in this one and carry on.",
            tree: "This is the conversation tree: you can go back to an earlier message. Esc to carry on.",
            mcp: "These are your MCP servers. When you close this (Esc), we'll carry on.",
            commands: "This is the command menu. Look around; when you close it, we'll carry on.",
            shortcuts: "These are the keyboard shortcuts. When you close them, we'll carry on.",
            permission: (i: Info) =>
                `${i.tool ?? "A tool"} needs your permission: allow once, for the session, always, or block. You decide.`,
            other: "I'll wait here until you close this, and we'll carry on.",
        },
        agent: {
            what:
                "An agent is an AI that doesn't just answer: it acts. It reads your files, runs " +
                "commands and edits code with tools, step by step, until the task is done. " +
                "qode.cli is one.",
            chat: "This is the chat. Try it: type something like «what files are in this folder?» and press Enter.",
            look: (i: Info) =>
                i.tool
                    ? `Look: it's using the ${i.tool} tool to find out. It thinks, acts, looks ` +
                      "at the result and keeps going until it can answer you."
                    : "Look: it's deciding what to do. When it needs to, it uses a tool, looks at the " +
                      "result and keeps going until it can answer you.",
            withoutTyping:
                "No problem. Whenever you want, write any question in the chat and press Enter: you'll " +
                "see the agent think, use tools and answer you.",
        },
        model: {
            what:
                "The model is the AI brain that reads your messages and writes the answers. " +
                "qode.cli is the body around it: the chat, the tools, the permissions.",
            bar: (i: Info) =>
                i.model
                    ? `Right now ${i.model} is answering you. You can always see it up here.`
                    : "Up here you'll see which model answers you once you connect one.",
            change: (i: Info) =>
                `Press ${i.keys.model} (or type /model and Enter) to see the models you can use.`,
            choose: "This is the model list. Pick one with Enter, or press Esc to keep yours.",
            wasChanged: (i: Info, e: State): string =>
                e.history.happened("model")
                    ? `${i.model ?? "Your new model"} answers you now. Models differ in quality, speed ` +
                      "and price: try a few!"
                    : e.history.saw("models")
                      ? `You kept ${i.model ?? "your model"}. Change it whenever you want: models ` +
                        "differ in quality, speed and price."
                      : `Whenever you want to change it, press ${i.keys.model} or type /model. ` +
                        "Models differ in quality, speed and price.",
        },
        provider: {
            what:
                "The provider is the company or server that runs the model: Anthropic, OpenAI, " +
                "Google, OpenRouter… or Ollama on your own computer.",
            bar: (i: Info) =>
                i.provider
                    ? `You're using ${i.provider}. You connect to it with an account or an API key.`
                    : "You haven't connected a provider yet: that's the first step to use qode.cli.",
            login: "Type /login and press Enter (or find it with Ctrl+P) to see the providers you can connect.",
            inLogin:
                "This is where you connect a provider: first you choose how to sign in (with an account " +
                "or an API key), then the provider. Go ahead if you want, or press Esc when you're done " +
                "looking.",
            secrets: (_i: Info, e: State): string =>
                (e.history.saw("login") ? "" : "Whenever you want to connect one, type /login. ") +
                "Your keys are saved in ~/.pi/agent/auth.json. Never share or commit that file.",
        },
        context: {
            what:
                "Models read text in tokens, small pieces of words. The context window is how many " +
                "tokens they can keep in mind at once: your messages, the answers, the files they read…",
            bar: (i: Info): string =>
                i.model
                    ? "Up here, on the right of the top bar, you see what percentage of the window this conversation uses."
                    : "Once you connect a model, the right of the top bar shows what percentage of the window " +
                      "the conversation uses.",
            session: "Type /session and press Enter to see the details of this conversation.",
            tip: (_i: Info, e: State): string =>
                (e.history.sending("/session") ? "Up there you have the tokens and cost of this conversation. " : "") +
                "When the context fills up, qode.cli summarizes the oldest messages. For a new task, " +
                "/new starts with an empty context.",
        },
        reasoning: {
            what:
                "The thinking level is how much the model reasons before answering. More helps with " +
                "hard problems, but it's slower and uses more tokens.",
            bar: "Up here, next to the model, you see the current level.",
            change: "Press Shift+↑ to make it think more, or Shift+↓ to think less. Try it now.",
            color: (_i: Info, e: State): string =>
                e.history.happened("reasoning")
                    ? "See? The level changes color up here. Change it whenever you want."
                    : "Each level has its own color up here. Press Shift+↑ or Shift+↓ whenever you " +
                      "want to change it, and you'll see it change.",
            noLevels: (i: Info) =>
                `${i.model ?? "Your current model"} doesn't let you choose how much it thinks. With a ` +
                "model that does, you'll see the level up here, next to its name.",
        },
        tools: {
            what: "Tools are the agent's hands: reading files, searching, running commands, editing and writing.",
            folder:
                "qode.cli works in this folder. It reads and searches freely, but in manual mode it asks " +
                "you before changing anything or running a command.",
            manual: "In this mode I don't ask you. To see how I do, press Shift+Tab until it says «manual» here.",
            ask: (_i: Info, e: State): string =>
                "Let's see it: type «create a file test.txt with a greeting» and press Enter." +
                (e.mode === "manual" ? " You'll be able to say no." : ""),
            waiting: (_i: Info, e: State): string =>
                "Watch: to create the file it has to write to your disk" +
                { manual: ", and that asks you first…", auto: "…", plan: ", so first it will propose a plan…" }[e.mode],
            permission: (i: Info) =>
                `This is a permission request for ${i.tool ?? "a tool"}: allow once, allow for ` +
                "the whole session, always in this project (commands), or block. You decide.",
            end: (_i: Info, e: State): string =>
                (e.history.saw("permission")
                    ? "That's how you stay in control. "
                    : e.history.sending()
                      ? "This time it didn't need to ask you. "
                      : "In manual mode, when the agent wants to change a file or run a command, it asks you first: " +
                        "once, for the session, or block. ") +
                "Dangerous commands and files outside this folder always ask, even if you allowed the session.",
            modes:
                "This is the mode. Auto, the one I start in, does not ask: what could do harm is checked " +
                "first and blocked. Manual asks before each change and plan changes nothing until you approve its plan. " +
                "Shift+Tab switches.",
        },
        sessions: {
            what: "Each conversation is saved as a session, so you can come back to it later.",
            session: "Type /session and press Enter to see this one.",
            more: (_i: Info, e: State): string =>
                (e.history.sending("/session") ? "Up there you have its details. " : "") +
                "/resume brings back an older one, /tree goes back to an earlier message to try " +
                "another path, and /new starts from scratch. I'll leave when you switch sessions.",
        },
        odd: {
            what: "ODD, Organic Driven Development, is how I work on every request. «Organic»: the process grows with the task, small work stays light and big work leaves a record.",
            authorize: "First, I only change files if you ask for a change. Questions, reviews and proposals stay read-only.",
            explore: "Before deciding anything, I read your code, as much as the request needs. If it's a lot, I can send explorer subagents.",
            ask: "What changes what you get, I ask you instead of assuming it: one question per decision, and you can write your own answer.",
            size: "With that settled, I size the task: small or large, there is no medium one. You see which.",
            small: "A small task, a fix or a detail with a clear outcome, is just done, without ceremony.",
            large: "A large one (a new feature, several parts, things that could get lost) I tell you about, list its steps and tick them off in TASKS.",
            branch: "For a large one I ask you: a branch in its own folder, next to the project, or here. And whether to commit after each task.",
            document: "It gets a document, odd/tasks/name.md: what you asked in your words, the tasks with the proof of each, the risk and a log. It's yours to read and edit.",
            verify: "Where there are tests, I write the test first. And before saying «done» I check it for real and tell you what failed, if anything did.",
            closing: "I close with what is pending and its risk. If something is missing, ask.",
            resume: "/qode:work lists those documents: open one, or continue it another day. If one is unfinished, I'll tell you when you open qode.cli.",
            turnOff: "/qode:workflow turns this off or on, and writes documents in English to spend less. Your AGENTS.md wins over it, and in this submenu you can read my guides and write rules of your own.",
        },
        subagents: {
            what: "I can send subagents, helpers that each do one task and report back. They don't see our conversation.",
            kinds: "Explorers only read; writers do separate parts of a large task; a verifier checks a risky change without editing it.",
            panel: "Each one is a null of its own color, in the SUBAGENTS panel on the right, with what it's doing.",
            screen: "Alt+W or /qode:agents shows the work of each one, also of other sessions. Esc stops them.",
        },
        profiles: {
            what: "Each role can have its own model: me, the explorer, the writer, the verifier, the reviewers and the auto mode check.",
            open: "/qode:profiles shows them and lets you choose each model, how much it thinks and a backup one.",
            recommended: "It also offers Quality, Balanced and Saving, made from your provider's models. Keep it as your default or for one project.",
        },
        review: {
            what: "RDD is reviewing before delivering. Here it is a light version: it runs when you ask for it.",
            command: "/qode:review sends four reviewers that only read your changes: risks, reliability, resilience and readability. I put what they find together.",
            verifier: "And a large task of high risk, such as passwords or stored data, is not closed until a verifier checks it, unless you say so.",
        },
        "pull-requests": {
            what: "A pull request is asking for your branch to be joined to the main one, so that someone reviews it first. I only open one if you ask.",
            size: "A huge one is reviewed badly. Above some 400 lines written, I ask you: split it into chained ones, each on the one before, or a single one.",
            ask: "When your change is ready, ask for it: «open a pull request». With GitHub you need gh signed in; without it, I give you the text.",
        },
        compaction: {
            what:
                "When the conversation gets very long, qode.cli summarizes the oldest messages to " +
                "make room. That's compacting.",
            bar: "It happens on its own when the context percentage, on the right of the top bar, gets close to the limit.",
            manual:
                "You can also do it yourself with /compact, and say what to keep: «/compact keep " +
                "the decisions about the database».",
        },
        commands: {
            what: "Commands are shortcuts that start with /. They change settings or do things without asking the model.",
            bar: "Try it: type / in the chat.",
            menu: (_i: Info, e: State): string =>
                (e.chat.startsWith("/") ? "Those are the suggestions. Now press" : "Press") +
                " Ctrl+P to see every command, by group.",
            choose: "Type to search: Enter runs a command and Tab writes it in the chat. Try «theme» and Enter.",
            shortcuts: "Ctrl+K shows every keyboard shortcut. And Ctrl+H brings me back!",
        },
        skills: {
            what:
                "A skill is a recipe for one kind of job: instructions the agent reads only when a " +
                "task needs them, so they don't fill up its context.",
            open: "Let's use one. Press Ctrl+P and type «skill».",
            here: (_i: Info, e: State): string =>
                e.screen === "commands"
                    ? "These are your skills. Move to one and press Tab: it's written in the chat for you."
                    : e.history.saw("commands")
                      ? "Press Ctrl+P again and type «skill» to see your skills."
                      : "Press Ctrl+P and type «skill» to see your skills.",
            write: (_i: Info, e: State): string =>
                e.chat.startsWith("/skill:")
                    ? "That's it! Now write after it what you want it to do and press Enter."
                    : "You can also type it yourself: /skill: and its name, then what you want it to do, and Enter.",
            works: "The agent is reading the skill's instructions and following them for your request.",
            unused:
                "Whenever you use one, the agent reads its instructions and follows them for your request.",
            without:
                "You don't have skills yet. Each one is a folder with a SKILL.md in " +
                "~/.pi/agent/skills/. You can ask the agent to write one for you!",
        },
        mcp: {
            what:
                "MCP connects the agent to other programs, called servers, that give it new tools: " +
                "a database, a browser, your docs…",
            see: "Type /mcp and press Enter to see your servers.",
            empty: "Looks like you don't have servers yet. That's fine: here's how to add one.",
            lookAt: "Whenever you want to see your servers, type /mcp.",
            menu: "From here you can sign in, reconnect or turn servers on and off. Close it with Esc.",
            add:
                "To add one, in another terminal: qode mcp add filesystem -- npx -y " +
                "@modelcontextprotocol/server-filesystem .",
        },
        templates: {
            what: "A prompt template is a message you reuse, saved in a file, that becomes its own /command.",
            see: (i: Info) => `You have ${i.templates.length}. Type / in the chat and look for /${i.templates[0] ?? ""}.`,
            create:
                "Create ~/.pi/agent/prompts/review.md with a prompt inside, type /reload, and " +
                "/review will send it for you.",
        },
        extensions: {
            what: "Extensions add features to the agent: commands, shortcuts, tools, whole screens.",
            bar: "This bar is an extension of qode.cli. So are the start screen, the menus… and me.",
            where:
                "Yours go in ~/.pi/agent/extensions/. They run with full access to your computer, " +
                "so only install ones you trust.",
        },
        "context-files": {
            what:
                "AGENTS.md is a file of notes for the agent about your project: how to test it, " +
                "the style, what not to touch.",
            reads: "The agent reads it at the start of every conversation, from this folder and the ones above it.",
            create: "Want one? Ask the agent: «create a short AGENTS.md for this project».",
        },
    } satisfies Record<string, Text | Record<string, Text>>,
    es: {
        continueFooter: "enter seguir · ← volver · esc salir",
        finalFooter: "enter terminar · ← volver",
        waitFooter: "te toca · → saltar · esc salir",
        agentFooter: "el agente trabaja · → saltar",
        typedChatFooter: "vacía el chat para seguir · → saltar",
        menuFooter: "ctrl+h para saltar o salir de la lección",
        menuMouseFooter: "saltar · salir · ctrl+h usar las teclas",
        controlFooter: "→ saltar · ← volver · esc salir · ctrl+h volver a qode.cli",
        closing: "¡Listo! Pulsa Ctrl+H cuando quieras aprender otra cosa o preguntarme lo que sea.",
        reactions: {
            login: "Esta es la lista de proveedores que puedes conectar. Cuando la cierres (Esc), seguimos.",
            models: "Esta es la lista de modelos. Elige uno o pulsa Esc; luego seguimos.",
            reasoning: "Aquí eliges cuánto piensa el modelo. Ciérralo con Esc y seguimos.",
            settings: "Estos son los ajustes de qode.cli. Cambia lo que quieras; cuando los cierres, seguimos.",
            sessions: "Estas son tus conversaciones guardadas. Pulsa Esc para quedarte en esta y seguir.",
            tree: "Este es el árbol de la conversación: puedes volver a un mensaje anterior. Esc para seguir.",
            mcp: "Estos son tus servidores MCP. Cuando cierres esto (Esc), seguimos.",
            commands: "Este es el menú de comandos. Mira lo que quieras; cuando lo cierres, seguimos.",
            shortcuts: "Estos son los atajos de teclado. Cuando los cierres, seguimos.",
            permission: (i) =>
                `${i.tool ?? "Una herramienta"} necesita tu permiso: una vez, para la sesión, siempre o bloquear. Tú decides.`,
            other: "Te espero aquí hasta que cierres esto, y seguimos.",
        },
        agent: {
            what:
                "Un agente es una IA que no solo responde: actúa. Lee tus archivos, ejecuta " +
                "comandos y edita código con herramientas, paso a paso, hasta terminar la tarea. " +
                "qode.cli es uno.",
            chat: "Este es el chat. Pruébalo: escribe algo como «¿qué archivos hay en esta carpeta?» y pulsa Enter.",
            look: (i) =>
                i.tool
                    ? `Mira: está usando la herramienta ${i.tool} para averiguarlo. Piensa, ` +
                      "actúa, mira el resultado y sigue hasta poder responderte."
                    : "Mira: está decidiendo qué hacer. Cuando lo necesita, usa una herramienta, mira " +
                      "el resultado y sigue hasta poder responderte.",
            withoutTyping:
                "No pasa nada. Cuando quieras, escribe cualquier pregunta en el chat y pulsa Enter: " +
                "verás cómo el agente piensa, usa herramientas y te responde.",
        },
        model: {
            what:
                "El modelo es el cerebro de IA que lee tus mensajes y escribe las respuestas. " +
                "qode.cli es el cuerpo que lo rodea: el chat, las herramientas, los permisos.",
            bar: (i) =>
                i.model
                    ? `Ahora mismo te responde ${i.model}. Siempre lo verás aquí arriba.`
                    : "Aquí arriba verás qué modelo te responde cuando conectes uno.",
            change: (i) =>
                `Pulsa ${i.keys.model} (o escribe /model y Enter) para ver los modelos que puedes usar.`,
            choose: "Esta es la lista de modelos. Elige uno con Enter, o pulsa Esc para quedarte con el tuyo.",
            wasChanged: (i, e) =>
                e.history.happened("model")
                    ? `Ahora te responde ${i.model ?? "tu nuevo modelo"}. Los modelos cambian en ` +
                      "calidad, velocidad y precio: ¡prueba varios!"
                    : e.history.saw("models")
                      ? `Te quedaste con ${i.model ?? "tu modelo"}. Cámbialo cuando quieras: los ` +
                        "modelos cambian en calidad, velocidad y precio."
                      : `Cuando quieras cambiarlo, pulsa ${i.keys.model} o escribe /model. Los ` +
                        "modelos cambian en calidad, velocidad y precio.",
        },
        provider: {
            what:
                "El proveedor es la empresa o el servidor que ejecuta el modelo: Anthropic, OpenAI, " +
                "Google, OpenRouter… u Ollama en tu propio equipo.",
            bar: (i) =>
                i.provider
                    ? `Usas ${i.provider}. Te conectas a él con una cuenta o una clave de API.`
                    : "Aún no has conectado ningún proveedor: es el primer paso para usar qode.cli.",
            login: "Escribe /login y pulsa Enter (o búscalo con Ctrl+P) para ver los proveedores que puedes conectar.",
            inLogin:
                "Aquí conectas un proveedor: primero eliges cómo iniciar sesión (con una cuenta o con " +
                "una clave de API) y luego el proveedor. Hazlo si quieres, o sal con Esc cuando termines " +
                "de mirar.",
            secrets: (_i, e) =>
                (e.history.saw("login") ? "" : "Cuando quieras conectar uno, escribe /login. ") +
                "Tus claves se guardan en ~/.pi/agent/auth.json. Nunca compartas ni subas ese archivo.",
        },
        context: {
            what:
                "Los modelos leen el texto en tokens, trocitos de palabras. La ventana de contexto es " +
                "cuántos tokens pueden tener en mente a la vez: tus mensajes, las respuestas, los " +
                "archivos que leen…",
            bar: (i) =>
                i.model
                    ? "Aquí arriba, a la derecha de la barra, ves qué porcentaje de la ventana usa esta conversación."
                    : "Cuando conectes un modelo, a la derecha de la barra superior verás qué porcentaje de la " +
                      "ventana usa la conversación.",
            session: "Escribe /session y pulsa Enter para ver los detalles de esta conversación.",
            tip: (_i, e) =>
                (e.history.sending("/session") ? "Ahí arriba tienes los tokens y el coste de esta conversación. " : "") +
                "Cuando el contexto se llena, qode.cli resume los mensajes más antiguos. Para una tarea " +
                "nueva, /new empieza con el contexto vacío.",
        },
        reasoning: {
            what:
                "El nivel de razonamiento es cuánto piensa el modelo antes de responder. Más ayuda " +
                "con problemas difíciles, pero tarda más y gasta más tokens.",
            bar: "Aquí arriba, junto al modelo, ves el nivel actual.",
            change: "Pulsa Shift+↑ para que piense más o Shift+↓ para que piense menos. Pruébalo ahora.",
            color: (_i, e) =>
                e.history.happened("reasoning")
                    ? "¿Ves? El nivel cambia de color aquí arriba. Cámbialo cuando quieras."
                    : "Cada nivel tiene su color aquí arriba. Pulsa Shift+↑ o Shift+↓ cuando quieras " +
                      "cambiarlo y lo verás cambiar.",
            noLevels: (i) =>
                `${i.model ?? "Tu modelo actual"} no deja elegir cuánto piensa. Con un modelo que sí, ` +
                "verás el nivel aquí arriba, junto a su nombre.",
        },
        tools: {
            what:
                "Las herramientas son las manos del agente: leer archivos, buscar, ejecutar " +
                "comandos, editar y escribir.",
            folder:
                "qode.cli trabaja en esta carpeta. Lee y busca sin pedir permiso, pero en el modo manual " +
                "te pregunta antes de cambiar algo o de ejecutar un comando.",
            manual: "En este modo no te pregunto. Para ver cómo lo hago, pulsa Shift+Tab hasta que aquí diga «manual».",
            ask: (_i, e) =>
                "Veámoslo: escribe «crea un archivo prueba.txt con un saludo» y pulsa Enter." +
                (e.mode === "manual" ? " Podrás decir que no." : ""),
            waiting: (_i, e) =>
                "Mira: para crear el archivo tiene que escribir en tu disco" +
                { manual: ", y eso te lo pregunta antes…", auto: "…", plan: ", así que antes propondrá un plan…" }[e.mode],
            permission: (i) =>
                `Esto es una petición de permiso para ${i.tool ?? "una herramienta"}: permitir ` +
                "una vez, toda la sesión, siempre en este proyecto (comandos) o bloquear. Tú decides.",
            end: (_i, e) =>
                (e.history.saw("permission")
                    ? "Así mantienes el control. "
                    : e.history.sending()
                      ? "Esta vez no hizo falta preguntarte. "
                      : "En el modo manual, cuando el agente quiera cambiar un archivo o ejecutar un comando, te preguntará " +
                        "antes: una vez, para la sesión o bloquear. ") +
                "Los comandos peligrosos y los archivos fuera de esta carpeta preguntan siempre, " +
                "aunque hayas permitido la sesión.",
            modes:
                "Este es el modo. Auto, con el que empiezo, no pregunta: lo que puede hacer daño se revisa " +
                "antes y se bloquea. Manual pregunta antes de cada cambio y plan no cambia nada hasta que apruebas su plan. " +
                "Shift+Tab cambia de modo.",
        },
        sessions: {
            what: "Cada conversación se guarda como una sesión, para que puedas volver a ella más tarde.",
            session: "Escribe /session y pulsa Enter para ver esta.",
            more: (_i, e) =>
                (e.history.sending("/session") ? "Ahí arriba tienes sus detalles. " : "") +
                "/resume recupera una anterior, /tree vuelve a un mensaje anterior para probar otro " +
                "camino y /new empieza de cero. Yo me iré cuando cambies de sesión.",
        },
        odd: {
            what: "ODD, Organic Driven Development, es mi forma de trabajar en cada petición. «Orgánico»: el proceso crece con la tarea, lo pequeño va ligero y lo grande deja registro.",
            authorize: "Primero, solo cambio archivos si pides un cambio. Las preguntas, revisiones y propuestas son de solo lectura.",
            explore: "Antes de decidir nada leo tu código, lo que la petición necesite. Si es mucho, puedo enviar subagentes exploradores.",
            ask: "Lo que cambia lo que vas a recibir te lo pregunto en vez de suponerlo: una pregunta por decisión, y puedes escribir tu propia respuesta.",
            size: "Con eso claro, mido la tarea: pequeña o grande, no hay mediana. Ves cuál es.",
            small: "Una tarea pequeña, un arreglo o un detalle con un resultado claro, se hace sin ceremonia.",
            large: "Una grande (una función nueva, varias partes, cosas que se podrían perder) te la aviso, listo sus pasos y los marco en TAREAS.",
            branch: "En una grande te pregunto: una rama en su propia carpeta, junto al proyecto, o aquí. Y si hago commit al terminar cada tarea.",
            document: "Lleva un documento, odd/tasks/nombre.md: lo que pediste con tus palabras, las tareas con su prueba, el riesgo y un registro. Puedes leerlo y editarlo.",
            verify: "Donde hay pruebas, escribo la prueba primero. Y antes de decir «listo» lo compruebo de verdad y te digo qué falló, si algo falló.",
            closing: "Cierro con lo pendiente y su riesgo. Si falta algo, pídelo.",
            resume: "/qode:work lista esos documentos: ábrelos o continúalos otro día. Si queda uno a medias, te lo digo al abrir qode.cli.",
            turnOff: "Con /qode:workflow la apagas o enciendes, y pasas los documentos a inglés para gastar menos. Tu AGENTS.md manda sobre ella, y en este submenú puedes leer mis guías y escribir tus propias reglas.",
        },
        subagents: {
            what: "Puedo enviar subagentes, ayudantes que hacen cada uno un encargo y me informan. No ven nuestra conversación.",
            kinds: "Los exploradores solo leen; los escritores hacen partes separadas de una tarea grande; un verificador comprueba un cambio delicado sin editarlo.",
            panel: "Cada uno es un null de su color, en el panel SUBAGENTES de la derecha, con lo que está haciendo.",
            screen: "Con Alt+W o /qode:agents ves el trabajo de cada uno, también el de otras sesiones. Esc los detiene.",
        },
        profiles: {
            what: "Cada rol puede tener su modelo: yo, el explorador, el escritor, el verificador, los revisores y el revisor del modo auto.",
            open: "/qode:profiles los muestra y te deja elegir el modelo de cada uno, cuánto razona y uno de respaldo.",
            recommended: "También ofrece Calidad, Equilibrado y Ahorro, hechos con los modelos de tu proveedor. Guárdalo como predeterminado o para un proyecto.",
        },
        review: {
            what: "RDD es revisar antes de entregar. Aquí es una versión ligera: se hace cuando la pides.",
            command: "/qode:review envía cuatro revisores que solo leen tus cambios: riesgos, fiabilidad, resiliencia y legibilidad. Yo junto lo que encuentran.",
            verifier: "Y una tarea grande de riesgo alto, como contraseñas o datos guardados, no se cierra sin que la compruebe un verificador, salvo que tú lo digas.",
        },
        "pull-requests": {
            what: "Un pull request es pedir que tu rama se una a la principal, para que alguien la revise antes. Solo abro uno si me lo pides.",
            size: "Uno enorme se revisa mal. Si pasa de unas 400 líneas escritas, te pregunto: partirlo en varios encadenados, cada uno sobre el anterior, o uno solo.",
            ask: "Cuando tu cambio esté listo, pídelo: «abre un pull request». Con GitHub necesitas gh con la sesión iniciada; si no, te doy el texto.",
        },
        compaction: {
            what:
                "Cuando la conversación es muy larga, qode.cli resume los mensajes más antiguos para " +
                "hacer sitio. Eso es compactar.",
            bar: "Pasa solo cuando el porcentaje de contexto, a la derecha de la barra superior, se acerca al límite.",
            manual:
                "También puedes hacerlo tú con /compact y decir qué conservar: «/compact conserva " +
                "las decisiones sobre la base de datos».",
        },
        commands: {
            what: "Los comandos son atajos que empiezan por /. Cambian ajustes o hacen cosas sin preguntar al modelo.",
            bar: "Pruébalo: escribe / en el chat.",
            menu: (_i, e) =>
                (e.chat.startsWith("/") ? "Esas son las sugerencias. Ahora pulsa" : "Pulsa") +
                " Ctrl+P para ver todos los comandos, por grupos.",
            choose: "Escribe para buscar: Enter ejecuta un comando y Tab lo escribe en el chat. Prueba «theme» y Enter.",
            shortcuts: "Ctrl+K te enseña todos los atajos de teclado. ¡Y Ctrl+H me trae de vuelta!",
        },
        skills: {
            what:
                "Una skill es una receta para un tipo de trabajo: instrucciones que el agente solo " +
                "lee cuando una tarea las necesita, para no llenar su contexto.",
            open: "Usemos una. Pulsa Ctrl+P y escribe «skill».",
            here: (_i, e) =>
                e.screen === "commands"
                    ? "Estas son tus skills. Ponte sobre una y pulsa Tab: se escribe sola en el chat."
                    : e.history.saw("commands")
                      ? "Pulsa otra vez Ctrl+P y escribe «skill» para ver tus skills."
                      : "Pulsa Ctrl+P y escribe «skill» para ver tus skills.",
            write: (_i, e) =>
                e.chat.startsWith("/skill:")
                    ? "¡Eso es! Ahora escribe detrás qué quieres que haga y pulsa Enter."
                    : "También puedes escribirla tú: /skill: y su nombre, luego qué quieres que haga, y Enter.",
            works: "El agente está leyendo las instrucciones de la skill y siguiéndolas para tu petición.",
            unused:
                "Cuando uses una, el agente leerá sus instrucciones y las seguirá para tu petición.",
            without:
                "Aún no tienes skills. Cada una es una carpeta con un SKILL.md en " +
                "~/.pi/agent/skills/. ¡Puedes pedirle al agente que te escriba una!",
        },
        mcp: {
            what:
                "MCP conecta el agente con otros programas, llamados servidores, que le dan " +
                "herramientas nuevas: una base de datos, un navegador, tu documentación…",
            see: "Escribe /mcp y pulsa Enter para ver tus servidores.",
            empty: "Parece que aún no tienes servidores. No pasa nada: así se añade uno.",
            lookAt: "Cuando quieras ver tus servidores, escribe /mcp.",
            menu: "Desde aquí puedes iniciar sesión, reconectar o activar y desactivar servidores. Ciérralo con Esc.",
            add:
                "Para añadir uno, en otra terminal: qode mcp add filesystem -- npx -y " +
                "@modelcontextprotocol/server-filesystem .",
        },
        templates: {
            what: "Una plantilla de prompt es un mensaje que reutilizas, guardado en un archivo, que se convierte en su propio /comando.",
            see: (i) => `Tienes ${i.templates.length}. Escribe / en el chat y busca /${i.templates[0] ?? ""}.`,
            create:
                "Crea ~/.pi/agent/prompts/revisar.md con un prompt dentro, escribe /reload y " +
                "/revisar lo enviará por ti.",
        },
        extensions: {
            what: "Las extensiones añaden funciones al agente: comandos, atajos, herramientas, pantallas enteras.",
            bar: "Esta barra es una extensión de qode.cli. También lo son el inicio, los menús… y yo.",
            where:
                "Las tuyas van en ~/.pi/agent/extensions/. Tienen acceso total a tu equipo, así que " +
                "instala solo las que sean de confianza.",
        },
        "context-files": {
            what:
                "AGENTS.md es un archivo de notas para el agente sobre tu proyecto: cómo probarlo, el " +
                "estilo, qué no tocar.",
            reads: "El agente lo lee al empezar cada conversación, en esta carpeta y en las de arriba.",
            create: "¿Quieres uno? Pídeselo al agente: «crea un AGENTS.md corto para este proyecto».",
        },
    },
});
