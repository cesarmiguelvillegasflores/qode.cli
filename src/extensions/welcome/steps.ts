import type { StepKey } from "./texts.ts";

// El guion de la bienvenida: qué se señala y en qué orden. Lo que dice null
// está en textos.ts.
export interface Step {
    // La zona que explica el paso (ver src/comun/zonas.ts).
    zone: string;
    // Se muestra aunque falte su zona: entonces null habla en el centro.
    always?: boolean;
    // Solo si esta otra zona no está en pantalla: explica desde `zona` algo que
    // no se ve. Si puede aparecer mientras tanto (el uso), va justo antes
    // del paso que sí la señala, para seguir con él.
    missing?: string;
    // Solo con un modelo conectado (true) o sin él (false).
    withModel?: boolean;
    // Se señala sin marco (el logo, que ya destaca solo).
    noFrame?: boolean;
    // null y el globo van debajo de esta otra zona, para no taparla
    // (el resumen, justo bajo el logo), aunque tengan que tapar lo de abajo.
    under?: string;
    text: StepKey;
}

// Lo que hay en la pantalla en este momento.
export interface Situation {
    hasZone: (id: string) => boolean;
    hasModel: boolean;
}

export const STEPS: Step[] = [
    {
        zone: "logo",
        always: true,
        noFrame: true,
        under: "summary",
        text: "greeting",
    },
    // La barra superior, de izquierda a derecha.
    { zone: "qode", text: "bar" },
    { zone: "folder", text: "folder" },
    { zone: "branch", text: "branch" },
    { zone: "model", withModel: true, text: "model" },
    // Solo en modelos que saben razonar.
    { zone: "reasoning", text: "reasoning" },
    // Sin modelo, la barra no muestra lo consumido.
    { zone: "model", withModel: false, text: "noModel" },
    { zone: "context", text: "context" },
    // En una terminal estrecha la barra quita la velocidad, el costo y el uso; y el uso
    // depende de que el proveedor informe de él.
    { zone: "context", missing: "cost", text: "hiddenCost" },
    { zone: "cost", text: "cost" },
    { zone: "context", missing: "speed", text: "hiddenSpeed" },
    { zone: "speed", text: "speed" },
    { zone: "context", missing: "usage", text: "hiddenUsage" },
    { zone: "usage", text: "usage" },
    // Los paneles de la derecha, si caben.
    { zone: "status", text: "status" },
    { zone: "session", text: "session" },
    { zone: "integrations", text: "integrations" },
    { zone: "changes", text: "changes" },
    // Su panel solo está mientras hay pasos.
    { zone: "changes", missing: "tasks", text: "hiddenTasks" },
    { zone: "tasks", text: "tasks" },
    // La tarjeta del inicio.
    { zone: "data", text: "data" },
    { zone: "shortcut:commands", text: "commands" },
    { zone: "shortcut:stop", text: "stop" },
    { zone: "shortcut:help", text: "help" },
    { zone: "shortcut:exit", text: "exit" },
    // Abajo.
    { zone: "editor", text: "editor" },
    { zone: "mode", text: "mode" },
    // Sin la tarjeta a la vista (terminal pequeña, o con conversación), los
    // atajos se cuentan desde el chat, que es donde se pulsan.
    { zone: "editor", missing: "shortcut:commands", text: "hiddenShortcuts" },
    {
        zone: "logo",
        always: true,
        noFrame: true,
        under: "summary",
        text: "farewell",
    },
];

export type Condition = Pick<Step, "zone" | "always" | "missing" | "withModel">;

export function isShown(step: Condition, { hasZone, hasModel }: Situation) {
    return (
        (step.always || hasZone(step.zone)) &&
        (step.missing === undefined || !hasZone(step.missing)) &&
        (step.withModel === undefined || step.withModel === hasModel)
    );
}

// El índice del paso siguiente (`direccion` 1) o anterior (-1) que se muestra
// en esta situación, o undefined si no queda ninguno en esa dirección.
export function otherStep(
    steps: readonly Condition[],
    from: number,
    direction: 1 | -1,
    situation: Situation,
): number | undefined {
    for (let i = from + direction; i >= 0 && i < steps.length; i += direction) {
        if (isShown(steps[i]!, situation)) {
            return i;
        }
    }
    return undefined;
}
