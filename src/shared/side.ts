// While null is teaching a lesson, the centered panels (the command menu, the shortcuts one and
// pi's) move to the right to leave room for it on their left. The help sets it and the others
// read it when opening their panel, like the language.

let reservation = 0;

// Columns null needs to the left of the panels; 0 for none.
export function reserveLeft(columnCount: number) {
    reservation = Math.max(0, columnCount);
}

// For a full-screen view, which cannot be moved.
export function reservedColumns() {
    return reservation;
}

// The `offsetX` of a centered panel `width` columns wide: the least needed to leave the reserve
// on its left, without going off the right.
export function scrollX(width: number, columnCount: number) {
    const left = Math.floor((columnCount - width) / 2);
    if (reservation === 0 || left >= reservation) {
        return 0;
    }
    return Math.max(0, Math.min(reservation - left, columnCount - width - left));
}
