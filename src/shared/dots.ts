// Caracteres de 2 × 4 puntos cuadrados. `puntos` lleva un bit por punto lleno:
// de izquierda a derecha y de arriba abajo, el primero es el bit 0.
export type Stroke = (dots: number) => string;

// Los octantes (Unicode 16) van seguidos desde U+1CD00, en el orden de sus
// bits, saltando los que ya existían con otro código.
const FIRST_OCTANT = 0x1cd00;
const ALREADY_EXISTED: Record<number, string> = {
    0b00000000: " ",
    0b00000001: "\u{1CEA8}",
    0b00000010: "\u{1CEAB}",
    0b00000011: "\u{1FB82}",
    0b00000101: "▘",
    0b00001010: "▝",
    0b00001111: "▀",
    0b00010100: "\u{1FBE6}",
    0b00101000: "\u{1FBE7}",
    0b00111111: "\u{1FB85}",
    0b01000000: "\u{1CEA3}",
    0b01010000: "▖",
    0b01010101: "▌",
    0b01011010: "▞",
    0b01011111: "▛",
    0b10000000: "\u{1CEA0}",
    0b10100000: "▗",
    0b10100101: "▚",
    0b10101010: "▐",
    0b10101111: "▜",
    0b11000000: "▂",
    0b11110000: "▄",
    0b11110101: "▙",
    0b11111010: "▟",
    0b11111100: "▆",
    0b11111111: "█",
};

const OCTANTS: string[] = [];
for (let dots = 0, code = FIRST_OCTANT; dots < 256; dots++) {
    OCTANTS.push(ALREADY_EXISTED[dots] ?? String.fromCodePoint(code++));
}

export const octant: Stroke = (dots) => OCTANTS[dots]!;

// El bit de cada punto en braille, que los cuenta por columnas.
const BRAILLE_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

export const braille: Stroke = (dots) =>
    dots === 0
        ? " "
        : String.fromCodePoint(
              BRAILLE_BITS.reduce((code, bit, i) => code + (dots & (1 << i) ? bit : 0), 0x2800),
          );

// Un mapa de puntos en líneas de texto, corrido dentro de la primera celda:
// hasta 1 punto a la derecha y hasta 3 abajo.
export function drawDots(dots: readonly boolean[][], stroke: Stroke, right = 0, down = 0): string[] {
    const width = dots[0]?.length ?? 0;
    return Array.from({ length: Math.ceil((down + dots.length) / 4) }, (_, row) =>
        Array.from({ length: Math.ceil((right + width) / 2) }, (_, col) => {
            let bits = 0;
            for (let i = 0; i < 8; i++) {
                const y = row * 4 + (i >> 1) - down;
                const x = col * 2 + (i & 1) - right;
                bits |= dots[y]?.[x] ? 1 << i : 0;
            }
            return stroke(bits);
        }).join(""),
    );
}
