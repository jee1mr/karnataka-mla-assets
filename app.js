(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 46rem)');
  const { end, finish, stops, money, racers, cap } = Race;
  const labels = {2008:'karnatka2008', 2013:'karnataka2013', 2018:'karnataka2018', 2023:'Karnataka2023'};
  const minor = [2009, 2019, 2020];
  const music = $('music'), play = $('play'), share = $('share'), sound = $('sound');
  const slider = $('scrub'), detail = $('detail');
  const legend = $('legend'), raceLegend = legend.textContent;
  const timeline = document.querySelector('.timeline');
  let time = 0, playing = false, enabled = false, origin = 0, raf = 0, resumeAfter = false;
  let autoplay, previousFrame, shareTimeout, pendingStart = true;
  music.volume = .55;
  const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
  const icon = (button, name) => button.querySelector('use').setAttribute('href', '#i-' + name);
  const sourceUrl = point => 'https://www.myneta.info/' + labels[point.folder] + '/candidate.php?candidate_id=' + point.id;
  const price = rs => '₹' + rs.toLocaleString('en-IN');
  const rows = racers.map(p => {
    // Portraits are still photographs. Only the data marks animate.
    const el = document.createElement('div');
    el.className = 'row';
    el.setAttribute('role','listitem');
    el.setAttribute('aria-setsize','10');
    el.innerHTML = '<span class="place" aria-hidden="true"></span>' +
      '<button type="button" aria-haspopup="dialog"><span class="face"><img alt="" width="48" height="52"></span>' +
      '<span class="label"><span class="name"></span><span class="seat"></span></span></button>' +
      '<div class="plot" aria-hidden="true"><div class="bar"><i class="base"></i><span class="amount"></span></div></div>' +
      '<span class="number first" aria-hidden="true"><span class="start-value"></span><span class="start-year"></span></span>' +
      '<span class="mobile-last" aria-hidden="true"></span><span class="number change" aria-hidden="true"></span>';
    const find = s => el.querySelector(s);
    const button = find('button');
    find('img').src = 'portraits/head-' + p.last.id + '.webp';
    text(find('.name'), p.name);
    el.toggleAttribute('data-incomplete', Boolean(p.first.partial));
    const first = money(p.first.rupees / 1e7), last = money(p.last.rupees / 1e7);
    text(find('.start-value'), first);
    text(find('.start-year'), String(p.first.year));
    text(find('.mobile-last'), last + ' · ' + p.last.year);
    find('.change').dataset.year = p.last.year;
    button.setAttribute('aria-label', p.name + ', ' + p.seat + '. Started at ' + first +
      ' crore in ' + p.first.year + '. Last declared ' + last + ' crore in ' + p.last.year +
      '. Added ' + money(p.gain / 1e7) + ' crore. See declarations');
    button.addEventListener('click', () => showRecord(p));
    $('lanes').append(el);
    return {el, button, seat:find('.seat'), bar:find('.bar'), place:find('.place'),
      amount:find('.amount'), change:find('.change')};
  });

  const steps = stops.map(([sec, label]) => {
    const mark = document.createElement('i'), b = document.createElement('button');
    mark.style.setProperty('--x', sec / finish * 100 + '%');
    b.style.setProperty('--x', sec / finish * 100 + '%');
    if (minor.includes(label)) b.className = mark.className = 'minor';
    b.type = 'button';
    b.textContent = label === 'Gain' ? 'Gains' : label;
    b.setAttribute('aria-label', label === 'Gain' ? 'Show final ranking by rupees added' :
      'Show ' + label + (minor.includes(label) ? ' by-election' : ' election'));
    b.onclick = () => seek(sec);
    $('ticks').append(mark);
    $('years').append(b);
    return {sec, mark, b};
  });

  function render() {
    const frame = Race.frame(time);
    const {year,result,closing} = frame;
    const stage = result ? 'Final' : String(year);
    text($('stage'), stage);
    text($('measure'), result ? 'Rupees added' : closing ? 'Less starting assets' : 'Declared assets');
    text($('lastLabel'), result ? 'Last' : 'Change');
    text(legend, result ?
      'Last filing minus first, including losses and gaps in office. Select a name for exact amounts.' :
      raceLegend);
    const pos = Math.min(finish,time);
    slider.value = pos;
    timeline.style.setProperty('--progress', (pos/finish*100)+'%');
    if (result !== previousFrame?.result || closing !== previousFrame?.closing || previousFrame?.year !== year) {
      $('lanes').toggleAttribute('data-result',result);
      slider.setAttribute('aria-valuetext', result ? 'Final gains' : closing ? 'Removing starting values' : String(year));
      steps.forEach(({sec,mark,b}, idx) => {
        mark.classList.toggle('done',pos >= sec);
        b.classList.toggle('done',pos >= sec);
        if (pos >= sec && pos < (steps[idx+1]?.sec ?? Infinity)) b.setAttribute('aria-current','step');
        else b.removeAttribute('aria-current');
      });
    }

    const swapping = playing && previousFrame && !reduced.matches &&
      Math.abs(previousFrame.time - time) < .15;
    frame.rows.forEach((row, rank) => {
      const {p,active,value,amount,base,gain} = row;
      const r = rows[p.i];
      const old = Number(r.el.style.getPropertyValue('--position'));
      if (old !== rank || !previousFrame) {
        r.el.style.setProperty('--position', rank);
        r.el.toggleAttribute('data-lead',rank === 0);
        r.el.setAttribute('aria-posinset', String(rank+1));
        // Move each bar between rank slots when its value passes another.
        if (swapping && active && r.bar.animate) {
          const shift = old - rank;
          r.bar.animate([{transform:'translateY(calc(' + shift + ' * var(--lane)))'}, {transform:'translateY(0)'}],
            {duration:Math.min(360,180+Math.abs(shift)*45), easing:'cubic-bezier(.2,.6,.35,1)'});
        }
      }
      r.el.toggleAttribute('data-ahead',!active);
      text(r.place, active ? String(rank+1) : '–');
      const endNote = !result && year > p.last.year ? ' · Last filed ' + p.last.year : '';
      text(r.seat, p.seat + endNote);
      const barValue = active ? amount : base;
      r.bar.style.setProperty('--length', Math.max(0,100*barValue/cap).toFixed(4)+'%');
      r.bar.style.setProperty('--base-length', (active && amount ? 100*row.start/amount : 100).toFixed(4)+'%');
      const tip = money(barValue, result ? 2 : 1, result);
      text(r.amount, tip);
      r.change.classList.toggle('negative', !compact.matches && active && !result && gain < 0);
      text(r.change, compact.matches ? (active ? tip : 'From ' + p.first.year) :
        !active ? '–' : result ? money(value) : money(gain,1,true));
    });
    if (!playing || result !== previousFrame?.result || previousFrame?.year !== year) {
      const lead = frame.rows[0];
      text($('announcement'), stage + '. ' + lead.p.name + ' leads with ' +
        money(lead.amount) + ' crore' + (result ? ' added.' : ' in assets.'));
    }
    previousFrame = frame;
  }

  function updateButtons() {
    const action = time >= finish ? 'Replay' : playing ? 'Pause' : 'Play';
    icon(play,action.toLowerCase());
    play.title = action + ' race';
    play.setAttribute('aria-label', play.title);
    icon(sound,enabled ? 'sound' : 'mute');
    sound.title = enabled ? 'Turn music off' : 'Turn music on';
    sound.setAttribute('aria-pressed',String(enabled));
  }

  function syncMusic() {
    if (!enabled || !playing) { music.pause(); return; }
    if (music.readyState) music.currentTime = time;
    music.play().catch(error => {
      if (error.name === 'AbortError') return;
      enabled = false;
      updateButtons();
      text($('announcement'),'Audio unavailable.');
    });
  }
  music.addEventListener('loadedmetadata', () => { music.currentTime = time; });

  function pause() {
    pendingStart = false;
    clearTimeout(autoplay);
    cancelAnimationFrame(raf);
    playing = false;
    music.pause();
    updateButtons();
  }
  function tick(now) {
    if (!playing) return;
    time = Math.max(0,Math.min(end,(now-origin)/1000));
    if (!previousFrame.result) {
      render();
      if (time >= finish) updateButtons();
    }
    if (time >= end) { pause(); return; }
    raf = requestAnimationFrame(tick);
  }
  function start() {
    pendingStart = false;
    clearTimeout(autoplay);
    if (playing) return;
    if (time >= finish) {time = 0; previousFrame = undefined;}
    origin = performance.now()-time*1000;
    playing = true;
    render();
    updateButtons();
    syncMusic();
    raf = requestAnimationFrame(tick);
  }
  function seek(sec) {
    pause();
    rows.forEach(r => r.bar.getAnimations?.().forEach(animation => animation.cancel()));
    time = Math.min(finish,Math.max(0,sec));
    render();
    updateButtons();
  }
  play.onclick = () => {
    if (playing && time < finish) return pause();
    if (playing) pause();
    start();
  };
  sound.onclick = () => {
    enabled = !enabled;
    if (enabled && !playing && (time >= finish || time === 0)) { start(); return; }
    updateButtons();
    syncMusic();
  };
  slider.onpointerdown = pause;
  slider.oninput = () => seek(Number(slider.value));
  slider.onkeydown = ev => {
    if (!ev.key.startsWith('Arrow')) return;
    ev.preventDefault();
    const next = ev.key === 'ArrowRight' || ev.key === 'ArrowUp';
    const step = next ? stops.find(([t]) => t > time+.01) : [...stops].reverse().find(([t]) => t < time-.01);
    if (step) seek(step[0]);
  };
  function scheduleStart() {
    clearTimeout(autoplay);
    if (pendingStart && !document.hidden) autoplay = setTimeout(start,550);
  }
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && playing) pause();
    else scheduleStart();
  });
  compact.addEventListener('change',render);
  reduced.addEventListener('change', () => { if (reduced.matches) seek(finish); });

  function showDialog(body) {
    resumeAfter = playing && time < finish;
    pause();
    $('info').replaceChildren(body);
    detail.showModal();
    detail.scrollTop = 0;
  }
  function showRecord(p) {
    const body = document.createElement('div');
    body.innerHTML = '<h2 id="modalTitle">' + p.name + '</h2><p class="source">' + p.seat +
      ' · ' + money(p.gain/1e7,2,true) + ' crore</p>' +
      '<table><thead><tr><th>Filing</th><th>Party</th><th>Result</th><th>Declared assets</th></tr></thead><tbody>' +
      p.points.map(x => '<tr><td><a target="_blank" rel="noopener" href="' + sourceUrl(x) + '">' + x.year +
        (x.year !== x.folder ? '¹' : '') + '</a></td><td>' + x.party + '</td><td>' + (x.won ? 'Won' : 'Lost') +
        '</td><td>' + price(x.rupees) + '</td></tr>').join('') +
      '</tbody></table><p class="small">Years link to MyNeta.' +
      (p.points.some(x => x.year !== x.folder) ? ' ¹ By-election.' : '') + '</p>';
    const scans = p.points.filter(x => x.eci);
    if (scans.length) {
      const line = document.createElement('p');
      line.className = 'scans';
      line.append('Election Commission PDFs');
      for (const {year, eci} of scans) {
        const link = document.createElement('a');
        link.href = eci.url + '#page=' + parseInt(eci.pages, 10);
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = year + (/^\d+$/.test(eci.pages) ? ' p. ' : ' pp. ') + eci.pages;
        line.append(link);
      }
      body.append(line);
    }
    const history = p.last.id === 7433 ? $('sathanur') : $('earlier-' + p.last.id);
    if (history) body.append(history.content.cloneNode(true));
    const notes = {
      7674:'ADR flags a missing page for immovable assets in the 2008 filing. The increase may be overstated.',
      7994:'The Hebbal filings list Suresh B S in 2018 and Suresha B S in 2023. Both record the same party, constituency and father’s name, with the age advancing five years.',
      6018:'The last available Assembly filing is from 2018. No later value is assumed.'
    };
    if (notes[p.last.id]) {
      const note = document.createElement('p');
      note.className = 'small';
      note.textContent = notes[p.last.id];
      body.append(note);
    }
    showDialog(body);
  }

  $('coverage').onclick = () => {
    const period = $('period').content.cloneNode(true);
    period.querySelector('.history').replaceWith($('sathanur').content.cloneNode(true));
    showDialog(period);
  };
  $('sources').onclick = () => showDialog($('notes').content.cloneNode(true));
  detail.querySelector('.close').onclick = () => detail.close();
  detail.addEventListener('click', ev => {
    const b = detail.getBoundingClientRect();
    if (ev.target === detail && (ev.clientX < b.left || ev.clientX > b.right ||
        ev.clientY < b.top || ev.clientY > b.bottom)) detail.close();
  });
  detail.addEventListener('close', () => {if (resumeAfter && !document.hidden) start();});

  share.onclick = async () => {
    const url = document.querySelector('link[rel=canonical]').href;
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      try { await navigator.share({title:document.title,url}); return; }
      catch (e) { if (e.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      clearTimeout(shareTimeout);
      icon(share,'copied');
      text(share.querySelector('span'),'Copied');
      text($('announcement'),'Link copied');
      shareTimeout = setTimeout(() => {
        icon(share,'share');
        text(share.querySelector('span'),'Share');
      },2100);
    } catch {
      const body = document.createElement('div');
      body.innerHTML = '<h2 id="modalTitle">Share the race</h2><input readonly aria-label="Page link">';
      const field = body.querySelector('input');
      field.value = url;
      showDialog(body);
      field.select();
    }
  };
  share.title = 'Share or copy the page link';

  const sathanur = racers.find(p => p.last.id === 7433);
  if (location.hash === '#sathanur' && sathanur) {
    seek(finish);
    showRecord(sathanur);
  } else if (reduced.matches) seek(finish);
  else {
    render();
    updateButtons();
    scheduleStart();
  }
})();
