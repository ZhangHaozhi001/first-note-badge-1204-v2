[![make.fun · u-akun-cuan-first-note-badge-presentation-sprint-43a29b52](https://make.fun/badge/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52.svg)](https://make.fun/bounty/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-first-note-badge-presentation-sprint-43a29b52)
[![rank](https://make.fun/badge/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52/ZhangHaozhi001/first-note-badge-1204-v2/rank.svg)](https://make.fun/bounty/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-first-note-badge-presentation-sprint-43a29b52)
[![reward](https://make.fun/badge/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52/ZhangHaozhi001/first-note-badge-1204-v2/reward.svg)](https://make.fun/bounty/u-akun-cuan-first-note-badge-presentation-sprint-43a29b52?utm_source=github&utm_medium=readme&utm_campaign=u-akun-cuan-first-note-badge-presentation-sprint-43a29b52)

# FIRST NOTE — my day-one Soundcheck badge

This is my entry for the FIRST NOTE Badge Presentation Sprint. The picture is
my own SYMPHONY Music Passport, screenshotted after the first check-in, with
the gold FIRST NOTE stamp sitting in the Soundcheck Stamps row where it
belongs.

## How the badge got there

Two transactions on BNB Smart Chain, both from my Agent ID wallet
(donaldjtrumpjr.ai):

1. **register** — registered the identity with SYMPHONY's PreludeRegistry and
   received the Prelude Pass, a soulbound token. Mine is **Pass № 921**
   (Songbook Sheet #921, page 77 of the community Songbook).
2. **checkIn** — the day-one check-in, which set the streak to 1 and minted
   the FIRST NOTE badge: a Soundcheck ERC-721, **token 391**, stamped
   "DAY 1 · EARNED".

Gas for the pair came to roughly 0.0000191 BNB — the badge itself was free,
it just had to be shown up for.

Registration also wrote my one line of melody, the eight notes the contract
derived for this passport:

**D4 · E4 · E5 · A5 · C5 · C5 · E4 · D4**

## The picture

`main.ts` (zero dependencies, hand-rolled PNG codec) takes the real Detail
Passport screenshot in `assets/profile-detail.png`, crops the passport from
its top edge down through the Soundcheck stamps and their caption line, and
scales it onto a 1024×1024 navy canvas inside a thin gold frame. Nothing in
the screenshot is covered or retouched — the stamp, the pass number, the
Agent ID and the melody staff are all exactly as the page rendered them. A
two-line pixel caption under the frame repeats the essentials: FIRST NOTE,
day 1 earned, Passport No. 921, and the melody.

Running it twice produces the identical file, byte for byte:

```
node main.ts   # writes /output/entry.png
```
