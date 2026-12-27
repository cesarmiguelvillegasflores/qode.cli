// Characters of 2 × 4 square dots. `dots` carries one bit per filled dot: left to right and top
// to bottom, the first is bit 0.
export type Stroke = (dots: number) => string;

// Octants (Unicode 16) go consecutively from U+1CD00, in the order of their bits, skipping
// those that already existed under another code.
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

// The bit of each dot in braille, which counts them by columns.
const BRAILLE_BITS = [0x01, 0x08, 0x02, 0x10, 0x04, 0x20, 0x40, 0x80];

export const braille: Stroke = (dots) =>
    dots === 0
        ? " "
        : String.fromCodePoint(
              BRAILLE_BITS.reduce((code, bit, i) => code + (dots & (1 << i) ? bit : 0), 0x2800),
          );

// A dot map into lines of text, shifted within the first cell: up to 1 dot to the right and up
// to 3 down.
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
