const UA = 'generic-photo-search/1.0'
const api = 'https://commons.wikimedia.org/w/api.php'
const found = new Map()
async function query(params) {
  const url = `${api}?${new URLSearchParams({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'extmetadata|size|url', iiextmetadatafilter: 'LicenseShortName|Artist|AttributionRequired|Restrictions|ImageDescription', ...params })}`
  await new Promise((wait) => setTimeout(wait, 4000))
  const response = await fetch(url, { headers: { 'user-agent': UA } })
  const text = await response.text()
  if (!text.startsWith('{')) { console.log(`skipped (${response.status}): ${params.gcmtitle ?? params.gsrsearch}`); return }
  const data = JSON.parse(text)
  for (const page of Object.values(data.query?.pages ?? {})) {
    const info = page.imageinfo?.[0]
    if (!info) continue
    const meta = info.extmetadata ?? {}
    found.set(page.title, { title: page.title, licence: meta.LicenseShortName?.value ?? '?', artist: String(meta.Artist?.value ?? '').replace(/<[^>]*>/g, '').slice(0, 40), w: info.width, h: info.height, url: info.url, description: String(meta.ImageDescription?.value ?? '').replace(/<[^>]*>/g, '').slice(0, 90) })
  }
}
for (const cat of ['Category:Phin (coffee maker)', 'Category:Ca phe sua nong', 'Category:Ca phe sua da', 'Category:Coffee in Vietnam', 'Category:Vietnamese coffee'])
  await query({ generator: 'categorymembers', gcmtitle: cat, gcmtype: 'file', gcmlimit: '200' })
for (const search of ['phin coffee', 'Vietnamese coffee filter', 'cà phê phin', 'Vietnamese drip coffee', 'vietnamese coffee unsplash', 'ca phe phin'])
  await query({ generator: 'search', gsrsearch: search, gsrnamespace: '6', gsrlimit: '50' })
const free = [...found.values()].filter((f) => /cc0|public domain|pd/i.test(f.licence) && Math.min(f.w, f.h) >= 600)
console.log(`${found.size} files seen, ${free.length} are CC0 or public domain and at least 600 px`)
for (const f of free) console.log(`${f.licence} | ${f.w}x${f.h} | ${f.title} | ${f.artist} | ${f.description}`)
const tally = {}
for (const f of found.values()) tally[f.licence] = (tally[f.licence] ?? 0) + 1
console.log(JSON.stringify(tally))
