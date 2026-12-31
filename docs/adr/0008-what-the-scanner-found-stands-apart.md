# 0008. What the scanner found stands apart

Status: Accepted (2026-12-31)

## Context

The owner asked for trending games that are new every day: Ranker scans, and what it finds shows up in Games. [0007](0007-what-the-list-accepts.md) says a person plays a game before it is added, and a scanner plays nothing.

## Decision

- The home page shows rows of finds beside the catalog, never inside it: the trending and the newest browser games their makers showed on Hacker News. No Steam or other downloaded games: the owner said on 2026-12-31 that games here means browser games only.
- The browser asks [`ranker.flisk.si/api/v1/games`](https://ranker.flisk.si/api/v1/games) (Ranker's ADR 0014). Games keeps no copy, and without an answer the page is as before.
- A found card opens on the game's own site. It gets no page under `/play`, no frame and no saving.
- To move a find into the catalog, it goes through [0007](0007-what-the-list-accepts.md) like any game.
- The rows are on the plain home page only, not in a kind or a search.

## Considered options

- **Add finds to `catalog.json` by itself.** Rejected: unplayed, broken or copied games would sit beside checked ones, under `/play`.
- **A page of their own.** Rejected: the owner wants to see something new on opening Games.

## Consequences

- A found game can be bad. The page How Games works says nobody has played them.
- Visitors' browsers load pictures from the found games' own sites.
