import type { Actividad } from "../../comun/actividad.ts";
import { crearTextos } from "../../comun/idioma.ts";

export const textos = crearTextos<Record<Actividad, string>>({
    en: {
        pensando: "Thinking",
        explorando: "Exploring",
        construyendo: "Building",
        ejecutando: "Running",
        conectando: "Connecting",
    },
    es: {
        pensando: "Pensando",
        explorando: "Explorando",
        construyendo: "Construyendo",
        ejecutando: "Ejecutando",
        conectando: "Conectando",
    },
});
