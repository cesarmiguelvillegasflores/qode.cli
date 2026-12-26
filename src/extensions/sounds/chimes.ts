// qode's two sounds, computed instead of shipped as files: two notes that rise for a question
// and two that fall when it finishes.

export type Chime = "ask" | "done";

const NOTES: Record<Chime, readonly number[]> = { ask: [659.25, 987.77], done: [783.99, 523.25] };
const RATE = 22050;
const SECONDS = 0.14;
const VOLUME = 0.25;
const HEADER = 44;

/** A WAV file: mono, 16 bits. */
export function wav(chime: Chime): Buffer {
    const notes = NOTES[chime];
    const length = Math.round(RATE * SECONDS);
    const data = Buffer.alloc(HEADER + notes.length * length * 2);
    data.write("RIFF", 0);
    data.writeUInt32LE(data.length - 8, 4);
    data.write("WAVEfmt ", 8);
    // The size of this block, PCM, one channel, its rate, bytes a second and a sample, bits.
    data.writeUInt32LE(16, 16);
    data.writeUInt16LE(1, 20);
    data.writeUInt16LE(1, 22);
    data.writeUInt32LE(RATE, 24);
    data.writeUInt32LE(RATE * 2, 28);
    data.writeUInt16LE(2, 32);
    data.writeUInt16LE(16, 34);
    data.write("data", 36);
    data.writeUInt32LE(data.length - HEADER, 40);
    notes.forEach((note, n) => {
        for (let i = 0; i < length; i++) {
            // It comes in quickly and fades, so that it does not click.
            const envelope = Math.min(1, i / (RATE * 0.005)) * Math.exp((-4 * i) / length) * (1 - i / length);
            const sample = Math.sin((2 * Math.PI * note * i) / RATE) * envelope * VOLUME;
            data.writeInt16LE(Math.round(sample * 0x7fff), HEADER + (n * length + i) * 2);
        }
    });
    return data;
}
