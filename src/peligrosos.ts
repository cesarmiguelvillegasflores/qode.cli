// Detección orientativa: ante la duda es preferible preguntar de más. No puede
// reconocer un comando oculto en un script, una variable o texto codificado.
const PATRONES = [
    /\b(sudo|doas)\b/,
    // rm recursivo, con o sin -f: sin terminal, rm tampoco pide confirmación.
    /\brm\b[^]*?(?<![\w-])(-[a-z]*r|--r)/i,
    // git push forzado: --force, --force-with-lease, -f o +rama.
    /\bgit\b[^]*?\bpush\b[^]*?(?<![\w-])(--for|-[a-z]*f|\+\S)/i,
];

export function esPeligroso(comando: string) {
    // Quita continuaciones de línea, comillas y barras: "rm", \rm o r''m son rm.
    const normalizado = comando.replace(/\\\n/g, "").replace(/["'\\]/g, "");
    return PATRONES.some((patron) => patron.test(normalizado));
}
