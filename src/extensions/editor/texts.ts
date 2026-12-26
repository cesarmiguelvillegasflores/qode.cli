import { crearTextos } from "../../shared/language.ts";

// Los del editor del usuario. Los del de qode están en `src/comun/editor/textos.ts`.
export const textos = crearTextos({
    en: {
        descripcion: "Choose the editor that opens with ctrl+e in the changes and ctrl+g in the chat",
        menu: {
            buscar: "Search editors",
            sinResultados: "No editors found",
            ayuda: "↑↓ choose · enter use · esc close",
        },
        grupos: { editores: "Your editor (ctrl+e in the changes, ctrl+g in the chat)", modo: "Options" },
        sistema: "Your system's",
        siempre: "Always use my editor",
        detalleSiempre: "also when pressing e",
        si: "yes",
        no: "no",
        elegido: (nombre: string) => `Editor: ${nombre}. It opens with ctrl+e in the changes and with ctrl+g to write your message`,
        desconocido: (id: string, validos: string) => `"${id}" isn't an installed editor. Available: ${validos}`,
        sinGuardar: (motivo: string) => `The choice will only last until you close qode: ${motivo}`,
        ninguno: "No editor was found. Install one or set the EDITOR variable",
        noEsta: (ruta: string) => `${ruta} no longer exists`,
        enVentana: (nombre: string) => `Opened in ${nombre}. The changes update when you save`,
        esperando: (nombre: string) => `Writing in ${nombre}. Close the file there to come back to qode.cli.`,
        fallo: (nombre: string, motivo: string) => `${nombre} closed with an error (${motivo}). Choose another with /editor`,
    },
    es: {
        descripcion: "Elegir el editor que se abre con ctrl+e en los cambios y ctrl+g en el chat",
        menu: {
            buscar: "Buscar editores",
            sinResultados: "Ningún editor coincide",
            ayuda: "↑↓ elegir · enter usar · esc cerrar",
        },
        grupos: { editores: "Tu editor (ctrl+e en los cambios, ctrl+g en el chat)", modo: "Opciones" },
        sistema: "El de tu sistema",
        siempre: "Usar siempre mi editor",
        detalleSiempre: "también al pulsar e",
        si: "sí",
        no: "no",
        elegido: (nombre) => `Editor: ${nombre}. Se abre con ctrl+e en los cambios y con ctrl+g para escribir tu mensaje`,
        desconocido: (id, validos) => `«${id}» no es un editor instalado. Disponibles: ${validos}`,
        sinGuardar: (motivo) => `La elección solo durará hasta que cierres qode: ${motivo}`,
        ninguno: "No se encontró ningún editor. Instala uno o define la variable EDITOR",
        noEsta: (ruta) => `${ruta} ya no existe`,
        enVentana: (nombre) => `Abierto en ${nombre}. Los cambios se actualizan cuando guardes`,
        esperando: (nombre) => `Escribiendo en ${nombre}. Cierra ahí el archivo para volver a qode.cli.`,
        fallo: (nombre, motivo) => `${nombre} se cerró con un error (${motivo}). Elige otro con /editor`,
    },
});
