import { crearTextos } from "../../comun/idioma.ts";

// Textos escritos de antemano, sin IA.
export const textos = crearTextos({
    en: {
        descripcion: "Show the guided tour of qode.cli's screen",
        soloInteractivo: "/tour requires interactive mode",
        pequena: (medida: string) => `The tour needs a terminal of at least ${medida}`,
        ayuda: "enter next · ← back · esc skip",
        ayudaFinal: "enter done · ← back · esc skip",
        pasos: {
            saludo:
                "Hi! I'm null, qode.cli's pet. qode.cli is a coding agent that lives in your terminal: you " +
                "ask, and it reads, runs and edits the code of this project. Let me show you " +
                "around.",
            barra: "This is the top bar. It always shows where you are and what is going on.",
            carpeta:
                "The folder qode.cli works in. It reads files freely, but asks you before changing " +
                "them or running commands.",
            rama: "The git branch you are on.",
            cambio:
                "The file you changed most recently and haven't committed, with its added and " +
                "removed lines.",
            modelo: "The AI model that answers you, and how much it thinks before answering.",
            comandos: "Press Ctrl+P, or type / in the chat, to see every command, like /theme or /tour.",
            parar: "Stops qode.cli while it's working, if it's going the wrong way.",
            cambiarModelo: "Switches to another model.",
            salir: "Closes qode.cli.",
            editor:
                "This is the chat. Ask for what you need in plain words and press Enter to send " +
                "it.",
            despedida:
                "That's all for now! Press Ctrl+H whenever you want me to explain something, " +
                "or type /tour to see this again.",
        },
    },
    es: {
        descripcion: "Mostrar el recorrido guiado por la pantalla de qode.cli",
        soloInteractivo: "/tour solo funciona en modo interactivo",
        pequena: (medida) => `El recorrido necesita una terminal de al menos ${medida}`,
        ayuda: "enter seguir · ← volver · esc salir",
        ayudaFinal: "enter listo · ← volver · esc salir",
        pasos: {
            saludo:
                "¡Hola! Soy null, la mascota de qode.cli. qode.cli es un agente de programación que vive en tu " +
                "terminal: tú pides y él lee, ejecuta y edita el código de este proyecto. " +
                "Ven, te lo enseño.",
            barra: "Esta es la barra superior. Te dice siempre dónde estás y qué está pasando.",
            carpeta:
                "La carpeta en la que trabaja qode.cli. Lee los archivos sin pedir permiso, " +
                "pero te pregunta antes de cambiarlos o de ejecutar comandos.",
            rama: "La rama de Git en la que estás.",
            cambio:
                "El último archivo que cambiaste y que aún no tiene commit, con sus líneas " +
                "añadidas y borradas.",
            modelo:
                "El modelo de IA que te responde y cuánto piensa antes de hacerlo.",
            comandos:
                "Pulsa Ctrl+P o escribe / en el chat para ver todos los comandos, como /theme o " +
                "/tour.",
            parar: "Detiene a qode.cli mientras trabaja, por si va por mal camino.",
            cambiarModelo: "Cambia a otro modelo.",
            salir: "Cierra qode.cli.",
            editor:
                "Este es el chat. Pide lo que necesites con tus palabras y pulsa Enter para " +
                "enviarlo.",
            despedida:
                "¡Eso es todo por ahora! Pulsa Ctrl+H cuando quieras que te explique algo, o " +
                "escribe /tour para repetir esto.",
        },
    },
});

export type ClavePaso = keyof ReturnType<typeof textos>["pasos"];
