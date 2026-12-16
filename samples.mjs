export const MAX_TIME = 253402300799;

export function timestamp(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= MAX_TIME;
}

export function validate(row, index) {
  const {time, ph, ec, temp} = row ?? {};
  if (!timestamp(time) || ![ph, ec, temp].every(Number.isFinite) ||
      ph < 0 || ph > 14 || ec < 0) {
    throw new TypeError('Invalid sample at index ' + index);
  }
  return {time, ph, ec, temp};
}
