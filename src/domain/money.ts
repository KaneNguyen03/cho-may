export const mostVnd = 2_147_483_647

/** Money is whole đồng: an integer, never negative, no larger than the database's integer column holds. Anything else is refused. */
export function dong(amount: number) {
  if (!Number.isInteger(amount) || amount < 0 || amount > mostVnd) throw new RangeError(`not an amount in whole đồng: ${amount}`)
  return amount
}

/** The one place money is divided: amount × numerator ÷ denominator, rounded down to whole đồng, with what the rounding left over. */
export function portion(amount: number, numerator: number, denominator: number) {
  const exact = BigInt(dong(amount)) * BigInt(dong(numerator))
  const parts = BigInt(dong(denominator))
  return { whole: dong(Number(exact / parts)), remainder: Number(exact % parts) }
}
