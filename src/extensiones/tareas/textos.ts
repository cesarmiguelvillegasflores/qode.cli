import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos({
    en: {
        titulo: "Todos",
        cuenta: (hechas: number, total: number) => `${hechas} of ${total}`,
    },
    es: {
        titulo: "Todos",
        cuenta: (hechas, total) => `${hechas} de ${total}`,
    },
});
