"""Rank Karnataka Assembly repeat contestants by first-to-last rupees added."""
import argparse
import csv
import json
from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]

# The two Hebbal filings are not linked by ADR. Both list INC, Subbanna,
# the same seat and ages 46 and 51. See the two affidavits in README.md.
EXTRA_LINKS = [((2018, 7040), (2023, 7994))]

# First and last names vary across affidavits. These are display labels only.
LABELS = {
    (2023, 7433): ('D. K. Shivakumar', 'Kanakapura'),
    (2023, 7330): ('M. T. B. Nagaraj', 'Hosakote'),
    (2023, 7960): ('Priya Krishna', 'Govindarajanagar'),
    (2023, 7674): ('N. A. Haris', 'Shantinagar'),
    (2023, 7225): ('Shamanur Shivashankarappa', 'Davanagere South'),
    (2018, 6018): ('N. S. Nandiesha Reddy', 'K. R. Pura'),
    (2023, 7760): ('Munirathna', 'Rajarajeshwari Nagar'),
    (2023, 7994): ('Byrathi Suresh', 'Hebbal'),
    (2023, 7115): ('S. N. Subba Reddy', 'Bagepalli'),
    (2023, 7284): ('R. V. Deshpande', 'Haliyal'),
}


def rank(records, links):
    """The MyNeta folder and candidate ID identify a filing, not a person."""
    parent = {k: k for k in records}

    def root(k):
        while k != parent[k]:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    for a, b in links:
        parent[root(a)] = root(b)

    groups = defaultdict(list)
    for key, record in records.items():
        groups[root(key)].append(record)
    ranked = []
    for group in groups.values():
        # A by-election can be in the same year as a regular election.
        group.sort(key=lambda row: (row['year'], 'bye' in row['seat'].lower(), row['id']))
        if len(group) < 2 or not any(e['won'] for e in group):
            continue
        first, last = group[0], group[-1]
        if last['year'] == first['year'] and 'bye' not in last['seat'].lower():
            continue
        gain = last['assets_rs'] - first['assets_rs']
        ranked.append((gain, group))
    return sorted(ranked, key=lambda item: (-item[0], item[1][-1]['id']))


def load(through=2023):
    records, groups, links = {}, {}, []
    with (ROOT / 'data/contests.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            for k in ('folder_year', 'id', 'year', 'assets_rs', 'won'):
                row[k] = int(row[k])
            if row['year'] > through:
                continue
            key = row['folder_year'], row['id']
            if key in records or row['assets_rs'] < 0:
                raise ValueError(f'Check filing {key}')
            records[key] = row
            if g := row['comparison']:
                links.append((groups.setdefault(g, key), key))

    # Independently transcribed totals from the ECI's signed Form 26 PDFs.
    # The comparison snapshot drops paise. Keep them in the source table.
    with (ROOT / 'data/eci.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            year = int(row['year'])
            if year > through:
                continue
            key = int(row['folder_year']), int(row['id'])
            record = records[key]
            url = urlsplit(row['pdf_url'])
            if (url.scheme != 'https' or url.netloc != 'affidavit.eci.gov.in'
                    or not url.path.startswith('/affidavit-pdf-download/')
                    or not row['pages'] or 'eci' in record or record['year'] != year):
                raise ValueError(f'Check ECI source for {key}')
            total = Decimal(row['movable_rs']) + Decimal(row['immovable_rs'])
            if int(total) != record['assets_rs']:
                raise ValueError(f'ECI total {total} disagrees with filing {key}')
            record['eci'] = dict(url=row['pdf_url'], pages=row['pages'])

    # Use ADR's direct recontest links as well. Some profiles omit them.
    with (ROOT / 'data/links.csv').open(encoding='utf-8') as f:
        for row in csv.DictReader(f):
            f1, i1, f2, i2 = (int(row[k]) for k in ('folder1', 'id1', 'folder2', 'id2'))
            links.append(((f1, i1), (f2, i2)))
    return rank(records, links + EXTRA_LINKS)


def chart_data(ranked):
    output = []
    for change, group in ranked[:10]:
        last = group[-1]
        name, seat = LABELS[last['folder_year'], last['id']]
        if len({r['year'] for r in group}) != len(group):
            raise ValueError(f'Review same-year races for {name}')
        points = [dict(year=r['year'], rupees=r['assets_rs'], won=bool(r['won']),
                       party=r['party'], folder=r['folder_year'], id=r['id']) for r in group]
        for point, record in zip(points, group):
            if 'eci' in record:
                point['eci'] = record['eci']
        # ADR flags a missing immovable-property page in this 2008 record.
        if (points[0]['folder'], points[0]['id']) == (2008, 221):
            points[0]['partial'] = True
        output.append(dict(name=name, seat=seat, gain=change, points=points))
    return output


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--check', action='store_true', help='Verify the chart against the snapshot.')
    args = cli.parse_args()
    ranked = load()
    top = chart_data(ranked)
    print(f'{len(ranked)} linked histories. Top 10 by rupees added')
    for i, entry in enumerate(top, 1):
        print(f"{i:2} {entry['name']:<29} {entry['gain']/1e7:8,.2f} crore")
    name = 'race-data.js'
    text = 'const RACERS = ' + json.dumps(top, ensure_ascii=False, indent=2) + ';\n'
    if args.check:
        if text != (ROOT / name).read_text():
            raise SystemExit(f'Run {Path(__file__).name} to refresh {name}')
    else:
        (ROOT / name).write_text(text)


if __name__ == '__main__':
    main()
