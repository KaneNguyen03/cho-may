const day = 86_400
const vietnamAheadOfUtc = 7 * 3_600

export function secondsToVietnamMidnight(epochMilliseconds: number) {
  const secondOfVietnamDay = (Math.floor(epochMilliseconds / 1000) + vietnamAheadOfUtc) % day
  return (day - secondOfVietnamDay) % day
}

export function hoursMinutesSeconds(totalSeconds: number) {
  return {
    hours: Math.floor(totalSeconds / 3_600),
    minutes: Math.floor(totalSeconds / 60) % 60,
    seconds: totalSeconds % 60,
  }
}
