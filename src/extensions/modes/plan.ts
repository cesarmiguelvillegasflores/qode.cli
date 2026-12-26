import { defineTool, getMarkdownTheme } from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { HERRAMIENTA_PLAN, modoActual } from "../../shared/mode.ts";
import type { Modo } from "../../shared/mode.ts";
import { HERRAMIENTA_TAREAS } from "../../shared/tasks.ts";
import { escapar } from "../../shared/text.ts";
import { textos } from "./texts.ts";

// El modo con el que se aprobó, o undefined si el usuario quiere seguir planeando.
interface Detalles {
    aprobado?: Exclude<Modo, "plan">;
    // Los pasos del plan aprobado, con los que se recuperan los todos al
    // reanudar la sesión.
    pasos?: string[];
}

const TODOS =
    ` The steps are now the todo list the user sees: keep it up to date with ${HERRAMIENTA_TAREAS} as you go.`;

// Lo que lee el modelo va en inglés y no se traduce.
const APROBADO: Record<Exclude<Modo, "plan">, string> = {
    manual:
        "The user approved the plan. Plan mode is off and manual mode is on: the user is asked before " +
        "each change and command. Carry out the plan now.",
    auto:
        "The user approved the plan. Plan mode is off and auto mode is on: edits inside the project " +
        "need no permission, commands still ask. Carry out the plan now.",
};

/**
 * La herramienta con la que el modelo entrega su plan y el usuario lo aprueba.
 * Solo está activa en el modo plan, y con ella entran y salen del prompt las
 * reglas del modo, también a mitad de un turno.
 */
export function herramientaPlan(alAprobar: (modo: Exclude<Modo, "plan">, pasos: string[]) => void) {
    return defineTool<ReturnType<typeof crearParametros>, Detalles>({
        name: HERRAMIENTA_PLAN,
        label: "Plan",
        description:
            "Show the user your complete plan and ask them to approve it. Plan mode is on: you may only " +
            "investigate until they do. If they approve, carry it out right away; otherwise wait for " +
            "what they want to change.",
        promptSnippet: "Show the user a plan and ask for approval, to leave plan mode",
        promptGuidelines: [
            "Plan mode is on: investigate and propose, but change nothing. edit, write and any command " +
                "that is not read-only are blocked until the user approves a plan",
            "In plan mode, explore with read, grep, find, ls and simple read-only commands such as git " +
                "status, git diff or git log. If something important is ambiguous, ask the user with ask_user before planning",
            `When the request needs changes, finish by calling ${HERRAMIENTA_PLAN} with the whole plan, ` +
                "instead of writing it as a message or asking for approval yourself. If it needs no " +
                "changes, such as a question, just answer",
        ],
        parameters: crearParametros(),
        defaultActive: false,
        // No a la vez que otras: cambia el modo.
        executionMode: "sequential",
        async execute(_id, { steps }, signal, _avance, ctx) {
            if (modoActual() !== "plan") {
                return {
                    content: [{ type: "text", text: "Plan mode is already off: go on with the request." }],
                    details: {},
                };
            }
            const t = textos().plan;
            const respuesta = await ctx.ui.select(t.pregunta, [t.manual, t.auto, t.seguir], {
                blockedKind: "permission",
                ...(signal && { signal }),
            });
            const aprobado =
                respuesta === t.manual ? "manual" : respuesta === t.auto ? "auto" : undefined;
            if (!aprobado) {
                // Incluye Esc. El agente se detiene y el usuario escribe qué cambiar.
                return {
                    content: [
                        {
                            type: "text",
                            text: "The user did not approve the plan yet. Plan mode is still on: wait for what they want to change.",
                        },
                    ],
                    details: {},
                    terminate: true,
                };
            }
            alAprobar(aprobado, steps);
            return {
                content: [{ type: "text", text: APROBADO[aprobado] + TODOS }],
                details: { aprobado, pasos: steps },
            };
        },
        renderCall({ plan }, theme) {
            const caja = new Container();
            caja.addChild(new Text(theme.fg("toolTitle", theme.bold(textos().plan.titulo)), 0, 0));
            // Aún no está mientras el modelo empieza a escribirlo.
            if (plan) {
                caja.addChild(new Markdown(`\n${escapar(plan)}`, 0, 0, getMarkdownTheme()));
            }
            return caja;
        },
        renderResult(resultado, _opciones, theme) {
            const t = textos().plan;
            const aprobado = resultado.details?.aprobado;
            return new Text(
                aprobado ? theme.fg("success", t.aprobado(aprobado)) : theme.fg("muted", t.pendiente),
                0,
                0,
            );
        },
    });
}

function crearParametros() {
    return Type.Object({
        plan: Type.String({
            description:
                "The plan, in Markdown and in the user's language: what will change and why, the files " +
                "involved, the steps in order and how to check the result. Concise, with no code dumps " +
                "and no title: the user already sees it under «Plan»",
        }),
        steps: Type.Array(Type.String(), {
            minItems: 1,
            description:
                "The steps of the plan in order, as a todo list for the user to follow your progress: one " +
                "short title each (3 to 8 words), in the user's language, including the final check",
        }),
    });
}
