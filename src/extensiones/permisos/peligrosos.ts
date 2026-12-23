// Detección orientativa: ante la duda es preferible preguntar de más. No puede
// reconocer un comando oculto en un script, una variable o texto codificado.

// git con sus opciones globales, para no confundir "git -C ruta clean" con
// "git commit -m clean" ni con "git status && npm run clean".
const GIT = String.raw`\bgit(?:\s+-\S+(?:\s+[^\s-]\S*)?)*\s+`;

const PATRONES = [
    /\b(sudo|doas)\b/,
    // rm recursivo, con o sin -f: sin terminal, rm tampoco pide confirmación.
    /\brm\b[^]*?(?<![\w-])(-[a-z]*r|--r)/i,
    // git push forzado: --force, --force-with-lease, -f o +rama.
    /\bgit\b[^]*?\bpush\b[^]*?(?<![\w-])(--for|-[a-z]*f|\+\S)/i,
    // git push que borra ramas remotas: --mirror, --delete, --prune, -d o :rama.
    // Git acepta las opciones largas abreviadas.
    new RegExp(GIT + String.raw`push\b[^]*?\s(--mi|--de|--pru|-[a-z]*d|:\S)`),
    new RegExp(GIT + String.raw`reset\b[^]*?\s--h(a(rd?)?)?(?![\w-])`),
    new RegExp(GIT + String.raw`clean\b`),
    /\bfind\b[^]*?\s-(delete\b|exec(dir)?\b[^]*?\brm\b)/,
];

export function esPeligroso(comando: string) {
    const unido = comando.replace(/\\\n/g, "");
    // Una ruta con espacios entre comillas es un solo argumento, pero
    // bash -c "git clean" es un comando: se prueban las dos lecturas.
    const agrupado = unido.replace(/"[^"]*"|'[^']*'|\\\s/g, (texto) =>
        texto.replace(/\s/g, "_"),
    );
    return [unido, agrupado].some((lectura) => {
        // Quita comillas y barras: "rm", \rm o r''m son rm.
        const normalizado = lectura.replace(/["'\\]/g, "");
        return PATRONES.some((patron) => patron.test(normalizado));
    });
}
