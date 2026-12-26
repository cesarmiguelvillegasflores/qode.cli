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
    // Descargar y ejecutar lo descargado.
    /\b(curl|wget)\b[^]*?\|\s*(\S*\/)?(env\s+)?((ba|z|da|fi)?sh|python3?|node|perl|ruby)(?![\w.-])/,
    /\b(ba|z|da)?sh\b[^]*?(<\(|\$\()\s*(curl|wget)\b/,
    // Sobrescribir discos o archivos sin vuelta atrás.
    /\bdd\b[^]*?\sof=/,
    /\bmkfs\b/,
    /\bshred\b/,
    /\b(chmod|chown|chgrp)\b[^;&|\n]*?(?<![\w-])(-[a-zA-Z]*R|--recursive)/,
    // Descartar cambios sin confirmar, ramas o lo guardado en el stash.
    new RegExp(GIT + String.raw`checkout\b[^;&|\n]*?\s(--(?=\s|$)|\.(?=\s|$|[;&|])|-f(?![\w-])|--force(?![\w-]))`),
    new RegExp(GIT + String.raw`restore\b`),
    new RegExp(GIT + String.raw`switch\b[^;&|\n]*?\s(-f(?![\w-])|--force(?![\w-])|--di)`),
    new RegExp(GIT + String.raw`branch\b[^;&|\n]*?\s-[a-zA-Z]*D`),
    new RegExp(GIT + String.raw`stash\s+(drop|clear)\b`),
    /\bdocker\b[^;&|\n]*?\s(prune|volume\s+(rm|remove))(?![\w-])/,
    /\b(npm|pnpm|yarn|bun)\b[^;&|\n]*?\spublish(?![\w:-])/,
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
