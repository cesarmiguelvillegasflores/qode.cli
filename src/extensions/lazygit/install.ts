import { existsSync, readFileSync } from "node:fs";

// The commands come from lazygit's documentation.
export const LINK = "https://github.com/jesseduffield/lazygit#installation";

// The one it recommends. It works on any Linux and macOS, and asks for no password.
const OFFICIAL = "curl -fsSL https://raw.githubusercontent.com/jesseduffield/lazygit/HEAD/install.sh | sh";

// The distributions that keep it up to date in their repositories.
const DISTROS: Record<string, string> = {
    arch: "sudo pacman -S lazygit",
    fedora: "sudo dnf install lazygit",
    void: "sudo xbps-install -S lazygit",
    solus: "sudo eopkg install lazygit",
};

export interface System {
    platform: NodeJS.Platform;
    // The content of /etc/os-release.
    osRelease?: string | undefined;
    homebrew?: boolean;
}

/** The command to install lazygit on that system. */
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
            // Arch derivatives use its repositories; Fedora's, like RHEL, do not have it.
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
