// El menú de comandos avisa por `pi.events` del comando que ejecuta, para que
// la ayuda sepa qué pantalla se abre después: algunas de Pi son selectores
// genéricos (el primero de /login, por ejemplo) que no dicen de qué son.
export const COMMAND_EVENT = "qode:command";

export interface CommandNotice {
    // Sin la barra inicial, como «login».
    name: string;
}
