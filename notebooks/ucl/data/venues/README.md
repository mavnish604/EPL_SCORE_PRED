# Match-specific stadium metadata

`match_venues.csv` contains exact-fixture stadium labels derived by
`build_ucl_venues.py`. It imports no scores, attendance or post-match statistics
into the model. A missing fixture stays unknown; no team-to-current-ground
lookup is used. `sources.json` records URLs, hashes, join policy and coverage.

Pinned historical files come from [CharlieGnomo/champions_uefa_data](https://github.com/CharlieGnomo/champions_uefa_data).
The accompanying Apache 2.0 license is retained as `LICENSE-uefa-data`.
Recent `fixtures-YYYY.json` files come from Fixture Download's public
`https://fixturedownload.com/feed/json/champions-league-YYYY` feeds. Only rows
joining to existing authoritative fixture identities contribute stadium labels;
the result archive's scores and chronology are preserved.

Names are joined using exact date and unique normalized team identities, with
explicit source-name aliases in the builder. No fuzzy matching is used. Unmatched
source names and per-season coverage are retained for audit. Stadium labels are
lowercase with accents/punctuation normalized; no speculative stadium nickname
mapping is performed. Source naming changes can therefore create distinct
categories for the same physical stadium.

Rebuild with `python build_ucl_venues.py`, then retrain. Updating result sources
alone does not refresh this sidecar. Supplemental result CSVs can include an
explicit `Venue` override, including relocations and neutral stadiums.
