// Files that usually hold secrets or passwords. They are recognized by name: it is a guide, and
// when in doubt it is better to ask too much.

const NAMES = [
    // .env, .env.local, prod.env and .envrc; not .env.example.
    /^\.env(?!.*\.(example|sample|template|dist|defaults?)$)(\..+|rc)?$/,
    /.\.env$/,
    /\.(pem|key|p12|pfx|jks|keystore|kdbx|ppk)$/,
    /^id_(rsa|dsa|ecdsa|ed25519)(_sk)?$/,
    /^(\.npmrc|\.netrc|_netrc|\.pgpass|\.pypirc|\.htpasswd|\.git-credentials)$/,
    /^(auth|credentials|service-account.*)\.json$/,
    /^credentials(\.toml)?$/,
    /^secrets?\.(json|ya?ml|toml)$/,
    // pi's MCP sign-ins.
    /^mcp-auth\.json$/,
];

// qode-keys holds the keys pasted for MCP servers (addons/keys.ts).
const FOLDERS = /(^|\/)(\.ssh|\.gnupg|\.aws|\.azure|\.kube|\.config\/gcloud|qode-keys)(\/|$)/;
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

// Whether a command or a file filter names one: "cat .env", "git show HEAD:.env", ".env*".
export function namesSensitive(text: string) {
    return text
        .replace(/["'\\]/g, "")
        .split(/[\s`=:;,|&<>(){}]+/)
        .map((chunk) => chunk.replace(/[*?[\]!]/g, ""))
        // That is how environment variables are read in code: they are not files.
        .filter((chunk) => !/(^|\.)(process|meta)\.env$/.test(chunk))
        .some(isSensitive);
}

// grep's lines are "path:12: text" or, context ones, "path-12- text".
const GREP_LINE = /^(.*?)(?::\d+: |-\d+- )/;

// Searching a folder also reads the files with secrets in it: removes their lines and says
// which they were from. Returns undefined if there is none.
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
