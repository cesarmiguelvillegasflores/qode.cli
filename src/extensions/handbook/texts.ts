import { createTexts } from "../../shared/language.ts";

export const texts = createTexts({
    en: {
        title: "Documentation",
        description: "Read the documentation",
        find: "Search a page…",
        noResults: "No page matches.",
        list: "↑↓ choose a page · enter/→ read it · pgup pgdn scroll · esc close",
        reading: "↑↓ scroll · pgup pgdn page · ←/esc back to the pages · q close",
        unknown: (page: string) => `There is no documentation page called "${page}".`,
        interactiveOnly: "The documentation is only available in the interactive interface.",
        cannotRead: "This page could not be read.",
    },
    es: {
        title: "Documentación",
        description: "Leer la documentación",
        find: "Busca una página…",
        noResults: "Ninguna página coincide.",
        list: "↑↓ elegir página · enter/→ leerla · repág avpág desplazar · esc cerrar",
        reading: "↑↓ desplazar · repág avpág página · ←/esc volver a las páginas · q cerrar",
        unknown: (page: string) => `No hay ninguna página de documentación llamada «${page}».`,
        interactiveOnly: "La documentación solo está disponible en la interfaz interactiva.",
        cannotRead: "No se pudo leer esta página.",
    },
});
