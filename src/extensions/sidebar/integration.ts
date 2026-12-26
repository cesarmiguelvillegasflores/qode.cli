// Un servidor MCP o un plugin, y si está disponible.
export interface Integracion {
    nombre: string;
    estado: "lista" | "conectando" | "caida";
}
