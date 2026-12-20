// Same clock for the interactive race, soundtrack and downloadable GIF.
// Time is in seconds. Each stop lands on an affidavit year. The extra
// time at the end compares gains by removing the first declaration.
const Race = (() => {
  const stops = [
    [0, 2008], [1.6, 2009], [5.6, 2013], [10.4, 2018],
    [12, 2019], [13.6, 2020], [16.8, 2023], [19.2, 'Gain']
  ];
  const finish = 19.2, end = 20.8, subtract = 17.9;
  const cap = 1650;
  const clip = x => Math.max(0, Math.min(1, x));
  const ease = x => x * x * (3 - 2*x);
  const crore = 1e7;
  const round = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
  const short = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const full = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const racers = RACERS.map((person, i) => ({
    ...person, i, first:person.points[0], last:person.points[person.points.length-1]
  }));
  function money(amount, decimals = 2, signed = false) {
    const format = [round, short, full][decimals];
    if (Math.abs(amount) < .5 / (10 ** decimals)) amount = 0;
    return (amount < 0 ? '−' : signed && amount > 0 ? '+' : '') + '₹' + format.format(Math.abs(amount));
  }
  function timeFor(y) {
    const stop = stops.find(([,sy]) => sy === y);
    return stop ? stop[0] : 0;
  }
  function yearAt(t) {
    for (let i = 1; i < stops.length - 1; i++) {
      const [time,y] = stops[i];
      if (t > time) continue;
      const [prev,base] = stops[i-1];
      // Linger at the declarations. Time between them is for display only.
      const start = prev + (base === 2008 ? .75 : .48);
      const k = clip((t-start)/(time-start));
      return base + (y-base) * (k*.52 + ease(k)*.48);
    }
    return 2023;
  }
  function frame(t) {
    const y = yearAt(t), year = Math.floor(y + 0.00001);
    const factor = ease(clip((t-subtract)/(finish-subtract)));
    const result = t >= finish - .00001;
    const closing = t > subtract && !result;
    const rows = racers.map(p => {
      const active = y >= p.first.year;
      const previous = p.points.filter(item => item.year <= y).pop() || p.first;
      const next = p.points.find(item => item.year > y);
      const fraction = (active && next) ? clip((y-previous.year)/(next.year-previous.year)) : 0;
      const value = (previous.rupees + (fraction ? (next.rupees-previous.rupees)*fraction : 0)) / crore;
      const base = p.first.rupees / crore;
      const gain = result ? p.gain/crore : value-base;
      const amount = result ? gain : value - factor*base;
      return {p, active, previous, next, value, gain, base, amount,
              start:Math.min(amount, base*(1-factor)), moving:fraction>0 && fraction<1};
    });
    rows.sort((a,b) => Number(b.active)-Number(a.active) ||
      (a.active ? b.amount-a.amount : (a.p.first.year-b.p.first.year || b.base-a.base)) ||
      a.p.i-b.p.i);
    rows.forEach((row,index) => row.rank = row.active ? index+1 : 0);
    return {time:t, year, y, result, closing, factor, rows};
  }
  return {stops, end, finish, subtract, cap, racers, money, timeFor, frame};
})();
