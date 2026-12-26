export type Sent = { upload?: string; src?: string; srcSet?: string; refused?: string }

const longest = 1_600

async function drawnSmaller(file: Blob) {
  const picture = await createImageBitmap(file)
  const scale = Math.min(1, longest / Math.max(picture.width, picture.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(picture.width * scale))
  canvas.height = Math.max(1, Math.round(picture.height * scale))
  const drawing = canvas.getContext('2d')
  if (!drawing) throw new Error('this browser draws no picture')
  drawing.fillStyle = '#fff'
  drawing.fillRect(0, 0, canvas.width, canvas.height)
  drawing.drawImage(picture, 0, 0, canvas.width, canvas.height)
  picture.close()
  return new Promise<Blob>((resolve, reject) => canvas.toBlob((made) => (made ? resolve(made) : reject(new Error('no picture was made'))), 'image/jpeg', 0.85))
}

/**
 * Sends one photograph a seller chose from their device and hands back the server's answer. The browser first draws it again as a JPEG no longer than 1.600 px,
 * because a Vercel function takes at most 4.5 MB in a request: https://vercel.com/docs/functions/limitations#request-body-size
 * Only the drawn picture is sent, as bytes with no name, so neither the file's name nor anything else it carried leaves the device.
 * A file the browser cannot read as a picture is not sent. The server trusts none of this and checks the bytes it gets.
 */
export async function sendPhoto(file: Blob): Promise<Sent> {
  let body: Blob
  try {
    body = await drawnSmaller(file)
  } catch {
    return { refused: 'type' }
  }
  try {
    const response = await fetch('/api/upload', { method: 'POST', body, headers: { 'Content-Type': 'application/octet-stream' } })
    if (response.status === 413) return { refused: 'large' }
    const answer: Sent = await response.json()
    return answer.upload || answer.refused ? answer : { refused: 'unavailable' }
  } catch {
    return { refused: 'unavailable' }
  }
}
