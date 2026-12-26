// Un informe de node:test que enseña los fallos como avisos en la página de la
// ejecución y del pull request. GitHub muestra 10 por paso, así que van por archivo.
const TOPE = 3500;

export default async function* informe(eventos) {
    const fallos = new Map();
    for await (const { type, data } of eventos) {
        // Un archivo falla también porque falla lo que tiene dentro: eso ya se cuenta.
        if (type !== "test:fail" || data.details?.error?.failureType === "subtestsFailed") {
            continue;
        }
        const archivo = (data.file ?? data.name).replaceAll("\\", "/").replace(/^.*\/(?=pruebas\/)/, "");
        const causa = data.details?.error?.cause ?? data.details?.error;
        const texto = `✖ ${data.name}\n${causa?.message ?? causa}\n${(causa?.stack ?? "").split("\n").filter((linea) => /^\s+at .*(pruebas|src)[\\/]/.test(linea)).slice(0, 3).join("\n")}`;
        fallos.set(archivo, [...(fallos.get(archivo) ?? []), texto.slice(0, 900)]);
    }
    if (fallos.size > 0) {
        yield `::error title=Archivos que fallan::${[...fallos.keys()].join("%0A")}\n`;
    }
    for (const [archivo, textos] of fallos) {
        const todo = textos.join("\n\n").replace(/\x1b\[[0-9;]*m/g, "").slice(0, TOPE);
        const escapado = todo.replaceAll("%", "%25").replaceAll("\r", "").replaceAll("\n", "%0A");
        yield `::error file=${archivo},title=${textos.length} en ${archivo}::${escapado}\n`;
    }
}
