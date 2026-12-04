"""Build an exact-fixture venue sidecar from pinned public stadium snapshots.

Only stadium metadata is imported; existing scores and fixture dates stay authoritative.
Source URLs and hashes are recorded alongside the derived data.
"""

from collections import defaultdict
import hashlib
import json
from pathlib import Path
import re
import unicodedata

import pandas as pd

from train_ucl import ROOT, canonical_team
from ucl_venues import VENUE_KEYS, canonical_venue

SOURCE_TEAM_ALIASES = {
    'Milan': 'AC Milan', 'Dortmund': 'Borussia Dortmund', 'B. Dortmund': 'Borussia Dortmund',
    'Copenhagen': 'FC Copenhagen', 'GNK Dinamo': 'Dinamo Zagreb', 'Shakhtar': 'Shakhtar Donetsk',
    'Sparta Praha': 'Sparta Prague', 'Union SG': 'Union Saint-Gilloise',
    'Crvena zvezda': 'Red Star Belgrade', 'Olympiacos FC': 'Olympiacos',
    'Ludogorets 1945': 'Ludogorets', 'Galatasaray AŞ': 'Galatasaray',
    'FC Schalke 04': 'Schalke 04', 'FC Zenit': 'Zenit',
    'FC Dnipro Dnipropetrovsk': 'Dnipro',
    'FC Dynamo Kyiv': 'Dinamo Kiev', 'FK Crvena zvezda': 'Red Star Belgrade',
    'FCSB': 'Steaua Bucuresti', 'FK Partizan': 'Partizan Belgrade',
    'APOEL FC': 'APOEL Nikosia', 'Beşiktaş JK': 'Besiktas',
    'F.C. Copenhagen': 'FC Copenhagen', 'FC Zenit': 'Zenit St. Petersburg',
    'SV Werder Bremen': 'Werder Bremen', 'Paris': 'Paris SG',
    'Man City': 'Manchester City', 'Atleti': 'Atletico Madrid',
    'Atlético': 'Atletico Madrid', 'Bayern': 'Bayern Munich',
    'Leverkusen': 'Bayer Leverkusen', 'Tottenham': 'Tottenham Hotspur',
    'Marseille': 'Olympique Marseille', 'Brest': 'Stade Brestois',
    'S. Bratislava': 'Slovan Bratislava', 'Pafos': 'Paphos',
    'Kairat Almaty': 'Kairat', 'FC Kairat Almaty': 'Kairat',
    'Man Utd': 'Manchester United', 'Man United': 'Manchester United',
    'M. Haifa': 'Maccabi Haifa', 'Plzen': 'Viktoria Plzen',
    'Antwerp': 'Royal Antwerp FC', 'Union Berlin': '1. FC Union Berlin',
    'Braga': 'Sporting Braga', 'LOSC Lille': 'Lille',
    'PFC Ludogorets 1945': 'Ludogorets', 'Omonoia FC': 'Omonia Nicosia',
}


def team_key(name):
    name = SOURCE_TEAM_ALIASES.get(name, name)
    name = canonical_team(name)
    name = unicodedata.normalize('NFKD', name.casefold())
    name = ''.join(c for c in name if not unicodedata.combining(c))
    tokens = re.sub(r'[^a-z0-9]+', ' ', name).split()
    # Accept only exact, unique normalized names, never nearest-name matching.
    tokens = [t for t in tokens if t not in {'fc', 'cf', 'ac', 'as', 'afc', 'fk', 'pfc', 'sc', 'sk', 'nk', 'gnk', 'kv', 'bc', 'a'}]
    return ' '.join(tokens)


def build_venue_sidecar():
    directory = ROOT / 'data/venues'
    fixtures = pd.read_csv(ROOT / 'UCL_Matches_1970_2027.csv')
    candidates = defaultdict(set)
    known_names = set()
    for day, home, away in fixtures[VENUE_KEYS].itertuples(index=False, name=None):
        candidates[(day, team_key(home), team_key(away))].add((day, home, away))
        known_names.update([team_key(home), team_key(away)])
    lookup = {key: next(iter(values)) for key, values in candidates.items() if len(values) == 1}
    rows, sources, unmatched = {}, [], defaultdict(int)

    def add_source(path, url):
        sources.append({'file': str(path.relative_to(ROOT)), 'url': url,
                        'sha256': hashlib.sha256(path.read_bytes()).hexdigest()})

    def add(day, home, away, venue):
        h, a = team_key(home), team_key(away)
        if h not in known_names:
            unmatched[home] += 1
        if a not in known_names:
            unmatched[away] += 1
        key = lookup.get((str(day)[:10], h, a))
        if key is not None and pd.notna(venue) and str(venue).strip():
            rows[key] = canonical_venue(venue)

    base = 'https://raw.githubusercontent.com/CharlieGnomo/champions_uefa_data/master/'
    matches_path, stadiums_path = directory / 'uefa_matches.csv', directory / 'uefa_stadiums.csv'
    matches = pd.read_csv(matches_path, sep=';')
    stadiums = pd.read_csv(stadiums_path, sep=';')
    # Duplicate IDs can have alternate city spellings, but stadium names must agree.
    stadiums['Venue'] = stadiums.name.map(canonical_venue)
    if (stadiums.groupby('id').Venue.nunique() > 1).any():
        raise ValueError('Ambiguous stadium names for a source ID')
    stadium_map = stadiums.drop_duplicates('id').set_index('id').Venue
    for row in matches.itertuples():
        add(row.date, row.t1_name, row.t2_name, stadium_map.get(row.stadium))
    add_source(matches_path, base + 'matches.csv')
    add_source(stadiums_path, base + 'stadiums.csv')
    for path in sorted(directory.glob('fixtures-*.json')):
        season = int(path.stem.split('-')[1])
        for row in json.loads(path.read_text()):
            add(row['DateUtc'], row['HomeTeam'], row['AwayTeam'], row.get('Location'))
        add_source(path, f'https://fixturedownload.com/feed/json/champions-league-{season}')
    output = pd.DataFrame([dict(zip(VENUE_KEYS, key), Venue=value) for key, value in sorted(rows.items())])
    output.to_csv(directory / 'match_venues.csv', index=False)
    report = {'sources': sources, 'join_policy': 'exact date and unique normalized canonical team names',
              'matches_with_venue': len(output), 'total_matches': len(fixtures),
              'unmatched_source_names': dict(sorted(unmatched.items(), key=lambda item: -item[1])),
              'coverage_by_season': fixtures.merge(output, on=VENUE_KEYS, how='left').groupby('Season').Venue.count().to_dict()}
    (directory / 'sources.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({k: v for k, v in report.items() if k not in {'sources', 'coverage_by_season'}}, indent=2))


if __name__ == '__main__':
    build_venue_sidecar()
