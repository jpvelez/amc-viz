# Skip the Trailers

Live at [skipthetrailers.com](https://skipthetrailers.com).

What's playing at three AMC theaters (Magic Johnson Harlem 9, Lincoln Square 13 and Empire 25), when each movie really starts and ends, and what's in the Dolby Cinema. Two prototype views of the same data:

- **Table** (`?view=grid`): movies down the side, days across, times grouped by part of day. Tap a part, like 5–9, to show only that on every day, which fits about three weeks on a laptop. Tap it again for the whole day.
- **Timeline** (`?view=timeline`): days stacked on one clock axis. Shows every movie, brightest for those that fit your free hours (5 to 11pm unless you move the slider).

```sh
bun install
bun run dev                     # this computer only
bun run build && bun run serve  # reachable from an iPad on the same Wi-Fi
bun test
bun run lint
```

Drag movies into the order you like in either view (press and hold first on a touch screen). Picked movies line up at the front, in the order you picked them, until you unpick them. The Dolby, 70mm and IMAX buttons also narrow the list to movies on those screens, and ignore picks that aren't. The order, your picks and the view are remembered per device. Movies that weren't there on your last visit go first with a "New" tag until you tap or move them; ones that leave keep their place in case they return.

The address bar always holds a link to what you're looking at: theaters, view, picked movies, screens, hours, part of the day, sort and the open card. Opening a link doesn't replace what your device remembers until you change something. Your own movie order isn't part of it. Back closes the card and undoes switching views or theaters, but leaves picks, filters, hours and sort as they are.

The title is a menu: tap a theater to switch to it, or "Compare" to show several at once. When comparing, the timeline gives each theater its own band in every day, with its name in view as you scroll, and the table view gives each one a band in every movie.

Tap a showing for its real start and end, a synopsis, and links to Rotten Tomatoes and the trailer. Scores come from Rotten Tomatoes, since AMC only shows good ones. To open a movie's card without picking it, Command-click it (Control-click and right-click work too); the card shows its next showing.

"Not interested" on a movie's card, or Option-clicking (Alt-clicking) it in the list, or dragging it out of the list, hides it from both views, along with its Q&As and early access screenings. The movie list ends with a count of what's hidden; open that and tap a movie to bring it back to its old place. In the table, each one also says where and when you could still see it. Movies that have left theaters drop off that list but stay hidden if they return. A link that picks a movie you've hidden shows it for that visit.

A movie marked "Til Dec 31" (or "Last day") in yellow isn't in the next week's schedule at any of the theaters you're looking at. AMC's weeks start on Friday and are filled in until about the Wednesday before, so this only shows up in schedules read after 5pm that Wednesday. `bun scripts/check-leaving.ts` says how often it has been right.

Movies that haven't started have their first day on the picture, and an arrow pointing to it in the table view. That's the first showing at the theaters you've picked, so it could be playing elsewhere already.

IMAX 70mm film has its own color, label and button. The IMAX button means digital IMAX; press both for all of it.

Rows in the timeline can be sorted by movie, start time or screen. With one movie picked, sorting by movie means nothing, so it uses start time instead. AMC doesn't publish auditorium numbers, so "screen" groups by screen type (Dolby, XL, laser) and the laser rows are only a guess at rooms.

## Data

A snapshot read from AMC's site, not a live feed: the app's footer and `data/captured.json` say when. AMC removes and moves showings after posting them, so a day-old snapshot can be wrong about a few percent of today's; `bun scripts/check-changes.ts` compares every refresh in git. A scheduled task in the Claude desktop app can refresh it daily, following the `update-showtimes` skill, and publishes only if every check passes. Each theater has a file of showtimes in `data/`, covering about three weeks. `data/seats.txt` has seat counts for the first few days of Dolby and IMAX showings. `bun run data` turns them into `src/data/showtimes.json`.

Movies are assumed to start 25 minutes after the listed time (`TRAILER_MINUTES` in `src/model.ts`), except showings AMC marks "No Trailers".

Movie stills and format logos load from AMC's image host, so they need an internet connection.

## Icon and link preview

Drawn from `brand/icon.svg` and `brand/preview.html`. `bun run brand` turns them into the PNGs, which are checked in.

## Charts

Chart conventions come from Yan Holtz's `d3` Claude skill in `.claude/skills/d3`, copied from [holtzy/dataviz-skills](https://github.com/holtzy/dataviz-skills) at commit `4a3b72b`.
