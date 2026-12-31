# What we assume about AMC's schedule

We're still learning how AMC posts and changes showtimes. Each refresh is a chance to test this list, so update it every time: add to the evidence, change a verdict when it's earned, and add assumptions you notice we're making. Dates and counts, not impressions. `bun scripts/check-changes.ts` does the comparing.

Reads so far: Mon Dec 28 (about 1pm), Tue Dec 29 (9:12pm), Wed Dec 30 (9:55am), Thu Dec 31 (5:03pm). That's **one week, and a holiday one**, so nothing here is settled.

| Assumption | Verdict | Evidence |
|---|---|---|
| A posted showing stays posted | **False** | Mon to Tue: 19 removed, 8 at Magic Johnson (7 of them *Avengers* in the XL room over three days) and 11 at Empire (6 were every showing of *Asareeri*). One had been sold out. Tue night to Wed morning: none. Wed to Thu: 11, all at Empire, 10 of them the next day or the one after. Those 10 slots went to other movies at the same time or within 45 minutes: 8 to extra *Irandu Vaanam*. |
| A showing keeps its time | **False** | Mon to Tue: 33 moved, 31 at Empire, by 5 to 60 minutes, usually 15 to 30. Tue night to Wed morning: none. Wed to Thu: 2 at Empire, by 15 and 45 minutes. |
| A showing's ID always means the same movie | **False, but rare** | Mon to Tue: 5 at Empire became another movie, all for that night or the next. A shared link to a showing could then open a different movie. None since: on Thu, Empire's swapped slots got new IDs. |
| Nothing is added midweek | **False at Empire** | Mon to Tue: 193 added at Empire, 1 at Lincoln Square, 2 at Magic Johnson. Overnight to Wed: 9 at Empire, all of one new movie, *VISA*. Wed to Thu: 10 at Empire, replacing the 10 it removed. The other two theaters haven't changed at all since Tue night. |
| Friday's week goes up on Wednesday | **Looks too late** | On Mon at 1pm, Jan 1 to 6 was complete at Magic Johnson and Lincoln Square, and about 80% up at Empire. By Tue night Empire was at 98%. Nothing was filled in on Wednesday: counts per day were the same on Wed morning and Thu evening. We don't know when it first went up: before Monday. |
| A week is posted Friday to Thursday | **Unclear** | Thu Jan 7 was still thin on Wed Dec 30 (3 showings at Magic Johnson, 21 at Lincoln Square, 55 at Empire) while Fri to Wed was full. Still the same on Thu Dec 31 at 5pm. It may fill with the next week's block. |
| A movie missing from next week is leaving (`WEEK_IS_UP` in `src/model.ts`: only believed from Wed 5pm) | **Untested** | On Mon, 5 of the 7 movies at Empire that seemed to end by Dec 31 had got another week by Tue night. None of those still ending on Tue night came back: by Thu 5pm *Reality* (Empire) and *Hunger Games* (Lincoln Square) were gone. If that repeats, Tuesday night could be late enough. No banner has been shown yet: nothing on Thu's schedule ended before the new week. |
| Seat counts only go up | **False, barely** | Small drops, 1 to 4 seats, in 3 of 22 Lincoln Square showings Mon to Tue and 6 of 28 Tue to Wed. Also 2 of 19 at Empire Tue to Wed. Wed to Thu: 2 at Lincoln Square, by 1 seat each. |
| Sold out stays sold out | **False** | On Thu, both of Magic Johnson's XL *Avengers* showings that night (6:45pm and 10:15pm), sold out on Wed, were on sale again. |
| A removed showing doesn't come back | Holds so far | None did. |
| A removed showing's page is gone | **False** | On Dec 30, 4 of 5 removed showings still had a seat map, with 0 or 1 seats taken. So the seat page can't tell you if a showing is still on. Only the theater's page can. |
| New showings have higher IDs | **False** | *VISA* appeared on Wed with IDs lower than ones we saw on Tue. IDs are handed out before AMC shows them, so they don't date a showing. |
| AMC's wording for formats is fixed | **False** | On Dec 30 at 9:55am, five *Dune* 70mm showings said "70mm" and not "70MM at AMC", and were back to normal 20 minutes later. On Dec 31, 4 of 14 days said "70mm", and at least one of them (Jan 3) had flipped back minutes later. So it flickers all the time. `build-data.ts` now accepts both and stops on wording it doesn't know. |
| Movies start 25 minutes after the listed time | Holds | AMC's page says "25-30 minutes after showtime". We use the earlier end, so nobody walks in late. |
| Nothing worth showing is on sale past three weeks | **False** | On Thu Dec 31, *The Prestige* (from Jan 28) and *Iron Boy* (from Jan 21) were on sale, and operas and ballets as far as Jun 9. We only read 21 days until then, so we missed them. Now 42, plus later days AMC's lists point to. |
| AMC's Coming Soon and Events lists show everything on sale | **False** | They're nationwide, and *Iron Boy* was in neither while on sale at two of our theaters. |
| The "Opening" date in those lists is the first showing | **False** | *The Prestige* said Jan 29 but starts Jan 28 at Empire and Lincoln Square. |
| AMC's date menu shows which days have showings | **False** | It's the same at every theater. Only opening the day tells. |
| Today's page drops a showing once it starts | Roughly | A 9:45am showing was still listed at about 9:54. |

## How fast the app goes out of date

Showings for today and tomorrow that were removed, moved or became another movie by the next refresh:

| Between reads | Wrong | Hours |
|---|---|---|
| Mon 1pm to Tue 9pm | 17 of 263 (6%): Magic Johnson 7, Lincoln Square 0, Empire 10 | 31 |
| Tue 9pm to Wed 10am | 0 of 322 | 13 |
| Wed 10am to Thu 5pm | 7 of 269 (3%), all Empire | 31 |

## Worth finding out next

- When the next Friday-to-Wednesday block first appears. A read on a Sunday or early Monday would tell.
- When Thursday fills in.
- Whether an ordinary week behaves like this one.
- Whether near-term changes happen in the daytime. The one quiet gap so far was overnight, and both gaps with a working day in them had changes.
