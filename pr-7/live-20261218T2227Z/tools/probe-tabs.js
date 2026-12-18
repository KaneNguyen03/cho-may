(async () => {
  const list = document.querySelector('nav[aria-label="Đơn hàng theo trạng thái"] ul')
  const fade = 64
  const results = []
  for (const link of list.querySelectorAll('a')) {
    link.focus()
    await new Promise((done) => setTimeout(done, 700))
    const box = link.getBoundingClientRect(), frame = list.getBoundingClientRect()
    results.push({ tab: link.textContent, right: Math.round(box.right), clearOfFadeUpTo: Math.round(frame.right - fade), underFade: box.right > frame.right - fade + 0.5, scrollLeft: Math.round(list.scrollLeft) })
  }
  return results
})()
