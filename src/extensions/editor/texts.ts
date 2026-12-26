import { createTexts } from "../../shared/language.ts";

// Los del editor del usuario. Los del de qode están en `src/comun/editor/textos.ts`.
export const texts = createTexts({
    en: {
        description: "Choose the editor that opens with ctrl+e in the changes and ctrl+g in the chat",
        menu: {
            find: "Search editors",
            noResults: "No editors found",
            help: "↑↓ choose · enter use · esc close",
        },
        groups: { editors: "Your editor (ctrl+e in the changes, ctrl+g in the chat)", mode: "Options" },
        system: "Your system's",
        always: "Always use my editor",
        alwaysDetail: "also when pressing e",
        yes: "yes",
        no: "no",
        picked: (name: string) => `Editor: ${name}. It opens with ctrl+e in the changes and with ctrl+g to write your message`,
        unknown: (id: string, valid: string) => `"${id}" isn't an installed editor. Available: ${valid}`,
        unsaved: (reason: string) => `The choice will only last until you close qode: ${reason}`,
        noOne: "No editor was found. Install one or set the EDITOR variable",
        isMissing: (path: string) => `${path} no longer exists`,
        inWindow: (name: string) => `Opened in ${name}. The changes update when you save`,
        isWaiting: (name: string) => `Writing in ${name}. Close the file there to come back to qode.cli.`,
        failure: (name: string, reason: string) => `${name} closed with an error (${reason}). Choose another with /editor`,
    },
    es: {
        description: "Elegir el editor que se abre con ctrl+e en los cambios y ctrl+g en el chat",
        menu: {
            find: "Buscar editores",
            noResults: "Ningún editor coincide",
            help: "↑↓ elegir · enter usar · esc cerrar",
        },
        groups: { editors: "Tu editor (ctrl+e en los cambios, ctrl+g en el chat)", mode: "Opciones" },
        system: "El de tu sistema",
        always: "Usar siempre mi editor",
        alwaysDetail: "también al pulsar e",
        yes: "sí",
        no: "no",
        picked: (name) => `Editor: ${name}. Se abre con ctrl+e en los cambios y con ctrl+g para escribir tu mensaje`,
        unknown: (id, valid) => `«${id}» no es un editor instalado. Disponibles: ${valid}`,
        unsaved: (reason) => `La elección solo durará hasta que cierres qode: ${reason}`,
        noOne: "No se encontró ningún editor. Instala uno o define la variable EDITOR",
        isMissing: (path) => `${path} ya no existe`,
        inWindow: (name) => `Abierto en ${name}. Los cambios se actualizan cuando guardes`,
        isWaiting: (name) => `Escribiendo en ${name}. Cierra ahí el archivo para volver a qode.cli.`,
        failure: (name, reason) => `${name} se cerró con un error (${reason}). Elige otro con /editor`,
    },
});
