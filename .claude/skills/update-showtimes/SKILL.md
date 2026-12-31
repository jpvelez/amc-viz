---
name: update-showtimes
description: Refresh amc-viz's showtimes, seat counts, movie pictures, synopses and Rotten Tomatoes scores from AMC's site for Magic Johnson, Lincoln Square and Empire 25. Use when the user asks to update, refresh or re-scrape the showtimes, schedule, movies or seats.
---

# Update the showtimes

Read AMC's pages in the user's Chrome, save what was printed from the session transcript, rebuild the app. Run it in the main session, not a subagent, because the saver reads the main session's transcript.

If the prompt says this is a **scheduled run**, nobody is there to answer: read [Scheduled runs](#scheduled-runs) first. Its rules win where they differ.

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

For each theater, every day from today through six weeks out (42 days, `DAYS_READ` in `scripts/theaters.ts`). Don't skip days or stop early, even when many are empty: the saver rejects gaps. The app shows every day until there's more than a week with nothing at any theater. Movies that only start after that go in its "On sale early" list.

Use `browser_batch` with about 10 days per call, alternating:

- `navigate` to the day's page
- `javascript_tool`: `await eval(sessionStorage.readDay)`

Check each result starts with `# <theater> <date> n<count>`. If it says `PROBLEM`, look at a screenshot, then reread that day or stop as above.

Then see what's on sale even later. Open each of these and run `await eval(sessionStorage.readOnSale)`:

- `https://www.amctheatres.com/movies?movie-list=coming-soon`
- `https://www.amctheatres.com/movies?movie-list=events`

They're nationwide and incomplete, so they only suggest days to look at. Reading the theaters' own days is what finds things.

After the last page, run `eval(sessionStorage.printImages)`.

## 3. Save, then read later days and seat counts

```sh
bun scripts/save-scrape.ts --since <start time>
```

It checks each day's count against the page, reports old and new totals, updates `data/`, and lists the seat pages to open: Dolby and IMAX, not sold out, first 4 days. If it can't tell which transcript is yours, pass `--transcript <file>` from `~/.claude/projects/`.

It also lists "later days to open": days past six weeks when something in AMC's two lists opens. Open each at every refreshed theater with `readDay`, then `printImages`, and save again. `data/later.txt` remembers when each day was last looked at, so most refreshes have none; they come back after a week, or when something new opens that day. If you're refreshing only one theater, skip them.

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
- **Test failures:** the tests should pass on any day's data. Overlapping rooms, repeated IDs or a Dolby or IMAX room of a new size mean something was misread, or AMC changed a room. Reopen the page before changing a test.
- **Spot check:** reopen one busy day per theater and compare its number of times and a few showings with `data/<theater>.txt`.
- `bun run build` updates `localhost:4818` if `bun run serve` is running. Load it and look at each theater.

Don't commit unless asked, or on a scheduled run.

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

## Scheduled runs

The user set up a daily task in the Claude desktop app and agreed that it can commit and push a refresh by itself, but only as described here. When in doubt, stop. A day-old site is better than a wrong one.

### Before opening AMC

1. Run `git fetch`, then `git status -sb`. Stop if there are uncommitted or untracked files, the branch isn't `main`, or it's ahead of `origin/main`: that's the user's unfinished work. If it's only behind, `git pull --ff-only`.
2. If all three times in `data/captured.json` are under 6 hours old, there's nothing to do. Say so and finish. (A run missed while the laptop slept happens late.)
3. If the Chrome tools aren't there or Chrome isn't connected, stop.

### Along the way

- The user may be using Chrome. Work only in the tab you opened, and close it at the end, including when you stop.
- Give a waiting room 10 minutes, then stop. Stop at once at any challenge, CAPTCHA or block, on AMC or Rotten Tomatoes.
- If you can't tell which Rotten Tomatoes page is a new movie's, leave it out of `scores.txt` and mention it.
- Change only `data/`, `src/data/showtimes.json` and `assumptions.md`. Never change code, tests or the app's rules to get past an error, including an unknown format: that's a reason to stop. Report what you'd suggest.

### Publish

All of these must pass, and so must the spot check:

```sh
bun run data && bun scripts/check-refresh.ts && bun test && bun run lint && bun run build
```

If `check-refresh.ts` complains, reread those days once. If it still does, stop, even if AMC's page agrees.

Then do "What AMC changed" and "Movies marked as leaving". Reopen pages only for something surprising. Run `git status`, and stop if anything outside those three paths changed. Commit them by name, with a message starting "Refresh showtimes for", and `git push origin main`. Never force. If the push is rejected, stop.

Watch the deploy with `gh run watch`, then check that skipthetrailers.com serves the same `chunk-` files as `dist/index.html`.

### If you have to stop

- Before the commit: if this run changed files, put them back with `git restore data src/data/showtimes.json .claude/skills/update-showtimes/assumptions.md`. The tree was clean when you started, so this only undoes your own work, and leftovers would block tomorrow's run. If you stopped at step 1, restore nothing.
- After the commit: leave it, and say whether it was pushed.
- Start the report with "Not updated" and the reason, the date of the data that's still live, and what the user needs to do. Send it as a push notification too, if you have a tool for that.

If it worked, keep the report short: showings per theater, movies that arrived or left, and anything new about how AMC works.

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
- `data/later.txt`: days past six weeks with something on sale, when they were last looked at, and what opens
- `data/movies.txt`: id, day read, score, verdict, reviews link, genre, director, trailer, synopsis
- `data/scores.txt`: Rotten Tomatoes scores AMC doesn't show
- `scripts/save-scrape.ts`: transcript to `data/`
- `scripts/build-data.ts` (`bun run data`): `data/` to `src/data/showtimes.json`
- `scripts/check-changes.ts`: what AMC changed between refreshes, from git history
- `assumptions.md` (next to this file): what we believe about AMC's schedule, and the evidence
- `scripts/check-refresh.ts`: whether a refresh is whole enough to publish, against the last commit
- `scripts/check-leaving.ts`: whether movies marked as leaving really left
- `scripts/theaters.ts`: the list of theaters
