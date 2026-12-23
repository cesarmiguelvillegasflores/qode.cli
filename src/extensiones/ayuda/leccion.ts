import type { Idioma } from "../../comun/idioma.ts";
import { TEMAS } from "./temas.ts";
import type { Tema } from "./temas.ts";

const NOMBRES: Record<Idioma, string> = { en: "English", es: "Spanish" };

// Los modelos pequeños tomaban la ayuda por una tarea sobre el proyecto abierto
// y se ponían a investigar el código (y a la mascota): por eso se dice primero
// qué se pide y qué no.
const NO_ES_UNA_TAREA =
    "This is a teaching request, not a coding task. Do not explore or change the project in the " +
    "current folder, and do not investigate qode.cli's own code or its mascot, null (null is only " +
    "the character that opened this help). Just teach.";

// Cómo enseña el modelo, para un tema o una pregunta libre. Va en inglés,
// como el resto del prompt de Pi.
function comoEnsenar(idioma: Idioma) {
    return [
        "How to teach (the user is a beginner; teach by doing):",
        "1. Explain the idea in plain words with one short everyday analogy. Define any jargon you use.",
        "2. Show how it applies in qode.cli, using the facts above. Only if it helps, look at the " +
            "user's own setup (for example, which skills or context files exist) with read, grep, find " +
            "or ls, which need no permission; never use bash, edit or write for this.",
        "3. Propose one small hands-on exercise that the user does themselves, step by step (the exact " +
            "command or key to press), then stop and wait for them to tell you how it went.",
        "Keep it short: a few short paragraphs or a list. If you are not sure about a command or path, " +
            "say so instead of guessing.",
        `Write to the user in ${NOMBRES[idioma]}.`,
    ].join("\n");
}

// Lo que se le pide al modelo para enseñar un tema.
export function crearLeccion(tema: Tema, titulo: string, idioma: Idioma) {
    return [
        `The user opened qode.cli's help and wants to learn: ${titulo}`,
        NO_ES_UNA_TAREA,
        "",
        `Facts about qode.cli and pi (use these, do not guess): ${tema.datos}`,
        "",
        comoEnsenar(idioma),
    ].join("\n");
}

// Lo que se le pide al modelo para responder una pregunta libre. Va tal cual
// la escribió el usuario.
export function crearPregunta(pregunta: string, idioma: Idioma) {
    return [
        `The user opened qode.cli's help and asks: ${pregunta}`,
        NO_ES_UNA_TAREA,
        "If the question is not about qode.cli, coding agents or programming, answer it briefly and " +
            "skip the exercise.",
        "",
        "Facts about qode.cli and pi (use these, do not guess): qode.cli is a terminal coding agent " +
            "made of pi plus its own extensions; pi's agent directory is ~/.pi/agent (or " +
            "PI_CODING_AGENT_DIR).",
        ...TEMAS.map(({ datos }) => `- ${datos}`),
        "",
        comoEnsenar(idioma),
    ].join("\n");
}
