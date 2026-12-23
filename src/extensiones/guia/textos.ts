import { crearTextos } from "../../comun/idioma.ts";

// Textos escritos de antemano, sin IA.
export const textos = crearTextos({
    en: {
        descripcion: "Show the guided tour of qode's screen",
        soloInteractivo: "/tour requires interactive mode",
        pequena: (medida: string) => `The tour needs a terminal of at least ${medida}`,
        ayuda: "enter next · ← back · esc skip",
        ayudaFinal: "enter done · ← back · esc skip",
        pasos: {
            saludo:
                "Hi! I'm qode's pet. qode is a coding agent that lives in your terminal: you " +
                "ask, and it reads, runs and edits the code of this project. Let me show you " +
                "around.",
            barra: "This is the top bar. It always shows where you are and what is going on.",
            carpeta:
                "The folder qode works in. It reads files freely, but asks you before changing " +
                "them or running commands.",
            rama: "The git branch you are on.",
            cambio:
                "The file you changed most recently and haven't committed, with its added and " +
                "removed lines.",
            modelo: "The AI model that answers you, and how much it thinks before answering.",
            comandos: "Press Ctrl+P, or type / in the chat, to see every command, like /theme or /tour.",
            parar: "Stops qode while it's working, if it's going the wrong way.",
            cambiarModelo: "Switches to another model.",
            salir: "Closes qode.",
            editor:
                "This is the chat. Ask for what you need in plain words and press Enter to send " +
                "it.",
            despedida: "That's all for now! Type /tour whenever you want to see this again.",
        },
    },
    es: {
        descripcion: "Mostrar la visita guiada por la pantalla de qode",
        soloInteractivo: "/tour requiere el modo interactivo",
        pequena: (medida) => `El tour necesita una terminal de al menos ${medida}`,
        ayuda: "enter siguiente · ← atrás · esc saltar",
        ayudaFinal: "enter hecho · ← atrás · esc saltar",
        pasos: {
            saludo:
                "¡Hola! Soy la mascota de qode. qode es un agente de programación que vive en tu " +
                "terminal: tú le preguntas y él lee, ejecuta y edita el código de este proyecto. " +
                "Déjame enseñarte cómo funciona.",
            barra: "Esta es la barra superior. Siempre muestra dónde estás y qué está pasando.",
            carpeta:
                "La carpeta en la que trabaja qode. Lee los archivos libremente, pero te " +
                "pregunta antes de modificarlos o ejecutar comandos.",
            rama: "La rama de Git en la que estás.",
            cambio:
                "El archivo que has modificado más recientemente y que no has confirmado, con sus " +
                "líneas añadidas y eliminadas.",
            modelo:
                "El modelo de IA que te responde y cuánto piensa antes de " +
                "responder.",
            comandos:
                "Pulsa Ctrl+P o escribe / en el chat para ver todos los comandos, como /theme o " +
                "/tour.",
            parar: "Detiene qode mientras está funcionando, si va por mal camino.",
            cambiarModelo: "Cambia a otro modelo.",
            salir: "Cierra qode.",
            editor:
                "Este es el chat. Pide lo que necesites con palabras sencillas y pulsa Intro " +
                "para enviarlo.",
            despedida: "¡Eso es todo por ahora! Escribe /tour cuando quieras volver a ver esto.",
        },
    },
});

export type ClavePaso = keyof ReturnType<typeof textos>["pasos"];
