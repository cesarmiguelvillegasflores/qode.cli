// Silueta de qode-pet.ase, sin márgenes: # es cuerpo u ojos y . es fondo o cara.
export const SPRITE = [
    "......####............####..",
    "......####............####..",
    "......######..........####..",
    "......######..........####..",
    "....########################",
    "....########################",
    "....#######..............###",
    "....#######..............###",
    "....######................##",
    "....######................##",
    "....######..##........##..##",
    "....######...##.......##..##",
    "....######....##......##..##",
    "....######...##.......##..##",
    "....######..##............##",
    "##..######................##",
    "##..######................##",
    "###########..............###",
    "###########..............###",
    "..##########################",
    "..##########################",
    "....######################..",
    "....######################..",
    "..........####......####....",
    "..........####......####....",
];

// La mascota a la mitad de tamaño del sprite, ajustada a mano para conservar
// los ojos: no debe retocarse a ojo. pruebas/comun/pet.test.ts la compara con el sprite.
export const PET = [
    "   ██▄     ██ ",
    "  ███▛▀▀▀▀▀▀▜█",
    "  ███ ▄    ▄ █",
    "  ███ ▄▀   ▀ █",
    "█▄███▖      ▗█",
    " ▀███████████▀",
    "     ▀▀   ▀▀  ",
];

export const ANCHO_PET = 14;

// null junto al chat: el sprite a la mitad, con un punto por cada dos píxeles, en
// caracteres de 2 × 4 puntos cuadrados. Primero en octantes (Unicode 16), que
// son macizos; para las terminales que no los dibujan, en braille.
// pruebas/comun/pet.test.ts los compara con el sprite.
export const PET_MINI = [
    " ▟𜷤𜴧𜴧𜴱▙",
    " █▌𜵕 🯧▐",
    "𜴤█𜷤▄▄▄𜵯",
    "  𜺫𜺨 🮂 ",
];
export const PET_MINI_BRAILLE = [
    " ⣼⣷⠤⠤⠼⣧",
    " ⣿⡇⡢ ⠰⢸",
    "⠳⣿⣷⣤⣤⣤⡾",
    "  ⠈⠁ ⠉ ",
];

export const ANCHO_MINI = 7;
