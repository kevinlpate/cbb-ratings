(function () {
  // Games tab: recent results (last 7 days with a final), each row opens the game page on the Teams tab.
  const n = (v) => (v === '' || v == null ? NaN : Number(v));
  const $ = (id) => document.getElementById(id);
  const f1 = d3.format('.1f');
  const pc = (p) => (Number.isNaN(p) ? '—' : p >= 99.5 ? '>99%' : p <= 0.5 ? '<1%' : Math.round(p) + '%');
  const pdate = d3.timeParse('%Y-%m-%d'), fday = d3.timeFormat('%a %b %-d');
  let days = [];

  function rows() {
    const G = dash.data('team_games'), T = dash.data('teams'), C = dash.data('current');
    if (G.status !== 'ok' || T.status !== 'ok' || C.status !== 'ok') return null;
    const name = {}, rank = {};
    T.data.forEach(r => { name[String(r.team_id)] = r.team; });
    C.data.forEach(r => { rank[String(r.team_id)] = n(r.rank); });
    const fin = G.data.filter(r => String(r.final) === 'True');
    const all = [...new Set(fin.map(r => r.date))].sort().reverse().slice(0, 7);
    if (all.join('|') !== days.join('|')) {
      days = all; const sel = $('rday'); const v = sel.value;
      sel.replaceChildren(new Option('Last 7 game days', ''), ...days.map(d => new Option(fday(pdate(d)), d))); sel.value = days.includes(v) ? v : '';
    }
    // flow numbers from the month files of those days (null entries while loading)
    const flow = {}; let loading = false;
    [...new Set(days.map(d => d.slice(5, 7)))].forEach(mo => {
      const st = dash.data('gd_2027_' + mo);
      if (st.status === 'ok') st.data.forEach(g => { flow[String(g.game_id)] = g; });
      else if (st.status === 'loading') loading = true;
    });
    const seen = new Set(), out = [];
    fin.filter(r => days.includes(r.date)).forEach(r => {
      if (seen.has(r.game_id)) return;
      const won = n(r.pts) > n(r.opp_pts);
      const w = won ? r : fin.find(x => x.game_id === r.game_id && String(x.team_id) === String(r.opp_id));
      if (!w) return;
      seen.add(r.game_id);
      const wid = String(w.team_id), lid = String(w.opp_id);
      const g = flow[String(r.game_id)] || {};
      out.push({
        game_id: r.game_id, date: r.date, wid, lid, W: name[wid] || wid, L: name[lid] || lid, rw: rank[wid], rl: rank[lid],
        ws: n(w.pts), ls: n(w.opp_pts), site: w.site, pw: n(w.prob), swing: n(g.swing), per: n(g.periods),
      });
    });
    return { out, loading };
  }

  function openGame(r) {
    const go = () => {
      const tb = document.querySelector('.tabs button[data-t="teams"]'); if (tb) tb.click();
      const ts = $('tseason'); if (ts && ts.value !== 'cur') { ts.value = 'cur'; ts.dispatchEvent(new Event('input')); }
      const sel = $('tsel'); if (sel) { sel.value = r.W; sel.dispatchEvent(new Event('input')); }
      if (window.pnpGame) window.pnpGame.open({ season: 2027, game_id: r.game_id, team_id: r.wid });
    };
    go();
  }

  function draw() {
    const tb = document.querySelector('#recent-table tbody'); if (!tb) return;
    const R = rows(); if (!R) return;
    const day = $('rday').value, sk = $('rsort').value, q = $('rq').value.trim().toLowerCase(), up = $('rfilter').value;
    let v = R.out.filter(r => (!day || r.date === day) && (!q || (r.W + ' ' + r.L).toLowerCase().includes(q)));
    if (up === 'upset') v = v.filter(r => r.pw < 40);
    if (up === 'close') v = v.filter(r => Math.abs(r.ws - r.ls) <= 5 || r.per > 2);
    const key = { date: (a, b) => b.date.localeCompare(a.date) || (b.swing || 0) - (a.swing || 0),
      swing: (a, b) => (Number.isNaN(b.swing) ? -1 : b.swing) - (Number.isNaN(a.swing) ? -1 : a.swing),
      upset: (a, b) => a.pw - b.pw }[sk];
    v.sort(key);
    const rk = (x) => (Number.isFinite(x) ? 'No. ' + x + ' ' : '');
    $('rcount').textContent = v.length + (v.length === 1 ? ' game' : ' games') + (R.loading ? ' (loading excitement…)' : '') + '. Click a game for its page.';
    tb.replaceChildren(...v.slice(0, 400).map(r => {
      const tr = document.createElement('tr'); tr.className = 'click'; tr.tabIndex = 0; tr.dataset.key = r.game_id;
      tr.title = 'Open the game page';
      tr.addEventListener('click', () => openGame(r)); tr.addEventListener('keydown', e => { if (e.key === 'Enter') openGame(r); });
      const cell = (t, c) => { const td = document.createElement('td'); if (c) td.className = c; td.textContent = t; tr.append(td); };
      cell(window.matchMedia('(max-width: 720px)').matches ? d3.timeFormat('%-m/%-d')(pdate(r.date)) : fday(pdate(r.date)), 'l');
      cell(rk(r.rw) + r.W + ' ' + r.ws + ', ' + rk(r.rl) + r.L + ' ' + r.ls
        + (r.per > 2 ? ' · ' + (r.per === 3 ? 'OT' : (r.per - 2) + 'OT') : '')
        + ' · ' + (r.site === 'H' ? 'at ' + r.W : r.site === 'A' ? 'at ' + r.L : 'neutral'), 'l wrap');
      cell(pc(r.pw) + (r.pw < 40 ? ' ⚑' : ''), r.pw < 40 ? 'up' : '');
      cell(Number.isNaN(r.swing) ? '—' : f1(r.swing), 'hide-narrow');
      return tr;
    }));
  }
  ['rday', 'rsort', 'rfilter', 'rq'].forEach(id => $(id).addEventListener('input', draw));
  document.querySelectorAll('.tabs button').forEach(b => b.addEventListener('click', () => setTimeout(draw, 0)));
  dash.onData(draw);
})();
