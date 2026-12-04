"""Match-specific stadium metadata; never infer a venue from the nominal host."""

import re
import unicodedata

import pandas as pd

UNKNOWN_VENUE = '__unknown__'
VENUE_KEYS = ['Date', 'HomeTeam', 'AwayTeam']


def canonical_venue(value):
    if value is None or pd.isna(value) or not str(value).strip():
        return UNKNOWN_VENUE
    if str(value).strip() == UNKNOWN_VENUE:
        return UNKNOWN_VENUE
    value = unicodedata.normalize('NFKD', str(value).casefold())
    value = ''.join(char for char in value if not unicodedata.combining(char))
    return re.sub(r'[^a-z0-9]+', ' ', value).strip() or UNKNOWN_VENUE


def attach_venues(matches, path):
    """Join audited stadiums on exact fixture keys, preserving explicit overrides."""
    result = matches.copy()
    supplied = result['Venue'].map(canonical_venue) if 'Venue' in result else pd.Series(
        UNKNOWN_VENUE, index=result.index)
    if path.exists():
        venues = pd.read_csv(path, keep_default_na=False)
        if venues.duplicated(VENUE_KEYS).any():
            raise ValueError('Duplicate fixture keys in venue metadata')
        result = result.drop(columns=['Venue'], errors='ignore').merge(
            venues[[*VENUE_KEYS, 'Venue']], on=VENUE_KEYS, how='left', validate='many_to_one', sort=False)
        result['Venue'] = result.Venue.map(canonical_venue)
        # Merge preserves left row order; use positional assignment with nontrivial indexes.
        explicit = supplied.to_numpy() != UNKNOWN_VENUE
        result.loc[explicit, 'Venue'] = supplied.to_numpy()[explicit]
    else:
        result['Venue'] = supplied
    return result
