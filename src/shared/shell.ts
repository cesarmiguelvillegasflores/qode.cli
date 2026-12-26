// Las herramientas con las que el modelo ejecuta comandos de shell. Los permisos tienen
// que tratarlas igual: la que se quede fuera sería una forma de saltárselos.

// La de la extensión `procesos`: como bash, pero sin esperar a que el comando acabe.
export const BACKGROUND_TOOL = "bash_background";

export function runsCommands(tool: string) {
    return tool === "bash" || tool === BACKGROUND_TOOL;
}
