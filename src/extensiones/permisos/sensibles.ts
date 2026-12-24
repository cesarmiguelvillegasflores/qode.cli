// Archivos que suelen guardar claves o contraseñas. Se reconocen por el nombre:
// es orientativo, y ante la duda es preferible preguntar de más.

const NOMBRES = [
    // .env, .env.local, prod.env y .envrc; no .env.example.
    /^\.env(?!.*\.(example|sample|template|dist|defaults?)$)(\..+|rc)?$/,
    /.\.env$/,
    /\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk)$/,
    /^id_(rsa|dsa|ecdsa|ed25519)(_sk)?$/,
    /^(\.npmrc|\.netrc|_netrc|\.pgpass|\.pypirc|\.htpasswd|\.git-credentials)$/,
    /^(auth|credentials|service-account.*)\.json$/,
    /^credentials(\.toml)?$/,
    /^secrets?\.(json|ya?ml|toml)$/,
];

const CARPETAS = /(^|\/)(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.config\/gcloud)(\/|$)/;
const RUTAS = /(^|\/)(\.docker\/config\.json|\.config\/gh\/hosts\.yml)$|^\/proc\/.*\/environ$/;

export function esSensible(ruta: string) {
    const normalizada = ruta.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
    const nombre = normalizada.slice(normalizada.lastIndexOf("/") + 1);
    return (
        NOMBRES.some((patron) => patron.test(nombre)) ||
        CARPETAS.test(normalizada) ||
        RUTAS.test(normalizada)
    );
}

// Si un comando o un filtro de archivos nombra alguno: «cat .env»,
// «git show HEAD:.env», «.env*».
export function nombraSensible(texto: string) {
    return texto
        .replace(/["'\\]/g, "")
        .split(/[\s`=:;,|&<>(){}]+/)
        .map((trozo) => trozo.replace(/[*?[\]!]/g, ""))
        // Así se leen las variables de entorno en el código: no son archivos.
        .filter((trozo) => !/(^|\.)(process|meta)\.env$/.test(trozo))
        .some(esSensible);
}

// Las líneas de grep son «ruta:12: texto» o, las de contexto, «ruta-12- texto».
const LINEA_DE_GREP = /^(.*?)(?::\d+: |-\d+- )/;

// Buscar en una carpeta también lee los archivos con claves que haya en ella:
// quita sus líneas y dice de cuáles eran. Devuelve undefined si no hay ninguna.
export function ocultarSensibles(
    salida: string,
): { texto: string; archivos: string[] } | undefined {
    const archivos = new Set<string>();
    const visibles = salida.split("\n").filter((linea) => {
        const ruta = LINEA_DE_GREP.exec(linea)?.[1];
        if (ruta === undefined || !esSensible(ruta)) {
            return true;
        }
        archivos.add(ruta);
        return false;
    });
    return archivos.size > 0
        ? { texto: visibles.join("\n").trim(), archivos: [...archivos] }
        : undefined;
}
