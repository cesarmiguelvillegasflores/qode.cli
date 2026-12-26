// Archivos que suelen guardar claves o contraseñas. Se reconocen por el nombre:
// es orientativo, y ante la duda es preferible preguntar de más.

const NAMES = [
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

const FOLDERS = /(^|\/)(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.config\/gcloud)(\/|$)/;
const PATHS = /(^|\/)(\.docker\/config\.json|\.config\/gh\/hosts\.yml)$|^\/proc\/.*\/environ$/;

export function isSensitive(path: string) {
    const normalizedOne = path.replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase();
    const name = normalizedOne.slice(normalizedOne.lastIndexOf("/") + 1);
    return (
        NAMES.some((pattern) => pattern.test(name)) ||
        FOLDERS.test(normalizedOne) ||
        PATHS.test(normalizedOne)
    );
}

// Si un comando o un filtro de archivos nombra alguno: «cat .env»,
// «git show HEAD:.env», «.env*».
export function namesSensitive(text: string) {
    return text
        .replace(/["'\\]/g, "")
        .split(/[\s`=:;,|&<>(){}]+/)
        .map((chunk) => chunk.replace(/[*?[\]!]/g, ""))
        // Así se leen las variables de entorno en el código: no son archivos.
        .filter((chunk) => !/(^|\.)(process|meta)\.env$/.test(chunk))
        .some(isSensitive);
}

// Las líneas de grep son «ruta:12: texto» o, las de contexto, «ruta-12- texto».
const GREP_LINE = /^(.*?)(?::\d+: |-\d+- )/;

// Buscar en una carpeta también lee los archivos con claves que haya en ella:
// quita sus líneas y dice de cuáles eran. Devuelve undefined si no hay ninguna.
export function hideSensitive(
    output: string,
): { text: string; files: string[] } | undefined {
    const files = new Set<string>();
    const visibleOnes = output.split("\n").filter((line) => {
        const path = GREP_LINE.exec(line)?.[1];
        if (path === undefined || !isSensitive(path)) {
            return true;
        }
        files.add(path);
        return false;
    });
    return files.size > 0
        ? { text: visibleOnes.join("\n").trim(), files: [...files] }
        : undefined;
}
