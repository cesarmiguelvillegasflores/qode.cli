import { crearTextos } from "../../shared/language.ts";

export const textos = crearTextos({
    en: {
        titulo: "Tasks",
        cuenta: (hechas: number, total: number) => `${hechas} of ${total}`,
    },
    es: {
        titulo: "Tareas",
        cuenta: (hechas, total) => `${hechas} de ${total}`,
    },
});
