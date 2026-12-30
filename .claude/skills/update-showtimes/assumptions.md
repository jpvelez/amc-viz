# What we assume about AMC's schedule

We're still learning how AMC posts and changes showtimes. Each refresh is a chance to test this list, so update it every time: add to the evidence, change a verdict when it's earned, and add assumptions you notice we're making. Dates and counts, not impressions. `bun scripts/check-changes.ts` does the comparing.

Reads so far: Mon Dec 28 (about 1pm), Tue Dec 29 (9:12pm), Wed Dec 30 (9:55am). That's **one week, and a holiday one**, so nothing here is settled.

| Assumption | Verdict | Evidence |
|---|---|---|
| A posted showing stays posted | **False** | Mon to Tue: 19 removed, 8 at Magic Johnson (7 of them *Avengers* in the XL room over three days) and 11 at Empire (6 were every showing of *Asareeri*). One had been sold out. Tue night to Wed morning: none. |
| A showing keeps its time | **False** | Mon to Tue: 33 moved, 31 at Empire, by 5 to 60 minutes, usually 15 to 30. Tue night to Wed morning: none. |
| A showing's ID always means the same movie | **False, but rare** | Mon to Tue: 5 at Empire became another movie, all for that night or the next. A shared link to a showing could then open a different movie. |
| Nothing is added midweek | **False at Empire** | Mon to Tue: 193 added at Empire, 1 at Lincoln Square, 2 at Magic Johnson. Overnight to Wed: 9 at Empire, all of one new movie, *VISA*. |
| Friday's week goes up on Wednesday | **Looks too late** | On Mon at 1pm, Jan 1 to 6 was complete at Magic Johnson and Lincoln Square, and about 80% up at Empire. By Tue night Empire was at 98%. We don't know when it first went up: before Monday. |
| A week is posted Friday to Thursday | **Unclear** | Thu Jan 7 was still thin on Wed Dec 30 (3 showings at Magic Johnson, 21 at Lincoln Square, 55 at Empire) while Fri to Wed was full. Watch when it fills. |
| A movie missing from next week is leaving (`WEEK_IS_UP` in `src/model.ts`: only believed from Wed 5pm) | **Untested** | On Mon, 5 of the 7 movies at Empire that seemed to end by Dec 31 had got another week by Tue night. None of those still ending on Tue night had by Wed 10am. If that repeats, Tuesday night could be late enough. |
| Seat counts only go up | **False, barely** | Small drops, 1 to 4 seats, in 3 of 22 Lincoln Square showings Mon to Tue and 6 of 28 Tue to Wed. Also 2 of 19 at Empire Tue to Wed. |
| Sold out stays sold out | Holds so far | None reopened. |
| A removed showing doesn't come back | Holds so far | None did. |
| A removed showing's page is gone | **False** | On Dec 30, 4 of 5 removed showings still had a seat map, with 0 or 1 seats taken. So the seat page can't tell you if a showing is still on. Only the theater's page can. |
| New showings have higher IDs | **False** | *VISA* appeared on Wed with IDs lower than ones we saw on Tue. IDs are handed out before AMC shows them, so they don't date a showing. |
| AMC's wording for formats is fixed | **False** | On Dec 30 at 9:55am, five *Dune* 70mm showings said "70mm" and not "70MM at AMC", and were back to normal 20 minutes later. `build-data.ts` now accepts both and stops on wording it doesn't know. |
| Movies start 25 minutes after the listed time | Holds | AMC's page says "25-30 minutes after showtime". We use the earlier end, so nobody walks in late. |
| Today's page drops a showing once it starts | Roughly | A 9:45am showing was still listed at about 9:54. |

## How fast the app goes out of date

Showings for today and tomorrow that were removed, moved or became another movie by the next refresh:

| Between reads | Wrong | Hours |
|---|---|---|
| Mon 1pm to Tue 9pm | 17 of 263 (6%): Magic Johnson 7, Lincoln Square 0, Empire 10 | 31 |
| Tue 9pm to Wed 10am | 0 of 322 | 13 |

## Worth finding out next

- When the next Friday-to-Wednesday block first appears. A read on a Sunday or early Monday would tell.
- When Thursday fills in.
- Whether an ordinary week behaves like this one.
- Whether near-term changes happen in the daytime. The one quiet gap so far was overnight.
