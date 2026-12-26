import { crearTextos } from "../../comun/idioma.ts";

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
