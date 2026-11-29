export const TEXT_ENCODER = new TextEncoder();
export const TEXT_DECODER = new TextDecoder();
const toByte = (character: string) => TEXT_ENCODER.encode(character)[0]!;
const CHARACTER_BYTE = {
  SPACE: toByte(" "),
  NEWLINE: toByte("\n"),
  RETURN: toByte("\r"),
  TAB: toByte("\t"),
  MINUS: toByte("-"),
  ZERO: toByte("0"),
  NINE: toByte("9"),
} as const;
const SKIPPED_CHARACTERS = [
  CHARACTER_BYTE.SPACE,
  CHARACTER_BYTE.NEWLINE,
  CHARACTER_BYTE.RETURN,
  CHARACTER_BYTE.TAB,
];
export const END_OF_INPUT = 0;

const BYTE_VALUE_COUNT = 256;
// % keeps the sign in JS (-1 % 256 === -1)
// so add 256 and take it again.
export const wrapByte = (value: number) =>
  ((value % BYTE_VALUE_COUNT) + BYTE_VALUE_COUNT) % BYTE_VALUE_COUNT;

type ReadOut = { byte: number; nextIndex: number };

export function readChar(
  input: Uint8Array<ArrayBuffer>,
  index: number,
): ReadOut {
  const byte = input[index];
  if (byte === undefined) {
    return { byte: END_OF_INPUT, nextIndex: index };
  }
  return { byte, nextIndex: index + 1 };
}

function isSkipped(byte: number | undefined) {
  return byte !== undefined && SKIPPED_CHARACTERS.includes(byte);
}
function isDigit(byte: number | undefined): byte is number {
  return (
    byte !== undefined &&
    CHARACTER_BYTE.ZERO <= byte &&
    byte <= CHARACTER_BYTE.NINE
  );
}
export function readInt(
  input: Uint8Array<ArrayBuffer>,
  index: number,
): ReadOut {
  while (isSkipped(input[index])) {
    index++;
  }
  if (input[index] === undefined) {
    return { byte: END_OF_INPUT, nextIndex: index };
  }

  const isNegative = input[index] === CHARACTER_BYTE.MINUS;
  if (isNegative) {
    index++;
  }

  const digitsStart = index;
  let byte = 0;
  while (isDigit(input[index])) {
    byte = wrapByte(byte * 10 + input[index]! - CHARACTER_BYTE.ZERO);
    index++;
  }
  if (index === digitsStart) {
    throw new Error("Read expected a number");
  }

  return { byte: isNegative ? wrapByte(-byte) : byte, nextIndex: index };
}
