---
name: update-showtimes
description: Refresh amc-viz's showtimes, seat counts, movie pictures, synopses and Rotten Tomatoes scores from AMC's site for Magic Johnson, Lincoln Square and Empire 25. Use when the user asks to update, refresh or re-scrape the showtimes, schedule, movies or seats.
---

# Update the showtimes

Read AMC's pages in the user's Chrome, save what was printed from the session transcript, rebuild the app. The user starts this by asking; don't schedule it. Run it in the main session, not a subagent, because the saver reads the main session's transcript.

If the user names one theater, refresh only that one. The others are left as they were.

## Rules for AMC's site

- Use the Claude in Chrome tools. Scripted requests such as curl get a 403.
- Open one page at a time, in one tab, at the pace pages load.
- If a waiting room (`queue.amctheatres.com`) appears, wait a minute or two. If it doesn't clear, or there is any challenge, CAPTCHA or block, **stop and tell the user**. Never disguise requests or work around a block.
- Only read. Never select seats or go further into checkout.

## 1. Start

Each refresh replaces the last one in `data/`, and git is the only history we have. If `git status` shows an earlier refresh that isn't committed, ask the user about committing it first.

1. Note the start time in UTC: `date -u +%Y-%m-%dT%H:%M:%SZ`. You'll pass it as `--since`, so pages read earlier in the session don't leak in.
2. Load the Chrome tools, open a new tab, and go to a theater page below.
3. Run all of [readers.js](readers.js) in that tab with the JavaScript tool. It clears the last run's leftovers and stores the readers in the tab. If the waiting room came up, let it finish first. Use the same tab throughout, and don't run it again partway: that discards what's been collected.

| Theater | Page |
|---|---|
| Magic Johnson | `https://www.amctheatres.com/movie-theatres/new-york-city/amc-magic-johnson-harlem-9/showtimes?date=YYYY-MM-DD` |
| Lincoln Square | same, with `amc-lincoln-square-13` |
| Empire 25 | same, with `amc-empire-25` |

## 2. Read the schedules

For each theater, every day from today through three weeks out (21 days). Don't skip days, even empty ones: the saver rejects gaps. You can stop a theater early after 7 empty days in a row. A few advance showings exist further out; leave them.

Use `browser_batch` with about 10 days per call, alternating:

- `navigate` to the day's page
- `javascript_tool`: `await eval(sessionStorage.readDay)`

Check each result starts with `# <theater> <date> n<count>`. If it says `PROBLEM`, look at a screenshot, then reread that day or stop as above.

After the last day, run `eval(sessionStorage.printImages)`.

## 3. Save, then read seat counts

```sh
bun scripts/save-scrape.ts --since <start time>
```

It checks each day's count against the page, reports old and new totals, updates `data/`, and lists the seat pages to open: Dolby and IMAX, not sold out, first 4 days. If it can't tell which transcript is yours, pass `--transcript <file>` from `~/.claude/projects/`.

Seat counts go stale within hours, which is why only the next few days are read. Use `--seat-days` for more or fewer if the user asks. A refreshed theater's old counts are dropped, since the app labels them with the new time.

For each ID, about 28 per batch:

- `navigate` to `https://www.amctheatres.com/showtimes/<id>/seats` (go straight there; without `/seats` the page redirects while you're reading it, and iframes don't work)
- `javascript_tool`: `await eval(sessionStorage.readSeats)`

If a page reloads while it's being read, the batch stops there: carry on from that ID. Skip a showing that has started or sold out since. Then run `eval(sessionStorage.printSeats)` and run the save command again with the same `--since`.

## 4. Read what new movies are about

The save command also lists movie pages to open: new movies, and any last read over a week ago, since scores settle after opening. For each:

- `navigate` to `https://www.amctheatres.com/movies/<id>`
- `javascript_tool`: `await eval(sessionStorage.readMovie)`

Then run `eval(sessionStorage.printMovies)` and the save command again. Close the tab.

### Scores

AMC seems to show a Rotten Tomatoes score only when it's Certified Fresh, so read the rest from Rotten Tomatoes. For each movie where AMC had none, if it's new or was last read over a week ago:

1. In a new tab, open `https://www.rottentomatoes.com/search?search=<title>` and run [read-scores.js](read-scores.js) there once.
2. Then for each movie, `navigate` to its search page and run `await eval(sessionStorage.readScores)`.
3. Pick the match by title, year **and cast or director**: common titles return several (Reality, Bunker, Hexed). For a Q&A or early access screening, use the movie itself.
4. Edit `data/scores.txt`: `movie-id|day read|score|certified, fresh or rotten|page name after /m/`. Leave the score and verdict empty if there is none. Certified comes from its own field; otherwise POSITIVE is fresh and NEGATIVE is rotten.

A banner may ask to accept Rotten Tomatoes' terms. Leave it for the user; the results are readable without it. The same rules as for AMC apply: one page at a time, and stop at any block.

## 5. Build and check

```sh
bun run data && bun test && bun run lint && bun run build
```

- **Unknown format error:** AMC added or reworded a screen, language or attribute. Reopen that day's page first, since wording has changed back within minutes. Then map it in `scripts/build-data.ts` (`screenOf` or `languageOf`), or add it to `KNOWN` if it doesn't affect the screen. A new screen type also needs a place in `src/model.ts`, `src/images.ts`, `src/components/Emblem.tsx`, `src/App.tsx` and `src/index.css`. Never let it pass as laser.
- **Test failures:** some tests in `test/model.test.ts` state facts about one snapshot: a 7:00pm showing's ID, the one "No Trailers" showing, which dates are barely posted, room sizes. Update those only after confirming the new data is right. Rooms overlapping or repeated IDs are real errors.
- **Spot check:** reopen one busy day per theater and compare its number of times and a few showings with `data/<theater>.txt`.
- `bun run build` updates `localhost:4818` if `bun run serve` is running. Load it and look at each theater.

Don't commit unless asked.

### What AMC changed

```sh
bun scripts/check-changes.ts
```

We're still learning how AMC posts and changes its schedule, so do this every time until the user says we know enough. It compares this refresh with the last one: what was added, removed, moved or swapped, and how full each week was at each read.

1. Go through every row of [assumptions.md](assumptions.md) and update its evidence and the "out of date" table. Add any new assumption you catch us making.
2. If a lot changed at once, or in a way we haven't seen, reopen that day's page and make sure it's AMC and not our reader. A showing's own seat page doesn't settle it: those outlive the showing.
3. If something in the app rests on an assumption that's now wrong, tell the user and suggest a fix. Don't change the app's rules without asking.

### Movies marked as leaving

```sh
bun scripts/check-leaving.ts
```

The app marks a movie "Til Dec 31" when it's missing from the next Friday-to-Thursday week, but only in schedules read after 5pm on the Wednesday before, when AMC should have finished posting that week. This checks every earlier claim against what AMC posted later.

- **Wrong ones:** open the movie's theater page for the new date to confirm it, then tell the user. If they keep happening, AMC finishes later than we think: suggest a later `WEEK_IS_UP` in `src/model.ts`, or dropping the banner. Don't change it without asking.
- **Too soon to tell:** for the movies marked in this refresh, reopen the theater's page for the next Friday and Saturday and make sure they really aren't listed.

## 6. Report

Per theater: dates covered, showings before and after, movies that arrived or left. Also seat counts read, anything skipped or unresolved, and when the data was captured. Say how many of the leaving banners have been right and wrong so far. A refresh after 5pm on a Wednesday is the first that can show new ones, so mention that if this one was earlier in the week. Movies new to the user get a "New" tag in the app by themselves.

Then say what this refresh taught us: which assumptions got stronger, weaker or broke, how much of the last refresh had gone out of date, and when the next one would teach us the most. Suggest committing, so this read stays in the history.

## Things that look wrong but aren't

- Listed times before 4am (12:00a, 2:30a) belong to the night before. `build-data.ts` handles it.
- Sold-out showings have no link; the reader takes their ID from a hidden box and marks them `!`.
- "Private Theatre Rental" is not a movie and is left out of the app.
- Today's page only lists showings that haven't started.
- Empire had only 23 morning showings on New Year's Eve 2026. It really does close early.
- Days beyond the posted week are thin. The app says so on those days. When a week fills in is in [assumptions.md](assumptions.md).
- Showings vanish, move by 15 to 30 minutes, or switch movies between refreshes, mostly at Empire. That's AMC.
- Today's option in AMC's date menu has an empty value; the reader handles it.
- The browser tool cuts strings at 1,000 characters and blocks text that looks like `key=value`. The readers avoid both, so keep that in mind if you change them.

## Files

- `data/<theater>.txt`: showings by day, one line per movie
- `data/seats.txt`, `data/images.json`, `data/captured.json`: seat counts, picture paths, capture times
- `data/movies.txt`: id, day read, score, verdict, reviews link, genre, director, trailer, synopsis
- `data/scores.txt`: Rotten Tomatoes scores AMC doesn't show
- `scripts/save-scrape.ts`: transcript to `data/`
- `scripts/build-data.ts` (`bun run data`): `data/` to `src/data/showtimes.json`
- `scripts/check-changes.ts`: what AMC changed between refreshes, from git history
- `assumptions.md` (next to this file): what we believe about AMC's schedule, and the evidence
- `scripts/check-leaving.ts`: whether movies marked as leaving really left
- `scripts/theaters.ts`: the list of theaters
