import { existsSync, readFileSync } from "node:fs";

// Los comandos salen de la documentación de lazygit.
export const LINK = "https://github.com/jesseduffield/lazygit#installation";

// El que recomienda. Sirve en cualquier Linux y macOS, y no pide contraseña.
const OFFICIAL = "curl -fsSL https://raw.githubusercontent.com/jesseduffield/lazygit/HEAD/install.sh | sh";

// Las distribuciones que lo tienen al día en sus repositorios.
const DISTROS: Record<string, string> = {
    arch: "sudo pacman -S lazygit",
    fedora: "sudo dnf install lazygit",
    void: "sudo xbps-install -S lazygit",
    solus: "sudo eopkg install lazygit",
};

export interface System {
    platform: NodeJS.Platform;
    // El contenido de /etc/os-release.
    osRelease?: string | undefined;
    homebrew?: boolean;
}

/** El comando para instalar lazygit en ese sistema. */
export function commandFor({ platform, osRelease = "", homebrew = false }: System) {
    switch (platform) {
        case "win32":
            return "winget install -e --id=JesseDuffield.lazygit";
        case "darwin":
            return homebrew ? "brew install lazygit" : OFFICIAL;
        case "freebsd":
            return "pkg install lazygit";
        case "android":
            return "apt install lazygit";
        case "linux": {
            const id = field(osRelease, "ID")[0] ?? "";
            // Las derivadas de Arch usan sus repositorios; las de Fedora, como RHEL, no lo tienen.
            const base = field(osRelease, "ID_LIKE").includes("arch") ? "arch" : id;
            return DISTROS[base] ?? OFFICIAL;
        }
        default:
            return OFFICIAL;
    }
}

function field(osRelease: string, name: string) {
    const value = new RegExp(`^${name}=(.*)$`, "m").exec(osRelease)?.[1] ?? "";
    return value.replace(/["']/g, "").trim().split(/\s+/).filter(Boolean);
}

export function thisSystem(): System {
    return {
        platform: process.platform,
        osRelease: process.platform === "linux" ? readOsRelease() : undefined,
        homebrew: ["/opt/homebrew/bin/brew", "/usr/local/bin/brew"].some((path) => existsSync(path)),
    };
}

function readOsRelease() {
    try {
        return readFileSync("/etc/os-release", "utf8");
    } catch {
        return undefined;
    }
}
