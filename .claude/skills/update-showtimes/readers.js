// Run this whole file once in the AMC tab at the start of a refresh. It stores the page readers in the tab's
// sessionStorage, which survives moving between AMC pages, so each page only needs a one-line call such as:
//   await eval(sessionStorage.readDay)
// Output is an array of strings under 1,000 characters because the browser tool cuts longer ones off.

// On a theater's showtimes page. Prints "# <theater> <date> n<count>", then one line per movie:
//   movie-id|Title|2 HR 6 MIN|PG13|kind-0(attributes)ID@7:30p ID@10:15p!|...      (! = sold out)
// Title, length and rating only appear the first time a movie comes up in this tab.
async function readDay() {
  const all = (el, selector) => [...el.querySelectorAll(selector)]
  const want = new URLSearchParams(location.search).get('date')
  const slug = location.pathname.split('/')[3]
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  const shown = () => {
    const select = document.querySelector('select[name=date]')
    return select && (select.value || today) // today's option has an empty value
  }
  for (let i = 0; i < 20 && shown() !== want; i++) await new Promise((r) => setTimeout(r, 300))
  if (shown() !== want) return [`PROBLEM: wanted ${want}, page shows ${shown()}, titled "${document.title}"`]
  await new Promise((r) => setTimeout(r, 500))

  const images = JSON.parse(sessionStorage.images || '{}')
  const known = JSON.parse(sessionStorage.known || '{}')
  const rows = all(document, 'main section[aria-label^="Showtimes for"]').map((section) => {
    const image = section.querySelector('header img')
    if (image) images[section.id] = image.src
    const row = [section.id]
    if (!known[section.id]) {
      row.push(section.querySelector('h1').textContent, ...all(section, 'header li').map((li) => li.innerText.trim()))
      known[section.id] = 1
    }
    for (const h3 of all(section, 'h3')) {
      const group = h3.closest('li')
      const attributes = all(group, 'ul[id$=attributes] li')
        .map((li) => li.textContent)
        .filter((a) => !/Reserved|Closed|Audio|Rockers|Recliners|Artisan|Thrills|Infinity|International|A-List|Passes|Multiple/.test(a))
      const times = all(group, 'time').map((time) => {
        const li = time.closest('li')
        // Sold-out showings have no link, only a hidden details box with the ID.
        const id = li.querySelector('a[id]')?.id || li.querySelector('[id$=-details]')?.id.replace('-details', '') || 'none'
        return `${id}@${time.textContent.replace('m', '')}${/Sold Out/.test(li.textContent) ? '!' : ''}`
      })
      row.push(`${h3.id.split(`${slug}-`)[1]}(${attributes.join(',')})${times.join(' ')}`)
    }
    return row.join('|')
  })
  sessionStorage.images = JSON.stringify(images)
  sessionStorage.known = JSON.stringify(known)
  return [`# ${slug} ${want} n${all(document, 'main time').length}`, ...rows].join('\n').match(/[^]{1,950}/g)
}

// On /showtimes/<id>/seats. Remembers the count and returns how many showings are counted so far.
async function readSeats() {
  let seats = []
  for (let i = 0; i < 20 && seats.length <= 20; i++) {
    seats = [...document.querySelectorAll('main input[type=checkbox]')]
    if (seats.length <= 20) await new Promise((r) => setTimeout(r, 300))
  }
  const id = location.pathname.split('/')[2]
  if (seats.length <= 20) return `PROBLEM: no seat map for ${id}, page titled "${document.title}"`
  const counts = JSON.parse(sessionStorage.seats || '{}')
  counts[id] = `${seats.filter((s) => /^Occupied/.test(s.getAttribute('aria-label'))).length}/${seats.length}`
  sessionStorage.seats = JSON.stringify(counts)
  return Object.keys(counts).length
}

// After the last seat page: every count, as "id:taken/total".
function printSeats() {
  const counts = Object.entries(JSON.parse(sessionStorage.seats || '{}'))
  return [`# seats n${counts.length}`, ...counts.map(([id, count]) => `${id}:${count}`)].join('\n').match(/[^]{1,950}/g)
}

// After the last schedule page: each movie's picture. Placeholder pictures are left out.
function printImages() {
  return Object.entries(JSON.parse(sessionStorage.images || '{}')).flatMap(([id, src]) => {
    const path = src.match(/v\d+\/amc-cdn[^?]*/)
    return path ? [`${id} ${path[0]}`] : []
  })
}

// On /movies/<id>. Remembers what the movie is about and returns how many movies are read so far.
// The score is missing on the custom pages AMC makes for big releases, and for events.
async function readMovie() {
  const about = () => [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).find((d) => d['@type'] === 'Movie')
  for (let i = 0; i < 20 && !(location.pathname.startsWith('/movies/') && about()); i++) await new Promise((r) => setTimeout(r, 300))
  const movie = about()
  if (!movie) return `PROBLEM: no details on ${location.pathname}, page titled "${document.title}"`
  await new Promise((r) => setTimeout(r, 300))
  const id = location.pathname.split('/')[2]
  const badge = document.querySelector('main a[href*="rottentomatoes.com/m/"]')
  const clean = (text) => (text || '').replace(/[|\s]+/g, ' ').trim()
  const fields = {
    score: badge?.textContent.match(/(\d+)\s*%/)?.[1],
    verdict: badge?.querySelector('img')?.alt.replace('Rotten Tomatoes', ''), // Certified Fresh, Fresh or Rotten
    reviews: badge?.href.split('?')[0],
    genre: movie.genre,
    director: [movie.director || []].flat().map((d) => d.name).join(', '),
    trailer: movie.trailer?.url,
    synopsis: movie.description,
  }
  const movies = JSON.parse(sessionStorage.movies || '{}')
  movies[id] = [id, ...Object.values(fields).map(clean)].join('|')
  sessionStorage.movies = JSON.stringify(movies)
  return Object.keys(movies).length
}

// After the last movie page: movie-id|score|verdict|reviews|genre|director|trailer|synopsis
function printMovies() {
  const rows = Object.values(JSON.parse(sessionStorage.movies || '{}'))
  return [`# movies n${rows.length}`, ...rows].join('\n').match(/[^]{1,950}/g)
}

// On /movies?movie-list=coming-soon and ?movie-list=events. Prints the movies with tickets on sale and the day each opens,
// anywhere in the country: movie-id|YYYY-MM-DD|Title
async function readOnSale() {
  const cards = () => [...document.querySelectorAll('main [role=group]')].filter((c) => c.querySelector('h3 a[href^="/movies/"]'))
  for (let i = 0; i < 20 && cards().length < 5; i++) await new Promise((r) => setTimeout(r, 300))
  const list = new URLSearchParams(location.search).get('movie-list')
  if (cards().length < 5) return [`PROBLEM: only ${cards().length} movies in ${list}, page titled "${document.title}"`]
  await new Promise((r) => setTimeout(r, 500))
  const rows = cards().flatMap((card) => {
    const opens = card.innerText.match(/Opening (\w+ \d+, \d{4})/)
    if (!opens || !/Tickets/.test(card.querySelector('a[href$="/showtimes"]')?.textContent)) return []
    const link = card.querySelector('h3 a')
    return [[link.getAttribute('href').split('/')[2], new Date(`${opens[1]} 12:00 UTC`).toISOString().slice(0, 10), link.textContent.replace(/[|\s]+/g, ' ').trim()].join('|')]
  })
  return [`# on-sale ${list} n${rows.length}`, ...rows].join('\n').match(/[^]{1,950}/g)
}

// Start clean, so movie details are printed again and old seat counts can't leak in.
for (const key of ['images', 'known', 'seats', 'movies']) sessionStorage.removeItem(key)
for (const reader of [readDay, readSeats, printSeats, printImages, readMovie, printMovies, readOnSale]) sessionStorage[reader.name] = `(${reader})()`
Object.keys(sessionStorage).join(' ')
