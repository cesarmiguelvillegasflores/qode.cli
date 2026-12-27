import { createTexts } from "../../shared/language.ts";

// Texts written beforehand, without AI.
export const texts = createTexts({
    en: {
        description: "See the welcome again: null explains the whole screen",
        interactiveOnly: "/welcome requires interactive mode",
        small: (measure: string) => `The welcome needs a terminal of at least ${measure}`,
        help: "enter next · ← back · esc skip",
        finalHelp: "enter done · ← back · esc skip",
        steps: {
            greeting:
                "Welcome! I'm null, qode.cli's pet. qode.cli is a coding agent that lives in your " +
                "terminal: you ask, and it reads, runs and edits the code of this project. Let me " +
                "show you the whole screen.",
            bar: "This is the top bar. Where you are goes on the left, and what you've used on the right.",
            status:
                "This panel sums up where you are and what qode.cli is working with: the project, " +
                "the model, the mode, the session and what you've added.",
            folder:
                "The folder qode.cli works in. It reads files freely, but unless you say otherwise it " +
                "asks you before changing them or running commands.",
            branch: "The git branch you are on.",
            model:
                "The AI model that answers you. Some are smarter and others faster or cheaper: " +
                "change it whenever you want with /model.",
            reasoning:
                "How much the model thinks before answering. More helps with hard problems, but it's " +
                "slower and uses more tokens. Shift+↑ raises it and Shift+↓ lowers it; its color changes with the level.",
            noModel:
                "There's no AI model yet. Type /login to connect one and /model to choose it. " +
                "Then the right side of the top bar will show the context, the cost, the speed and your plan's usage.",
            context:
                "The context: how much of the model's memory this conversation fills. When it's " +
                "nearly full, older messages are summarized. /clear starts again from zero.",
            hiddenCost:
                "The cost of this conversation, in dollars, goes next to the context. It doesn't " +
                "fit now: make the terminal wider to see it.",
            cost:
                "What this conversation costs, in dollars, at the model's API prices. With a " +
                "subscription it's only a reference: you pay your plan.",
            hiddenSpeed:
                "The speed goes on this side too: how many tokens (pieces of words) the model writes " +
                "per second. It doesn't fit now: make the terminal wider to see it.",
            speed:
                "The speed: how many tokens (pieces of words) per second the model wrote in its last " +
                "answer. The higher, the faster it answers. It's measured with your first message.",
            hiddenUsage:
                "Your plan's usage goes on this side too, if your provider reports it and it " +
                "fits: how much you've used and when it resets.",
            usage:
                "What you've used of your provider's plan, or spent with your key. Each limit, " +
                "like 5h (five hours) or 7d (the week), shows its percentage and, if it fits, the time until it resets. " +
                "⚠ means it's almost used up.",
            integrations:
                "What you've added to qode.cli: MCP servers, which give the agent more tools, and " +
                "plugins. ● is ready, ◐ is connecting and ○ isn't available.",
            hiddenSubagents:
                "When the agent sends subagents, helpers that each do one task, a panel appears under " +
                "this one: each has a null of its own color. Alt+W shows their work.",
            subagents:
                "The subagents the agent sent, each with a null of its own color and what it is doing. " +
                "Click it, or press Alt+W, to see their work.",
            hiddenTasks:
                "When the agent takes on work with several steps, or you approve a plan, one more panel " +
                "appears under this one with its tasks, ticked off as it goes.",
            tasks:
                "The steps of longer work, or of a plan you approve, go here. The agent ticks them off as it goes.",
            changes:
                "The last 5 files changed in this project. ✦ marks the ones the agent edited in this session. Click one, " +
                "or press Alt+A, to see its changes and edit it. Ctrl+R shows them all.",
            session:
                "The conversation you're in. Click it, or press Alt+R, to open another one from this project " +
                "or give it a name.",
            data:
                "A summary of this session: qode.cli's version, the folder, the git branch and how " +
                "many tools the agent can use, like reading files or running commands.",
            commands:
                "Press Ctrl+P, or type / in the chat, to see every command, like /theme to change " +
                "the colors. Ctrl+K shows all the shortcuts.",
            stop: "Stops qode.cli while it's working, if it's going the wrong way.",
            help:
                "Press Ctrl+H whenever you want me to explain something: I'll teach you right here. In " +
                "«The qode workflow» you'll see how I work and can add your own rules.",
            exit: "Closes qode.cli. Your conversation is saved: /resume brings it back.",
            editor:
                "This is the chat. Ask for what you need in plain words and press Enter to send " +
                "it. Type @ to mention a file, or ! to run a command yourself.",
            mode:
                "How much freedom qode.cli has. Auto does not ask and blocks what could do harm, manual asks " +
                "you before each change and plan changes nothing: it proposes a plan first. Shift+Tab switches.",
            hiddenShortcuts:
                "The keys to remember here: Ctrl+P shows every command, Ctrl+K all the shortcuts, " +
                "Ctrl+H asks me for help, Esc stops qode.cli while it works and Ctrl+D closes it.",
            farewell:
                "That's the whole screen! I'll be right here, next to the chat. If you want to see " +
                "this welcome again, type /welcome.",
        },
    },
    es: {
        description: "Volver a ver la bienvenida: null explica toda la pantalla",
        interactiveOnly: "/welcome solo funciona en modo interactivo",
        small: (measure) => `La bienvenida necesita una terminal de al menos ${measure}`,
        help: "enter seguir · ← volver · esc salir",
        finalHelp: "enter listo · ← volver · esc salir",
        steps: {
            greeting:
                "¡Te doy la bienvenida! Soy null, la mascota de qode.cli. qode.cli es un agente de " +
                "programación que vive en tu terminal: tú pides y él lee, ejecuta y edita el " +
                "código de este proyecto. Ven, te enseño toda la pantalla.",
            bar:
                "Esta es la barra superior. A la izquierda dice dónde estás y a la derecha, lo que " +
                "llevas consumido.",
            status:
                "Este panel resume dónde estás y con qué trabaja qode.cli: el proyecto, el modelo, " +
                "el modo, la sesión y lo que has añadido.",
            folder:
                "La carpeta en la que trabaja qode.cli. Lee los archivos sin pedir permiso, pero, si " +
                "no le dices otra cosa, te pregunta antes de cambiarlos o de ejecutar comandos.",
            branch: "La rama de Git en la que estás.",
            model:
                "El modelo de IA que te responde. Unos son más listos y otros más rápidos o " +
                "baratos: cámbialo cuando quieras con /model.",
            reasoning:
                "Cuánto piensa el modelo antes de responder. Más ayuda con problemas difíciles, pero " +
                "tarda más y gasta más tokens. Shift+↑ lo sube y Shift+↓ lo baja; su color cambia con el nivel.",
            noModel:
                "Todavía no hay un modelo de IA. Escribe /login para conectar uno y /model para " +
                "elegirlo. Entonces verás a la derecha de la barra superior el contexto, el costo, la velocidad y el " +
                "uso de tu plan.",
            context:
                "El contexto: cuánto de la memoria del modelo ocupa esta conversación. Cuando casi " +
                "se llena, se resumen los mensajes antiguos. Con /clear empiezas de cero.",
            hiddenCost:
                "Junto al contexto va el costo de esta conversación, en dólares. Ahora no cabe: " +
                "ensancha la terminal para verlo.",
            cost:
                "Lo que cuesta esta conversación, en dólares, según los precios de la API del " +
                "modelo. Con una suscripción es solo una referencia: pagas tu plan.",
            hiddenSpeed:
                "En este lado va también la velocidad: cuántos tokens (trozos de palabras) escribe el " +
                "modelo por segundo. Ahora no cabe: ensancha la terminal para verla.",
            speed:
                "La velocidad: cuántos tokens (trozos de palabras) por segundo escribió el modelo en su " +
                "última respuesta. Cuanto más alta, más rápido responde. Se mide con tu primer mensaje.",
            hiddenUsage:
                "En este lado va también el uso de tu plan, si tu proveedor lo informa y cabe: " +
                "cuánto llevas gastado y cuándo se reinicia.",
            usage:
                "Lo que llevas usado del plan de tu proveedor, o gastado con tu clave. Cada límite, " +
                "como 5h (cinco horas) o 7d (la semana), muestra su porcentaje y, si cabe, cuánto falta para que se " +
                "reinicie. ⚠ avisa de que casi se acaba.",
            integrations:
                "Lo que has añadido a qode.cli: servidores MCP, que dan más herramientas al agente, y " +
                "plugins. ● está listo, ◐ se está conectando y ○ no está disponible.",
            hiddenSubagents:
                "Cuando el agente envía subagentes, ayudantes que hacen cada uno un encargo, sale " +
                "debajo un panel: cada uno con un null de su color. Con Alt+W ves su trabajo.",
            subagents:
                "Los subagentes que envió el agente, cada uno con un null de su color y lo que está " +
                "haciendo. Haz clic, o pulsa Alt+W, para ver su trabajo.",
            hiddenTasks:
                "Cuando el agente hace un trabajo de varios pasos, o apruebas un plan, sale debajo otro " +
                "panel con esos pasos, que va tachando.",
            tasks:
                "Aquí van los pasos de un trabajo largo o de un plan que apruebes. El agente los va tachando.",
            changes:
                "Los últimos 5 archivos cambiados en este proyecto. ✦ marca los que editó el agente en esta sesión. Haz clic " +
                "en uno, o pulsa Alt+A, para ver sus cambios y editarlo. Ctrl+R los muestra todos.",
            session:
                "La conversación en la que estás. Haz clic en ella, o pulsa Alt+R, para abrir otra de este " +
                "proyecto o ponerle un nombre.",
            data:
                "Un resumen de esta sesión: la versión de qode.cli, la carpeta, la rama de Git y " +
                "cuántas herramientas puede usar el agente, como leer archivos o ejecutar comandos.",
            commands:
                "Pulsa Ctrl+P o escribe / en el chat para ver todos los comandos, como /theme para " +
                "cambiar los colores. Ctrl+K muestra todos los atajos.",
            stop: "Detiene a qode.cli mientras trabaja, por si va por mal camino.",
            help:
                "Pulsa Ctrl+H cuando quieras que te explique algo: te lo enseño aquí mismo. En «Flujo " +
                "de trabajo con qode» ves cómo trabajo y puedes añadir tus reglas.",
            exit: "Cierra qode.cli. Tu conversación queda guardada: con /resume vuelves a ella.",
            editor:
                "Este es el chat. Pide lo que necesites con tus palabras y pulsa Enter para " +
                "enviarlo. Escribe @ para mencionar un archivo o ! para ejecutar tú un comando.",
            mode:
                "Cuánta libertad tiene qode.cli. Auto no pregunta y bloquea lo que puede hacer daño, manual " +
                "te pregunta antes de cada cambio y plan no cambia nada: antes te propone un plan. " +
                "Shift+Tab cambia de modo.",
            hiddenShortcuts:
                "Las teclas que conviene recordar aquí: Ctrl+P muestra todos los comandos, Ctrl+K " +
                "todos los atajos, Ctrl+H me pide ayuda, Esc detiene a qode.cli mientras trabaja y " +
                "Ctrl+D lo cierra.",
            farewell:
                "¡Esa es toda la pantalla! Me quedo aquí, junto al chat. Si quieres volver a ver " +
                "esta bienvenida, escribe /welcome.",
        },
    },
});

export type StepKey = keyof ReturnType<typeof texts>["steps"];
