// La extensión de permisos avisa por `pi.events` cuando pregunta y cuando el
// usuario responde, para que la ayuda pueda explicarlo. Los eventos de Pi para
// esto (`ui_prompt_start`) no sirven en qode: Pi junta las preguntas que se
// solapan y la barra superior es un `ctx.ui.custom()` que nunca termina.
export const EVENTO_PERMISO = "qode:permiso";

export interface AvisoPermiso {
    estado: "pregunta" | "respondida";
    herramienta: string;
}
