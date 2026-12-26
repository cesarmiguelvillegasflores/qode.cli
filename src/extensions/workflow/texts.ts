import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        description: "Turn qode's workflow on or off",
        title: "qode's workflow: size each task, verify it and close with its risk",
        activate: "On",
        disable: "Off",
        enabled: "Workflow on.",
        disabled: "Workflow off.",
        unknown: (value: string) => `Unknown option "${value}". Options: on, off`,
        unsaved: (reason: string) => `The setting could not be saved: ${reason}`,
    },
    es: {
        description: "Activar o desactivar el flujo de trabajo de qode",
        title: "Flujo de trabajo de qode: mide cada tarea, la comprueba y cierra con su riesgo",
        activate: "Activado",
        disable: "Desactivado",
        enabled: "Flujo de trabajo activado.",
        disabled: "Flujo de trabajo desactivado.",
        unknown: (value) => `Opción desconocida «${value}». Opciones: on, off`,
        unsaved: (reason) => `No se pudo guardar el ajuste: ${reason}`,
    },
});
