import { existsSync, readFileSync } from "node:fs";

// Los comandos salen de la documentación de lazygit.
export const ENLACE = "https://github.com/jesseduffield/lazygit#installation";

// El que recomienda. Sirve en cualquier Linux y macOS, y no pide contraseña.
const OFICIAL = "curl -fsSL https://raw.githubusercontent.com/jesseduffield/lazygit/HEAD/install.sh | sh";

// Las distribuciones que lo tienen al día en sus repositorios.
const DISTRIBUCIONES: Record<string, string> = {
    arch: "sudo pacman -S lazygit",
    fedora: "sudo dnf install lazygit",
    void: "sudo xbps-install -S lazygit",
    solus: "sudo eopkg install lazygit",
};

export interface Sistema {
    plataforma: NodeJS.Platform;
    // El contenido de /etc/os-release.
    distribucion?: string | undefined;
    homebrew?: boolean;
}

/** El comando para instalar lazygit en ese sistema. */
export function ordenPara({ plataforma, distribucion = "", homebrew = false }: Sistema) {
    switch (plataforma) {
        case "win32":
            return "winget install -e --id=JesseDuffield.lazygit";
        case "darwin":
            return homebrew ? "brew install lazygit" : OFICIAL;
        case "freebsd":
            return "pkg install lazygit";
        case "android":
            return "apt install lazygit";
        case "linux": {
            const id = campo(distribucion, "ID")[0] ?? "";
            // Las derivadas de Arch usan sus repositorios; las de Fedora, como RHEL, no lo tienen.
            const base = campo(distribucion, "ID_LIKE").includes("arch") ? "arch" : id;
            return DISTRIBUCIONES[base] ?? OFICIAL;
        }
        default:
            return OFICIAL;
    }
}

function campo(distribucion: string, nombre: string) {
    const valor = new RegExp(`^${nombre}=(.*)$`, "m").exec(distribucion)?.[1] ?? "";
    return valor.replace(/["']/g, "").trim().split(/\s+/).filter(Boolean);
}

export function esteSistema(): Sistema {
    return {
        plataforma: process.platform,
        distribucion: process.platform === "linux" ? leerDistribucion() : undefined,
        homebrew: ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"].some((ruta) => existsSync(ruta)),
    };
}

function leerDistribucion() {
    try {
        return readFileSync("/etc/os-release", "utf8");
    } catch {
        return undefined;
    }
}
