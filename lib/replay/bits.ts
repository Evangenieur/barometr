/** Numbers of any size written one after the other, small ones in few bits, as text that fits in an address */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

export class BitWriter {
  private text = '';
  private held = 0;
  private count = 0;

  bits(value: number, size: number): void {
    for (let i = size - 1; i >= 0; i--) {
      this.held = (this.held << 1) | (Math.floor(value / 2 ** i) & 1);
      if (++this.count === 6) {
        this.text += ALPHABET[this.held];
        this.held = this.count = 0;
      }
    }
  }
  flag(value: boolean): void { this.bits(value ? 1 : 0, 1); }

  /** Exponential-Golomb code: about k bits up to 2^k, two more each time the number doubles */
  natural(value: number, k: number): void {
    const shifted = Math.round(value) + 2 ** k;
    const size = Math.floor(Math.log2(shifted)) + 1;
    this.bits(0, size - 1 - k);
    this.bits(shifted, size);
  }
  signed(value: number, k: number): void {
    this.natural(value > 0 ? value * 2 - 1 : -value * 2, k);
  }

  /** The first letter checks the others: a link cut short is not replayed */
  toString(): string {
    const body = this.text + (this.count > 0 ? ALPHABET[this.held << (6 - this.count)] : '');
    return checkOf(body) + body;
  }
}

function checkOf(body: string): string {
  let sum = 1;
  for (const letter of body) sum = (sum * 33 + letter.charCodeAt(0)) % 65521;
  return ALPHABET[sum % 64]!;
}

/** Throws on a text it did not write */
export class BitReader {
  private at = 0;
  private body: string;

  constructor(text: string) {
    this.body = text.slice(1);
    if (!/^[\w-]+$/.test(this.body) || checkOf(this.body) !== text[0]) throw new Error('Not a replay');
  }

  bits(size: number): number {
    let value = 0;
    for (let i = 0; i < size; i++) {
      const letter = this.body[Math.floor(this.at / 6)];
      if (letter === undefined) throw new Error('Replay cut short');
      value = value * 2 + ((ALPHABET.indexOf(letter) >> (5 - (this.at % 6))) & 1);
      this.at++;
    }
    return value;
  }
  flag(): boolean { return this.bits(1) === 1; }

  natural(k: number): number {
    let zeros = 0;
    while (this.bits(1) === 0) if (++zeros > 40) throw new Error('Not a number');
    const size = zeros + k;
    return 2 ** size + this.bits(size) - 2 ** k;
  }
  signed(k: number): number {
    const value = this.natural(k);
    return value % 2 === 1 ? (value + 1) / 2 : value === 0 ? 0 : -value / 2;
  }
}
