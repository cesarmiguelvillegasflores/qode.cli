import { crearTextos } from "../../comun/idioma.ts";
import type { Estado } from "./estado.ts";
import type { Info } from "./lecciones.ts";

// Lo que dice null en cada paso de cada lección, escrito de antemano. Las
// funciones reciben lo que se sabe del usuario (modelo, skills, teclas…) y lo
// que está pasando (qué pantalla tiene abierta, qué ha hecho ya).
type Texto = string | ((info: Info, estado: Estado) => string);

export const textosLecciones = crearTextos({
    en: {
        pieSeguir: "enter next · ← back · esc exit",
        pieFinal: "enter done · ← back",
        pieEsperar: "your turn · → skip · esc exit",
        pieAgente: "the agent is working · → skip",
        // Con algo escrito, Enter lo envía: para seguir hay que vaciar el chat.
        pieChatEscrito: "empty the chat to go on · → skip",
        // Con un menú abierto, las teclas son del menú: Ctrl+H se las da a null.
        pieEnMenu: "ctrl+h to skip or exit the lesson",
        // Lo mismo con el puntero: los dos primeros se pulsan en el globo.
        pieEnMenuRaton: "skip · exit · ctrl+h use the keys",
        // null tiene el teclado.
        pieControl: "→ skip · ← back · esc exit · ctrl+h back to qode.cli",
        cierre: "Done! Press Ctrl+H whenever you want to learn something else or ask me anything.",
        // Lo que dice null si el usuario abre algo que la lección no esperaba.
        reacciones: {
            login: "This is the list of providers you can connect. When you close it (Esc), we'll carry on.",
            modelos: "This is the list of models. Pick one or press Esc; then we'll carry on.",
            razonamiento: "Here you choose how much the model thinks. Close it with Esc and we'll carry on.",
            ajustes: "These are qode.cli's settings. Change whatever you like; when you close them, we'll carry on.",
            sesiones: "These are your saved conversations. Press Esc to stay in this one and carry on.",
            arbol: "This is the conversation tree: you can go back to an earlier message. Esc to carry on.",
            mcp: "These are your MCP servers. When you close this (Esc), we'll carry on.",
            comandos: "This is the command menu. Look around; when you close it, we'll carry on.",
            atajos: "These are the keyboard shortcuts. When you close them, we'll carry on.",
            permiso: (i: Info) =>
                `${i.herramienta ?? "A tool"} needs your permission: allow once, for the session, always, or block. You decide.`,
            otra: "I'll wait here until you close this, and we'll carry on.",
        },
        agente: {
            que:
                "An agent is an AI that doesn't just answer: it acts. It reads your files, runs " +
                "commands and edits code with tools, step by step, until the task is done. " +
                "qode.cli is one.",
            chat: "This is the chat. Try it: type something like «what files are in this folder?» and press Enter.",
            mira: (i: Info) =>
                i.herramienta
                    ? `Look: it's using the ${i.herramienta} tool to find out. It thinks, acts, looks ` +
                      "at the result and keeps going until it can answer you."
                    : "Look: it's deciding what to do. When it needs to, it uses a tool, looks at the " +
                      "result and keeps going until it can answer you.",
            sinEscribir:
                "No problem. Whenever you want, write any question in the chat and press Enter: you'll " +
                "see the agent think, use tools and answer you.",
        },
        modelo: {
            que:
                "The model is the AI brain that reads your messages and writes the answers. " +
                "qode.cli is the body around it: the chat, the tools, the permissions.",
            barra: (i: Info) =>
                i.modelo
                    ? `Right now ${i.modelo} is answering you. You can always see it up here.`
                    : "Up here you'll see which model answers you once you connect one.",
            cambiar: (i: Info) =>
                `Press ${i.teclas.modelo} (or type /model and Enter) to see the models you can use.`,
            elegir: "This is the model list. Pick one with Enter, or press Esc to keep yours.",
            cambiado: (i: Info, e: Estado): string =>
                e.historial.hubo("modelo")
                    ? `${i.modelo ?? "Your new model"} answers you now. Models differ in quality, speed ` +
                      "and price: try a few!"
                    : e.historial.vio("modelos")
                      ? `You kept ${i.modelo ?? "your model"}. Change it whenever you want: models ` +
                        "differ in quality, speed and price."
                      : `Whenever you want to change it, press ${i.teclas.modelo} or type /model. ` +
                        "Models differ in quality, speed and price.",
        },
        proveedor: {
            que:
                "The provider is the company or server that runs the model: Anthropic, OpenAI, " +
                "Google, OpenRouter… or Ollama on your own computer.",
            barra: (i: Info) =>
                i.proveedor
                    ? `You're using ${i.proveedor}. You connect to it with an account or an API key.`
                    : "You haven't connected a provider yet: that's the first step to use qode.cli.",
            login: "Type /login and press Enter (or find it with Ctrl+P) to see the providers you can connect.",
            enLogin:
                "This is where you connect a provider: first you choose how to sign in (with an account " +
                "or an API key), then the provider. Go ahead if you want, or press Esc when you're done " +
                "looking.",
            claves: (_i: Info, e: Estado): string =>
                (e.historial.vio("login") ? "" : "Whenever you want to connect one, type /login. ") +
                "Your keys are saved in ~/.pi/agent/auth.json. Never share or commit that file.",
        },
        contexto: {
            que:
                "Models read text in tokens, small pieces of words. The context window is how many " +
                "tokens they can keep in mind at once: your messages, the answers, the files they read…",
            barra: (i: Info): string =>
                i.modelo
                    ? "Up here, on the right of the top bar, you see what percentage of the window this conversation uses."
                    : "Once you connect a model, the right of the top bar shows what percentage of the window " +
                      "the conversation uses.",
            session: "Type /session and press Enter to see the details of this conversation.",
            consejo: (_i: Info, e: Estado): string =>
                (e.historial.envio("/session") ? "Up there you have the tokens and cost of this conversation. " : "") +
                "When the context fills up, qode.cli summarizes the oldest messages. For a new task, " +
                "/new starts with an empty context.",
        },
        razonamiento: {
            que:
                "The thinking level is how much the model reasons before answering. More helps with " +
                "hard problems, but it's slower and uses more tokens.",
            barra: "Up here, next to the model, you see the current level.",
            cambiar: "Press Shift+↑ to make it think more, or Shift+↓ to think less. Try it now.",
            color: (_i: Info, e: Estado): string =>
                e.historial.hubo("razonamiento")
                    ? "See? The level changes color up here. Change it whenever you want."
                    : "Each level has its own color up here. Press Shift+↑ or Shift+↓ whenever you " +
                      "want to change it, and you'll see it change.",
            sinNiveles: (i: Info) =>
                `${i.modelo ?? "Your current model"} doesn't let you choose how much it thinks. With a ` +
                "model that does, you'll see the level up here, next to its name.",
        },
        herramientas: {
            que: "Tools are the agent's hands: reading files, searching, running commands, editing and writing.",
            carpeta:
                "qode.cli works in this folder. It reads and searches freely, but in manual mode it asks " +
                "you before changing anything or running a command.",
            manual: "You're in another mode now. Press Shift+Tab until it says «manual» here.",
            pedir: (_i: Info, e: Estado): string =>
                "Let's see it: type «create a file prueba.txt with a greeting» and press Enter." +
                (e.modo === "manual" ? " You'll be able to say no." : ""),
            espera: (_i: Info, e: Estado): string =>
                "Watch: to create the file it has to write to your disk" +
                { manual: ", and that asks you first…", auto: "…", plan: ", so first it will propose a plan…" }[e.modo],
            permiso: (i: Info) =>
                `This is a permission request for ${i.herramienta ?? "a tool"}: allow once, allow for ` +
                "the whole session, always in this project (commands), or block. You decide.",
            fin: (_i: Info, e: Estado): string =>
                (e.historial.vio("permiso")
                    ? "That's how you stay in control. "
                    : e.historial.envio()
                      ? "This time it didn't need to ask you. "
                      : "In manual mode, when the agent wants to change a file or run a command, it asks you first: " +
                        "once, for the session, or block. ") +
                "Dangerous commands and files outside this folder always ask, even if you allowed the session.",
            modos:
                "This is the mode. Manual asks before each change, auto edits this project without " +
                "asking (commands still ask) and plan changes nothing until you approve its plan. " +
                "Shift+Tab switches.",
        },
        sesiones: {
            que: "Each conversation is saved as a session, so you can come back to it later.",
            session: "Type /session and press Enter to see this one.",
            mas: (_i: Info, e: Estado): string =>
                (e.historial.envio("/session") ? "Up there you have its details. " : "") +
                "/resume brings back an older one, /tree goes back to an earlier message to try " +
                "another path, and /new starts from scratch. I'll leave when you switch sessions.",
        },
        flujo: {
            que: "On every request, I follow a way of working so that the effort matches the task.",
            pequena: "A small task, one that could be finished from your request and git diff alone, is just done, without ceremony.",
            grande: "A large one (several sessions, or things that could get lost) I tell you about, agree on the steps with you and tick them off in TASKS.",
            cierre: "Before saying «done» I check it, and I close with what is pending and its risk. These are instructions to the model, so ask if something is missing.",
            apagar: "You can turn it off or on with /qode:workflow. Your AGENTS.md or CLAUDE.md wins over it.",
        },
        compactar: {
            que:
                "When the conversation gets very long, qode.cli summarizes the oldest messages to " +
                "make room. That's compacting.",
            barra: "It happens on its own when the context percentage, on the right of the top bar, gets close to the limit.",
            manual:
                "You can also do it yourself with /compact, and say what to keep: «/compact keep " +
                "the decisions about the database».",
        },
        comandos: {
            que: "Commands are shortcuts that start with /. They change settings or do things without asking the model.",
            barra: "Try it: type / in the chat.",
            menu: (_i: Info, e: Estado): string =>
                (e.chat.startsWith("/") ? "Those are the suggestions. Now press" : "Press") +
                " Ctrl+P to see every command, by group.",
            elegir: "Type to search: Enter runs a command and Tab writes it in the chat. Try «theme» and Enter.",
            atajos: "Ctrl+K shows every keyboard shortcut. And Ctrl+H brings me back!",
        },
        skills: {
            que:
                "A skill is a recipe for one kind of job: instructions the agent reads only when a " +
                "task needs them, so they don't fill up its context.",
            abrir: "Let's use one. Press Ctrl+P and type «skill».",
            aqui: (_i: Info, e: Estado): string =>
                e.pantalla === "comandos"
                    ? "These are your skills. Move to one and press Tab: it's written in the chat for you."
                    : e.historial.vio("comandos")
                      ? "Press Ctrl+P again and type «skill» to see your skills."
                      : "Press Ctrl+P and type «skill» to see your skills.",
            escribir: (_i: Info, e: Estado): string =>
                e.chat.startsWith("/skill:")
                    ? "That's it! Now write after it what you want it to do and press Enter."
                    : "You can also type it yourself: /skill: and its name, then what you want it to do, and Enter.",
            trabaja: "The agent is reading the skill's instructions and following them for your request.",
            sinUsar:
                "Whenever you use one, the agent reads its instructions and follows them for your request.",
            sin:
                "You don't have skills yet. Each one is a folder with a SKILL.md in " +
                "~/.pi/agent/skills/. You can ask the agent to write one for you!",
        },
        mcp: {
            que:
                "MCP connects the agent to other programs, called servers, that give it new tools: " +
                "a database, a browser, your docs…",
            ver: "Type /mcp and press Enter to see your servers.",
            vacio: "Looks like you don't have servers yet. That's fine: here's how to add one.",
            mirar: "Whenever you want to see your servers, type /mcp.",
            menu: "From here you can sign in, reconnect or turn servers on and off. Close it with Esc.",
            anadir:
                "To add one, in another terminal: qode mcp add filesystem -- npx -y " +
                "@modelcontextprotocol/server-filesystem .",
        },
        plantillas: {
            que: "A prompt template is a message you reuse, saved in a file, that becomes its own /command.",
            ver: (i: Info) => `You have ${i.plantillas.length}. Type / in the chat and look for /${i.plantillas[0] ?? ""}.`,
            crear:
                "Create ~/.pi/agent/prompts/review.md with a prompt inside, type /reload, and " +
                "/review will send it for you.",
        },
        extensiones: {
            que: "Extensions add features to the agent: commands, shortcuts, tools, whole screens.",
            barra: "This bar is an extension of qode.cli. So are the start screen, the menus… and me.",
            donde:
                "Yours go in ~/.pi/agent/extensions/. They run with full access to your computer, " +
                "so only install ones you trust.",
        },
        "archivos-contexto": {
            que:
                "AGENTS.md and CLAUDE.md are notes for the agent about your project: how to test it, " +
                "the style, what not to touch.",
            lee: "The agent reads them at the start of every conversation, from this folder and the ones above it.",
            crear: "Want one? Ask the agent: «create a short AGENTS.md for this project».",
        },
    } satisfies Record<string, Texto | Record<string, Texto>>,
    es: {
        pieSeguir: "enter seguir · ← volver · esc salir",
        pieFinal: "enter terminar · ← volver",
        pieEsperar: "te toca · → saltar · esc salir",
        pieAgente: "el agente trabaja · → saltar",
        pieChatEscrito: "vacía el chat para seguir · → saltar",
        pieEnMenu: "ctrl+h para saltar o salir de la lección",
        pieEnMenuRaton: "saltar · salir · ctrl+h usar las teclas",
        pieControl: "→ saltar · ← volver · esc salir · ctrl+h volver a qode.cli",
        cierre: "¡Listo! Pulsa Ctrl+H cuando quieras aprender otra cosa o preguntarme lo que sea.",
        reacciones: {
            login: "Esta es la lista de proveedores que puedes conectar. Cuando la cierres (Esc), seguimos.",
            modelos: "Esta es la lista de modelos. Elige uno o pulsa Esc; luego seguimos.",
            razonamiento: "Aquí eliges cuánto piensa el modelo. Ciérralo con Esc y seguimos.",
            ajustes: "Estos son los ajustes de qode.cli. Cambia lo que quieras; cuando los cierres, seguimos.",
            sesiones: "Estas son tus conversaciones guardadas. Pulsa Esc para quedarte en esta y seguir.",
            arbol: "Este es el árbol de la conversación: puedes volver a un mensaje anterior. Esc para seguir.",
            mcp: "Estos son tus servidores MCP. Cuando cierres esto (Esc), seguimos.",
            comandos: "Este es el menú de comandos. Mira lo que quieras; cuando lo cierres, seguimos.",
            atajos: "Estos son los atajos de teclado. Cuando los cierres, seguimos.",
            permiso: (i) =>
                `${i.herramienta ?? "Una herramienta"} necesita tu permiso: una vez, para la sesión, siempre o bloquear. Tú decides.`,
            otra: "Te espero aquí hasta que cierres esto, y seguimos.",
        },
        agente: {
            que:
                "Un agente es una IA que no solo responde: actúa. Lee tus archivos, ejecuta " +
                "comandos y edita código con herramientas, paso a paso, hasta terminar la tarea. " +
                "qode.cli es uno.",
            chat: "Este es el chat. Pruébalo: escribe algo como «¿qué archivos hay en esta carpeta?» y pulsa Enter.",
            mira: (i) =>
                i.herramienta
                    ? `Mira: está usando la herramienta ${i.herramienta} para averiguarlo. Piensa, ` +
                      "actúa, mira el resultado y sigue hasta poder responderte."
                    : "Mira: está decidiendo qué hacer. Cuando lo necesita, usa una herramienta, mira " +
                      "el resultado y sigue hasta poder responderte.",
            sinEscribir:
                "No pasa nada. Cuando quieras, escribe cualquier pregunta en el chat y pulsa Enter: " +
                "verás cómo el agente piensa, usa herramientas y te responde.",
        },
        modelo: {
            que:
                "El modelo es el cerebro de IA que lee tus mensajes y escribe las respuestas. " +
                "qode.cli es el cuerpo que lo rodea: el chat, las herramientas, los permisos.",
            barra: (i) =>
                i.modelo
                    ? `Ahora mismo te responde ${i.modelo}. Siempre lo verás aquí arriba.`
                    : "Aquí arriba verás qué modelo te responde cuando conectes uno.",
            cambiar: (i) =>
                `Pulsa ${i.teclas.modelo} (o escribe /model y Enter) para ver los modelos que puedes usar.`,
            elegir: "Esta es la lista de modelos. Elige uno con Enter, o pulsa Esc para quedarte con el tuyo.",
            cambiado: (i, e) =>
                e.historial.hubo("modelo")
                    ? `Ahora te responde ${i.modelo ?? "tu nuevo modelo"}. Los modelos cambian en ` +
                      "calidad, velocidad y precio: ¡prueba varios!"
                    : e.historial.vio("modelos")
                      ? `Te quedaste con ${i.modelo ?? "tu modelo"}. Cámbialo cuando quieras: los ` +
                        "modelos cambian en calidad, velocidad y precio."
                      : `Cuando quieras cambiarlo, pulsa ${i.teclas.modelo} o escribe /model. Los ` +
                        "modelos cambian en calidad, velocidad y precio.",
        },
        proveedor: {
            que:
                "El proveedor es la empresa o el servidor que ejecuta el modelo: Anthropic, OpenAI, " +
                "Google, OpenRouter… u Ollama en tu propio equipo.",
            barra: (i) =>
                i.proveedor
                    ? `Usas ${i.proveedor}. Te conectas a él con una cuenta o una clave de API.`
                    : "Aún no has conectado ningún proveedor: es el primer paso para usar qode.cli.",
            login: "Escribe /login y pulsa Enter (o búscalo con Ctrl+P) para ver los proveedores que puedes conectar.",
            enLogin:
                "Aquí conectas un proveedor: primero eliges cómo iniciar sesión (con una cuenta o con " +
                "una clave de API) y luego el proveedor. Hazlo si quieres, o sal con Esc cuando termines " +
                "de mirar.",
            claves: (_i, e) =>
                (e.historial.vio("login") ? "" : "Cuando quieras conectar uno, escribe /login. ") +
                "Tus claves se guardan en ~/.pi/agent/auth.json. Nunca compartas ni subas ese archivo.",
        },
        contexto: {
            que:
                "Los modelos leen el texto en tokens, trocitos de palabras. La ventana de contexto es " +
                "cuántos tokens pueden tener en mente a la vez: tus mensajes, las respuestas, los " +
                "archivos que leen…",
            barra: (i) =>
                i.modelo
                    ? "Aquí arriba, a la derecha de la barra, ves qué porcentaje de la ventana usa esta conversación."
                    : "Cuando conectes un modelo, a la derecha de la barra superior verás qué porcentaje de la " +
                      "ventana usa la conversación.",
            session: "Escribe /session y pulsa Enter para ver los detalles de esta conversación.",
            consejo: (_i, e) =>
                (e.historial.envio("/session") ? "Ahí arriba tienes los tokens y el coste de esta conversación. " : "") +
                "Cuando el contexto se llena, qode.cli resume los mensajes más antiguos. Para una tarea " +
                "nueva, /new empieza con el contexto vacío.",
        },
        razonamiento: {
            que:
                "El nivel de razonamiento es cuánto piensa el modelo antes de responder. Más ayuda " +
                "con problemas difíciles, pero tarda más y gasta más tokens.",
            barra: "Aquí arriba, junto al modelo, ves el nivel actual.",
            cambiar: "Pulsa Shift+↑ para que piense más o Shift+↓ para que piense menos. Pruébalo ahora.",
            color: (_i, e) =>
                e.historial.hubo("razonamiento")
                    ? "¿Ves? El nivel cambia de color aquí arriba. Cámbialo cuando quieras."
                    : "Cada nivel tiene su color aquí arriba. Pulsa Shift+↑ o Shift+↓ cuando quieras " +
                      "cambiarlo y lo verás cambiar.",
            sinNiveles: (i) =>
                `${i.modelo ?? "Tu modelo actual"} no deja elegir cuánto piensa. Con un modelo que sí, ` +
                "verás el nivel aquí arriba, junto a su nombre.",
        },
        herramientas: {
            que:
                "Las herramientas son las manos del agente: leer archivos, buscar, ejecutar " +
                "comandos, editar y escribir.",
            carpeta:
                "qode.cli trabaja en esta carpeta. Lee y busca sin pedir permiso, pero en el modo manual " +
                "te pregunta antes de cambiar algo o de ejecutar un comando.",
            manual: "Ahora estás en otro modo. Pulsa Shift+Tab hasta que aquí diga «manual».",
            pedir: (_i, e) =>
                "Veámoslo: escribe «crea un archivo prueba.txt con un saludo» y pulsa Enter." +
                (e.modo === "manual" ? " Podrás decir que no." : ""),
            espera: (_i, e) =>
                "Mira: para crear el archivo tiene que escribir en tu disco" +
                { manual: ", y eso te lo pregunta antes…", auto: "…", plan: ", así que antes propondrá un plan…" }[e.modo],
            permiso: (i) =>
                `Esto es una petición de permiso para ${i.herramienta ?? "una herramienta"}: permitir ` +
                "una vez, toda la sesión, siempre en este proyecto (comandos) o bloquear. Tú decides.",
            fin: (_i, e) =>
                (e.historial.vio("permiso")
                    ? "Así mantienes el control. "
                    : e.historial.envio()
                      ? "Esta vez no hizo falta preguntarte. "
                      : "En el modo manual, cuando el agente quiera cambiar un archivo o ejecutar un comando, te preguntará " +
                        "antes: una vez, para la sesión o bloquear. ") +
                "Los comandos peligrosos y los archivos fuera de esta carpeta preguntan siempre, " +
                "aunque hayas permitido la sesión.",
            modos:
                "Este es el modo. Manual pregunta antes de cada cambio, auto edita este proyecto sin " +
                "preguntar (los comandos sí preguntan) y plan no cambia nada hasta que apruebas su plan. " +
                "Shift+Tab cambia de modo.",
        },
        sesiones: {
            que: "Cada conversación se guarda como una sesión, para que puedas volver a ella más tarde.",
            session: "Escribe /session y pulsa Enter para ver esta.",
            mas: (_i, e) =>
                (e.historial.envio("/session") ? "Ahí arriba tienes sus detalles. " : "") +
                "/resume recupera una anterior, /tree vuelve a un mensaje anterior para probar otro " +
                "camino y /new empieza de cero. Yo me iré cuando cambies de sesión.",
        },
        flujo: {
            que: "En cada petición sigo una forma de trabajar, para que el esfuerzo vaya con la tarea.",
            pequena: "Una tarea pequeña, que se podría terminar solo con tu petición y git diff, se hace sin ceremonia.",
            grande: "Una grande (varias sesiones, o cosas que se podrían perder) te la aviso, acordamos los pasos y los voy marcando en TAREAS.",
            cierre: "Antes de decir «listo» lo compruebo, y cierro con lo pendiente y su riesgo. Son instrucciones al modelo: si falta algo, pídelo.",
            apagar: "La puedes apagar o encender con /qode:workflow. Tu AGENTS.md o CLAUDE.md manda sobre ella.",
        },
        compactar: {
            que:
                "Cuando la conversación es muy larga, qode.cli resume los mensajes más antiguos para " +
                "hacer sitio. Eso es compactar.",
            barra: "Pasa solo cuando el porcentaje de contexto, a la derecha de la barra superior, se acerca al límite.",
            manual:
                "También puedes hacerlo tú con /compact y decir qué conservar: «/compact conserva " +
                "las decisiones sobre la base de datos».",
        },
        comandos: {
            que: "Los comandos son atajos que empiezan por /. Cambian ajustes o hacen cosas sin preguntar al modelo.",
            barra: "Pruébalo: escribe / en el chat.",
            menu: (_i, e) =>
                (e.chat.startsWith("/") ? "Esas son las sugerencias. Ahora pulsa" : "Pulsa") +
                " Ctrl+P para ver todos los comandos, por grupos.",
            elegir: "Escribe para buscar: Enter ejecuta un comando y Tab lo escribe en el chat. Prueba «theme» y Enter.",
            atajos: "Ctrl+K te enseña todos los atajos de teclado. ¡Y Ctrl+H me trae de vuelta!",
        },
        skills: {
            que:
                "Una skill es una receta para un tipo de trabajo: instrucciones que el agente solo " +
                "lee cuando una tarea las necesita, para no llenar su contexto.",
            abrir: "Usemos una. Pulsa Ctrl+P y escribe «skill».",
            aqui: (_i, e) =>
                e.pantalla === "comandos"
                    ? "Estas son tus skills. Ponte sobre una y pulsa Tab: se escribe sola en el chat."
                    : e.historial.vio("comandos")
                      ? "Pulsa otra vez Ctrl+P y escribe «skill» para ver tus skills."
                      : "Pulsa Ctrl+P y escribe «skill» para ver tus skills.",
            escribir: (_i, e) =>
                e.chat.startsWith("/skill:")
                    ? "¡Eso es! Ahora escribe detrás qué quieres que haga y pulsa Enter."
                    : "También puedes escribirla tú: /skill: y su nombre, luego qué quieres que haga, y Enter.",
            trabaja: "El agente está leyendo las instrucciones de la skill y siguiéndolas para tu petición.",
            sinUsar:
                "Cuando uses una, el agente leerá sus instrucciones y las seguirá para tu petición.",
            sin:
                "Aún no tienes skills. Cada una es una carpeta con un SKILL.md en " +
                "~/.pi/agent/skills/. ¡Puedes pedirle al agente que te escriba una!",
        },
        mcp: {
            que:
                "MCP conecta el agente con otros programas, llamados servidores, que le dan " +
                "herramientas nuevas: una base de datos, un navegador, tu documentación…",
            ver: "Escribe /mcp y pulsa Enter para ver tus servidores.",
            vacio: "Parece que aún no tienes servidores. No pasa nada: así se añade uno.",
            mirar: "Cuando quieras ver tus servidores, escribe /mcp.",
            menu: "Desde aquí puedes iniciar sesión, reconectar o activar y desactivar servidores. Ciérralo con Esc.",
            anadir:
                "Para añadir uno, en otra terminal: qode mcp add filesystem -- npx -y " +
                "@modelcontextprotocol/server-filesystem .",
        },
        plantillas: {
            que: "Una plantilla de prompt es un mensaje que reutilizas, guardado en un archivo, que se convierte en su propio /comando.",
            ver: (i) => `Tienes ${i.plantillas.length}. Escribe / en el chat y busca /${i.plantillas[0] ?? ""}.`,
            crear:
                "Crea ~/.pi/agent/prompts/revisar.md con un prompt dentro, escribe /reload y " +
                "/revisar lo enviará por ti.",
        },
        extensiones: {
            que: "Las extensiones añaden funciones al agente: comandos, atajos, herramientas, pantallas enteras.",
            barra: "Esta barra es una extensión de qode.cli. También lo son el inicio, los menús… y yo.",
            donde:
                "Las tuyas van en ~/.pi/agent/extensions/. Tienen acceso total a tu equipo, así que " +
                "instala solo las que sean de confianza.",
        },
        "archivos-contexto": {
            que:
                "AGENTS.md y CLAUDE.md son notas para el agente sobre tu proyecto: cómo probarlo, el " +
                "estilo, qué no tocar.",
            lee: "El agente los lee al empezar cada conversación, en esta carpeta y en las de arriba.",
            crear: "¿Quieres uno? Pídeselo al agente: «crea un AGENTS.md corto para este proyecto».",
        },
    },
});
