// El menú de comandos avisa por `pi.events` del comando que ejecuta, para que
// la ayuda sepa qué pantalla se abre después: algunas de Pi son selectores
// genéricos (el primero de /login, por ejemplo) que no dicen de qué son.
export const EVENTO_COMANDO = "qode:comando";

export interface AvisoComando {
    // Sin la barra inicial, como «login».
    nombre: string;
}
