import { crearTextos } from "../../comun/idioma.ts";

// Textos escritos de antemano, sin IA.
export const textos = crearTextos({
    en: {
        descripcion: "See the welcome again: null explains the whole screen",
        soloInteractivo: "/welcome requires interactive mode",
        pequena: (medida: string) => `The welcome needs a terminal of at least ${medida}`,
        ayuda: "enter next · ← back · esc skip",
        ayudaFinal: "enter done · ← back · esc skip",
        pasos: {
            saludo:
                "Welcome! I'm null, qode.cli's pet. qode.cli is a coding agent that lives in your " +
                "terminal: you ask, and it reads, runs and edits the code of this project. Let me " +
                "show you the whole screen.",
            barra: "This is the top bar. Where you are goes on the left, and what you've used on the right.",
            estado:
                "This panel sums up where you are and what qode.cli is working with: the project, " +
                "the model, the mode, your changes and what you've added. " +
                "Alt+S, or a click on its title, collapses it.",
            carpeta:
                "The folder qode.cli works in. It reads files freely, but unless you say otherwise it " +
                "asks you before changing them or running commands.",
            rama: "The git branch you are on.",
            modelo:
                "The AI model that answers you. Some are smarter and others faster or cheaper: " +
                "change it whenever you want with /model.",
            razonamiento:
                "How much the model thinks before answering. More helps with hard problems, but it's " +
                "slower and uses more tokens. Shift+↑ raises it and Shift+↓ lowers it; its color changes with the level.",
            sinModelo:
                "There's no AI model yet. Type /login to connect one and /model to choose it. " +
                "Then the right side of the top bar will show the context, the cost, the speed and your plan's usage.",
            contexto:
                "The context: how much of the model's memory this conversation fills. When it's " +
                "nearly full, older messages are summarized. /clear starts again from zero.",
            costoOculto:
                "The cost of this conversation, in dollars, goes next to the context. It doesn't " +
                "fit now: make the terminal wider to see it.",
            costo:
                "What this conversation costs, in dollars, at the model's API prices. With a " +
                "subscription it's only a reference: you pay your plan.",
            velocidadOculta:
                "The speed goes on this side too: how many tokens (pieces of words) the model writes " +
                "per second. It doesn't fit now: make the terminal wider to see it.",
            velocidad:
                "The speed: how many tokens (pieces of words) per second the model wrote in its last " +
                "answer. The higher, the faster it answers. It's measured with your first message.",
            usoOculto:
                "Your plan's usage goes on this side too, if your provider reports it and it " +
                "fits: how much you've used and when it resets.",
            uso:
                "What you've used of your provider's plan, or spent with your key. Each limit, " +
                "like 5h (five hours) or 7d (the week), shows its percentage and, if it fits, the time until it resets. " +
                "⚠ means it's almost used up.",
            cambios:
                "What's changed in this project and not yet committed in git, whoever changed it. " +
                "Press Ctrl+R or type /qode:changes to review it file by file.",
            integraciones:
                "What you've added to qode.cli: MCP servers, which give the agent more tools, and " +
                "plugins. ● is ready, ◐ is connecting and ○ isn't available.",
            tareas:
                "When you approve a plan in plan mode, its steps go here. The agent ticks them off as it goes. " +
                "Alt+T, or a click on the title, collapses them.",
            archivos:
                "The files changed in this project. ✦ marks the ones the agent edited in this session. Click one, " +
                "or press Alt+A, to see its changes, and there press E to edit it yourself.",
            sesiones:
                "Your conversations in this project. Click one to go back to it, or press Alt+R and choose with " +
                "the arrows and Enter. The one you're in has a ●.",
            contraidos:
                "Here are the panels that are collapsed, each with its shortcut. Press it, or click the " +
                "icon, to bring the panel back.",
            datos:
                "A summary of this session: qode.cli's version, the folder, the git branch and how " +
                "many tools the agent can use, like reading files or running commands.",
            comandos:
                "Press Ctrl+P, or type / in the chat, to see every command, like /theme to change " +
                "the colors. Ctrl+K shows all the shortcuts.",
            parar: "Stops qode.cli while it's working, if it's going the wrong way.",
            ayuda: "Press Ctrl+H whenever you want me to explain something: I'll teach you right here.",
            salir: "Closes qode.cli. Your conversation is saved: /resume brings it back.",
            editor:
                "This is the chat. Ask for what you need in plain words and press Enter to send " +
                "it. Type @ to mention a file, or ! to run a command yourself.",
            modo:
                "How much freedom qode.cli has. Manual asks you before each change, auto edits this project " +
                "without asking and plan changes nothing: it proposes a plan first. Shift+Tab switches.",
            atajosOcultos:
                "The keys to remember here: Ctrl+P shows every command, Ctrl+K all the shortcuts, " +
                "Ctrl+H asks me for help, Esc stops qode.cli while it works and Ctrl+D closes it.",
            despedida:
                "That's the whole screen! I'll be right here, next to the chat. If you want to see " +
                "this welcome again, type /welcome.",
        },
    },
    es: {
        descripcion: "Volver a ver la bienvenida: null explica toda la pantalla",
        soloInteractivo: "/welcome solo funciona en modo interactivo",
        pequena: (medida) => `La bienvenida necesita una terminal de al menos ${medida}`,
        ayuda: "enter seguir · ← volver · esc salir",
        ayudaFinal: "enter listo · ← volver · esc salir",
        pasos: {
            saludo:
                "¡Te doy la bienvenida! Soy null, la mascota de qode.cli. qode.cli es un agente de " +
                "programación que vive en tu terminal: tú pides y él lee, ejecuta y edita el " +
                "código de este proyecto. Ven, te enseño toda la pantalla.",
            barra:
                "Esta es la barra superior. A la izquierda dice dónde estás y a la derecha, lo que " +
                "llevas consumido.",
            estado:
                "Este panel resume dónde estás y con qué trabaja qode.cli: el proyecto, el modelo, " +
                "el modo, tus cambios y lo que has añadido. " +
                "Alt+S, o un clic en su título, lo contrae.",
            carpeta:
                "La carpeta en la que trabaja qode.cli. Lee los archivos sin pedir permiso, pero, si " +
                "no le dices otra cosa, te pregunta antes de cambiarlos o de ejecutar comandos.",
            rama: "La rama de Git en la que estás.",
            modelo:
                "El modelo de IA que te responde. Unos son más listos y otros más rápidos o " +
                "baratos: cámbialo cuando quieras con /model.",
            razonamiento:
                "Cuánto piensa el modelo antes de responder. Más ayuda con problemas difíciles, pero " +
                "tarda más y gasta más tokens. Shift+↑ lo sube y Shift+↓ lo baja; su color cambia con el nivel.",
            sinModelo:
                "Todavía no hay un modelo de IA. Escribe /login para conectar uno y /model para " +
                "elegirlo. Entonces verás a la derecha de la barra superior el contexto, el costo, la velocidad y el " +
                "uso de tu plan.",
            contexto:
                "El contexto: cuánto de la memoria del modelo ocupa esta conversación. Cuando casi " +
                "se llena, se resumen los mensajes antiguos. Con /clear empiezas de cero.",
            costoOculto:
                "Junto al contexto va el costo de esta conversación, en dólares. Ahora no cabe: " +
                "ensancha la terminal para verlo.",
            costo:
                "Lo que cuesta esta conversación, en dólares, según los precios de la API del " +
                "modelo. Con una suscripción es solo una referencia: pagas tu plan.",
            velocidadOculta:
                "En este lado va también la velocidad: cuántos tokens (trozos de palabras) escribe el " +
                "modelo por segundo. Ahora no cabe: ensancha la terminal para verla.",
            velocidad:
                "La velocidad: cuántos tokens (trozos de palabras) por segundo escribió el modelo en su " +
                "última respuesta. Cuanto más alta, más rápido responde. Se mide con tu primer mensaje.",
            usoOculto:
                "En este lado va también el uso de tu plan, si tu proveedor lo informa y cabe: " +
                "cuánto llevas gastado y cuándo se reinicia.",
            uso:
                "Lo que llevas usado del plan de tu proveedor, o gastado con tu clave. Cada límite, " +
                "como 5h (cinco horas) o 7d (la semana), muestra su porcentaje y, si cabe, cuánto falta para que se " +
                "reinicie. ⚠ avisa de que casi se acaba.",
            cambios:
                "Lo que ha cambiado en este proyecto y aún no está confirmado en Git, lo haya cambiado " +
                "quien sea. Pulsa Ctrl+R o escribe /qode:changes para revisarlo archivo por archivo.",
            integraciones:
                "Lo que has añadido a qode.cli: servidores MCP, que dan más herramientas al agente, y " +
                "plugins. ● está listo, ◐ se está conectando y ○ no está disponible.",
            tareas:
                "Cuando apruebes un plan en modo plan, sus pasos van aquí. El agente los va tachando al avanzar. " +
                "Alt+T, o un clic en el título, los contrae.",
            archivos:
                "Los archivos cambiados en este proyecto. ✦ marca los que editó el agente en esta sesión. Haz clic " +
                "en uno, o pulsa Alt+A, para ver sus cambios, y ahí pulsa E para editarlo tú.",
            sesiones:
                "Tus conversaciones en este proyecto. Haz clic en una para volver a ella, o pulsa Alt+R y elige " +
                "con las flechas y Enter. La actual lleva un ●.",
            contraidos:
                "Aquí están los paneles contraídos, cada uno con su atajo. Púlsalo, o haz clic " +
                "en el icono, para desplegar el panel.",
            datos:
                "Un resumen de esta sesión: la versión de qode.cli, la carpeta, la rama de Git y " +
                "cuántas herramientas puede usar el agente, como leer archivos o ejecutar comandos.",
            comandos:
                "Pulsa Ctrl+P o escribe / en el chat para ver todos los comandos, como /theme para " +
                "cambiar los colores. Ctrl+K muestra todos los atajos.",
            parar: "Detiene a qode.cli mientras trabaja, por si va por mal camino.",
            ayuda: "Pulsa Ctrl+H cuando quieras que te explique algo: te lo enseño aquí mismo.",
            salir: "Cierra qode.cli. Tu conversación queda guardada: con /resume vuelves a ella.",
            editor:
                "Este es el chat. Pide lo que necesites con tus palabras y pulsa Enter para " +
                "enviarlo. Escribe @ para mencionar un archivo o ! para ejecutar tú un comando.",
            modo:
                "Cuánta libertad tiene qode.cli. Manual te pregunta antes de cada cambio, auto edita " +
                "este proyecto sin preguntar y plan no cambia nada: antes te propone un plan. " +
                "Shift+Tab cambia de modo.",
            atajosOcultos:
                "Las teclas que conviene recordar aquí: Ctrl+P muestra todos los comandos, Ctrl+K " +
                "todos los atajos, Ctrl+H me pide ayuda, Esc detiene a qode.cli mientras trabaja y " +
                "Ctrl+D lo cierra.",
            despedida:
                "¡Esa es toda la pantalla! Me quedo aquí, junto al chat. Si quieres volver a ver " +
                "esta bienvenida, escribe /welcome.",
        },
    },
});

export type ClavePaso = keyof ReturnType<typeof textos>["pasos"];
