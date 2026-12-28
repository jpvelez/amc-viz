// Run on any rottentomatoes.com page. Then, on each /search?search=<title> page: await eval(sessionStorage.readScores)
// Prints the top four movies, exact titles first: title|year|score|POSITIVE or NEGATIVE|certified|page|cast
async function readScores() {
  let rows = []
  for (let i = 0; i < 20 && !rows.length; i++) {
    rows = [...document.querySelectorAll('search-page-media-row')].filter((r) => r.querySelector('a[href*="/m/"]'))
    if (!rows.length) await new Promise((r) => setTimeout(r, 300))
  }
  const want = new URLSearchParams(location.search).get('search')
  const plain = (text) => text.toLowerCase().replace(/[^a-z0-9]/g, '')
  const title = (r) => r.querySelectorAll('a')[1].textContent.trim()
  const get = (r, name) => r.getAttribute(name) || '-'
  rows.sort((a, b) => (plain(title(b)) === plain(want)) - (plain(title(a)) === plain(want)))
  const line = (r) => [title(r), get(r, 'release-year'), get(r, 'tomatometer-score'), get(r, 'tomatometer-sentiment'), get(r, 'tomatometer-is-certified'), r.querySelector('a').pathname, get(r, 'cast')].join('|')
  return [`? ${want} (${document.title})`, ...rows.slice(0, 4).map(line)]
}
sessionStorage.readScores = `(${readScores})()`
