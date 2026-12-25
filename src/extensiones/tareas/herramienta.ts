import { defineTool } from "@earendil-works/pi-coding-agent";
import { Container, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { ESTADOS_TAREA, HERRAMIENTA_TAREAS, completadas, indiceActual } from "../../comun/tareas.ts";
import type { EstadoTarea, Tarea } from "../../comun/tareas.ts";
import { escapar, escaparLinea } from "../../comun/texto.ts";
import { aplicar, describir } from "./lista.ts";
import { textos } from "./textos.ts";

interface Detalles {
    tareas: Tarea[];
}

// La herramienta con la que el modelo marca los pasos del plan aprobado. Lo que
// lee el modelo va en inglés y no se traduce.
export function herramientaTareas(leer: () => readonly Tarea[], guardar: (tareas: Tarea[]) => void) {
    return defineTool<ReturnType<typeof crearParametros>, Detalles>({
        name: HERRAMIENTA_TAREAS,
        label: "Todos",
        description:
            "Write and update the todo list the user sees, with the steps of the current work. Returns the " +
            "whole list; call it with no arguments to read it.",
        promptSnippet: "Keep a todo list of multi-step work, which the user sees",
        promptGuidelines: [
            `For work of 3 or more steps, write the list with ${HERRAMIENTA_TAREAS} before starting; not for ` +
                "questions or single changes. If the list belongs to other work, start a new one with replace",
            `Keep the todo list true with ${HERRAMIENTA_TAREAS}: mark a step in_progress right before ` +
                "starting it and completed as soon as it is really done, one at a time. You can close a " +
                "step and start the next in the same call. If more work turns up, add it as a step",
        ],
        parameters: crearParametros(),
        defaultActive: false,
        // Cada llamada parte de la lista que dejó la anterior.
        executionMode: "sequential",
        async execute(_id, { updates = [], add = [], replace = false }) {
            const tareas = aplicar(replace ? [] : leer(), updates, add);
            guardar(tareas);
            return { content: [{ type: "text", text: describir(tareas) }], details: { tareas } };
        },
        // Todo cabe en la línea del resultado.
        renderCall: () => new Container(),
        renderResult(resultado, _opciones, theme) {
            const tareas = resultado.details?.tareas;
            if (!tareas) {
                // Falló: lo que lee el modelo.
                const texto = resultado.content.map((parte) => (parte.type === "text" ? parte.text : "")).join("\n");
                return new Text(theme.fg("error", escapar(texto)), 0, 0);
            }
            const t = textos();
            const actual = tareas[indiceActual(tareas)];
            return new Text(
                theme.fg("toolTitle", theme.bold(t.titulo)) +
                    theme.fg("muted", ` · ${t.cuenta(completadas(tareas), tareas.length)}`) +
                    (actual ? theme.fg("text", ` · ${escaparLinea(actual.titulo)}`) : ""),
                0,
                0,
            );
        },
    });
}

function crearParametros() {
    return Type.Object({
        replace: Type.Optional(
            Type.Boolean({ description: "Discard the current list first; the new one is what add says" }),
        ),
        updates: Type.Optional(
            Type.Array(
                Type.Object({
                    step: Type.Integer({ minimum: 1, description: "Number of the step, from 1" }),
                    status: Type.Unsafe<EstadoTarea>({ type: "string", enum: [...ESTADOS_TAREA] }),
                    note: Type.Optional(
                        Type.String({
                            description: "A few words the user should know about it, in their language. Rarely needed",
                        }),
                    ),
                }),
            ),
        ),
        add: Type.Optional(
            Type.Array(Type.String(), {
                description: "Titles of new steps, short and in the user's language. They go last",
            }),
        ),
    });
}
