const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync, existsSync} = require('node:fs');
const {resolve} = require('node:path');
const file = name => resolve(__dirname, '..', name);
const read = name => readFileSync(file(name), 'utf8');
const Race = Function(read('race-data.js') + '\n' + read('race.js') + '\nreturn Race;')();

test('every election stop lands on the exact rupees in its linked affidavits', () => {
  const seen = new Set();
  assert.equal(Race.racers.length,10);
  for (const p of Race.racers) {
    assert.ok(p.points.some(a => a.won));
    assert.ok(p.points.length >= 2);
    assert.equal(p.gain, p.last.rupees - p.first.rupees);
    assert.ok(existsSync(file('portraits/head-'+p.last.id+'.webp')));
    for (const a of p.points) {
      const key = a.folder+'-'+a.id;
      assert.ok(!seen.has(key));
      seen.add(key);
      const frame = Race.frame(Race.timeFor(a.year));
      const row = frame.rows.find(r => r.p === p);
      assert.equal(frame.year, a.year);
      assert.equal(row.active,true);
      assert.equal(row.moving,false);
      assert.equal(Math.round(row.value * 1e7),a.rupees);
    }
  }
  assert.equal(seen.size,36);
});

test('the 11 later filings link to the relevant pages in distinct ECI scans', () => {
  const filings = Race.racers.flatMap(p => p.points).filter(x => x.year >= 2019);
  assert.equal(filings.length,11);
  assert.equal(new Set(filings.map(x => x.eci.url)).size,filings.length);
  for (const {eci} of filings) {
    assert.equal(new URL(eci.url).origin,'https://affidavit.eci.gov.in');
    assert.match(eci.pages,/^\d+(?:(?:–|, )\d+)*$/);
  }
  const dk = Race.racers.find(p => p.last.id === 7433);
  assert.equal(dk.last.eci.pages,'31');
  assert.equal(dk.first.year, 2008);
  const html = read('index.html');
  assert.ok(html.includes('SHIVAKUMAR_D_K.html'));
  assert.ok(html.includes(Race.money(dk.last.rupees / 1e7 - 7.98)));
});

test('all 10 lanes stay within the scale and only actual entrants are ranked', () => {
  const leads = new Set();
  for (let cs=0; cs<=Race.end*100; cs++) {
    const {rows,y}=Race.frame(cs/100);
    leads.add(rows[0].p.name);
    rows.forEach((r, i) => {
      assert.equal(r.active, y >= r.p.first.year);
      assert.equal(r.rank, r.active ? i+1 : 0);
      assert.equal(r.base, r.p.first.rupees/1e7);
      assert.ok(r.amount >= 0 && r.amount <= Race.cap);
      assert.ok(r.start >= 0 && r.start <= r.amount);
      if (i && r.active) assert.ok(rows[i-1].amount >= r.amount);
      if (y >= r.p.last.year) assert.equal(r.value,r.p.last.rupees/1e7);
    });
  }
  assert.deepEqual([...leads],['R. V. Deshpande','Priya Krishna','M. T. B. Nagaraj','D. K. Shivakumar']);
});

test('the last step subtracts the starting declaration before ranking', () => {
  const totals = Race.frame(Race.timeFor(2023)).rows;
  assert.equal(totals[0].p.name,'M. T. B. Nagaraj');
  assert.equal(totals[0].p.last.won,false);
  const results=Race.frame(Race.finish).rows;
  assert.equal(results[0].p.name,'D. K. Shivakumar');
  assert.equal(Race.money(results[0].amount,2,true),'+₹1,338.20');
  assert.equal(Race.money(results[1].amount,2,true),'+₹1,139.43');
  results.forEach((r,i)=>{
    assert.equal(r.p.i,i);
    assert.equal(r.start,0);
    assert.equal(Math.round(r.amount*1e7),r.p.last.rupees-r.p.first.rupees);
  });
  assert.equal(Race.money(-.001,1,true),'₹0.0');
});

test('the link preview fits in 600 kB and uses the same first frame as the download', () => {
  const page = read('index.html');
  const root = 'https://jeevanmr.com/karnataka-mla-assets/';
  const preview = readFileSync(file('preview.gif'));
  const full = readFileSync(file('karnataka-mla-assets.gif'));
  for (const img of [preview,full]) {
    assert.equal(img.toString('ascii',0,6),'GIF89a');
    assert.equal(img.readUInt16LE(6),1200);
    assert.equal(img.readUInt16LE(8),630);
    assert.ok(img.includes('NETSCAPE2.0'));
  }
  assert.ok(preview.length < 600000);
  const ext = Buffer.from([0x21,0xf9,4]);
  const first = preview.indexOf(ext);
  const next = preview.indexOf(ext,first+ext.length);
  assert.ok(first > 0 && next > first);
  assert.ok(preview.subarray(0,next).equals(full.subarray(0,next)));
  assert.ok(page.includes('property="og:image" content="'+root+'preview.gif"'));
  assert.ok(page.includes('name="twitter:image" content="'+root+'preview.gif"'));
  assert.ok(page.includes('href="karnataka-mla-assets.gif" download='));
});
