import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        descripcion: "Turn qode's workflow on or off",
        titulo: "qode's workflow: size each task, verify it and close with its risk",
        activar: "On",
        desactivar: "Off",
        activado: "Workflow on.",
        desactivado: "Workflow off.",
        desconocido: (valor: string) => `Unknown option "${valor}". Options: on, off`,
        sinGuardar: (motivo: string) => `The setting could not be saved: ${motivo}`,
    },
    es: {
        descripcion: "Activar o desactivar el flujo de trabajo de qode",
        titulo: "Flujo de trabajo de qode: mide cada tarea, la comprueba y cierra con su riesgo",
        activar: "Activado",
        desactivar: "Desactivado",
        activado: "Flujo de trabajo activado.",
        desactivado: "Flujo de trabajo desactivado.",
        desconocido: (valor) => `Opción desconocida «${valor}». Opciones: on, off`,
        sinGuardar: (motivo) => `No se pudo guardar el ajuste: ${motivo}`,
    },
});
