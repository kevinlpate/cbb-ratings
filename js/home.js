(function () {
  // Ratings tab header + cards, built each morning from the in-season data (current ratings, game log, next 7 days,
  // game-page flow numbers), so the words follow the season instead of the preseason.
  const n = (v) => (v === '' || v == null ? NaN : Number(v));
  const $ = (id) => document.getElementById(id);
  const f0 = d3.format(',.0f'), f1 = d3.format('.1f');
  const sg = (v) => (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v));
  const pc = (p) => (p >= 99.5 ? '>99%' : p <= 0.5 ? '<1%' : Math.round(p) + '%');
  const pdate = d3.timeParse('%Y-%m-%d'), fmd = d3.timeFormat('%b %-d');
  const SIGMA = 10.62;
  const phi = (x) => { const t = 1 / (1 + 0.2316419 * Math.abs(x)); const d = 0.3989423 * Math.exp(-x * x / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274)))); return x > 0 ? 1 - p : p; };
  // same game score as the Games tab
  const gscore = (rw, rs, N, p) => { const q = (r) => 1 - (r - 1) / (N - 1); const qual = 0.8 * q(rw) + 0.2 * q(rs);
    return 100 * Math.pow(Math.max(qual, 0), 2) * Math.sqrt(Math.max(4 * p * (1 - p), 0)); };
  const parseGame = (s) => { for (const k of [' at ', ' vs. ']) { const i = s.indexOf(k); if (i > 0) return { away: s.slice(0, i), home: s.slice(i + k.length), sep: k.trim() }; } return null; };

  function tile(id, label, big, sub, onClick) {
    const t = $(id); if (!t) return;
    t.querySelector('.label').textContent = label; t.querySelector('.big').textContent = big; t.querySelector('.sub').textContent = sub;
    t.querySelector('.big').classList.remove('dash-skeleton'); t.querySelector('.big').classList.toggle('sm', big.length > 22);
    t.classList.toggle('click', !!onClick); t.onclick = onClick || null; t.tabIndex = onClick ? 0 : -1;
    t.onkeydown = onClick ? (e) => { if (e.key === 'Enter') onClick(); } : null;
    t.title = onClick ? 'Open the game page' : '';
  }
  function openGame(gid, tid, teamName) {
    const tb = document.querySelector('.tabs button[data-t="teams"]'); if (tb) tb.click();
    const ts = $('tseason'); if (ts && ts.value !== 'cur') { ts.value = 'cur'; ts.dispatchEvent(new Event('input')); }
    const sel = $('tsel'); if (sel) { sel.value = teamName; sel.dispatchEvent(new Event('input')); }
    if (window.pnpGame) window.pnpGame.open({ season: 2027, game_id: gid, team_id: tid });
  }

  function draw() {
    const C = dash.data('current'), G = dash.data('team_games'), T = dash.data('teams');
    if (C.status !== 'ok' || G.status !== 'ok') return;
    const short = {}; if (T.status === 'ok') T.data.forEach(r => { short[String(r.team_id)] = r.team; });
    const cur = C.data.map(r => ({ ...r, rank: n(r.rank), pre: n(r.pre_rank), elo: n(r.elo), em: n(r.adj_em), w: n(r.wins), l: n(r.losses) }))
      .filter(r => Number.isFinite(r.rank)).sort((a, b) => a.rank - b.rank);
    const nm = (r) => short[String(r.team_id)] || r.team;
    const byId = {}; cur.forEach(r => { byId[String(r.team_id)] = r; });
    const N = cur.length;
    const fin = G.data.filter(r => String(r.final) === 'True');
    const lastDay = d3.max(fin, r => r.date);
    const games = new Set(fin.map(r => r.game_id)).size;
    // favorite's record (each game once: the row whose team was favored)
    let favW = 0, favN = 0; fin.forEach(r => { const p = n(r.prob); if (p > 50) { favN++; if (n(r.pts) > n(r.opp_pts)) favW++; } });
    const [a, b] = cur;
    $('home-title').textContent = "2026-27 men's college basketball ratings";
    const take = $('takeaway'); take.classList.remove('dash-skeleton');
    take.textContent = `Through ${lastDay ? fmd(pdate(lastDay)) : 'today'}: ${nm(a)} is No. 1 (${a.w}-${a.l}, ${sg(a.em)} per 100 possessions), ${f0(a.elo - b.elo)} ELO ahead of ${nm(b)}. `
      + `${f0(games)} D1 games played; the favorite has won ${favN ? Math.round(100 * favW / favN) : '—'}% of them. Ratings and every card below update each morning.`;

    // 1. No. 1 today
    tile('tile-top', 'No. 1 today', nm(a), `${a.w}-${a.l} · ${sg(a.em)} per 100 better than average · No. ${a.pre} in the preseason`);
    // 2 / 3. biggest climb / drop since the preseason (rank spots; ties broken by ELO change)
    const mv = cur.filter(r => Number.isFinite(r.pre)).map(r => ({ ...r, d: r.pre - r.rank, de: n(r.elo_change) }));
    const up = mv.slice().sort((x, y) => y.d - x.d || y.de - x.de)[0], dn = mv.slice().sort((x, y) => x.d - y.d || x.de - y.de)[0];
    if (up) tile('tile-riser', 'Biggest climb since the preseason', nm(up), `No. ${up.pre} → No. ${up.rank} · ${up.w}-${up.l} · ELO ${(up.de > 0 ? '+' : '') + f0(up.de)} since the preseason`);
    if (dn) tile('tile-faller', 'Biggest drop since the preseason', nm(dn), `No. ${dn.pre} → No. ${dn.rank} · ${dn.w}-${dn.l} · ELO ${(dn.de > 0 ? '+' : dn.de < 0 ? '−' : '') + f0(Math.abs(dn.de))} since the preseason`);
    // 4. upset of the week: lowest morning-of chance for a winner, last 7 days with finals
    const days7 = [...new Set(fin.map(r => r.date))].sort().reverse().slice(0, 7);
    const wk = fin.filter(r => days7.includes(r.date) && n(r.pts) > n(r.opp_pts) && Number.isFinite(n(r.prob)));
    const ups = wk.slice().sort((x, y) => n(x.prob) - n(y.prob))[0];
    if (ups) {
      const W = byId[String(ups.team_id)], L = byId[String(ups.opp_id)];
      const site = ups.site === 'H' ? 'at home vs.' : ups.site === 'A' ? 'at' : 'vs.';
      tile('tile-upset', 'Upset of the week', W ? nm(W) : String(ups.team_id),
        `${pc(n(ups.prob))} chance, won ${ups.pts}-${ups.opp_pts} ${site} ${L ? 'No. ' + L.rank + ' ' + nm(L) : 'opponent'} · ${fmd(pdate(ups.date))}`,
        () => openGame(ups.game_id, ups.team_id, W ? nm(W) : ''));
    }
    // 5. game of the week: most win-probability movement (game-page data for those months)
    const flow = {}; let loading = false;
    [...new Set(days7.map(d => d.slice(5, 7)))].forEach(mo => { const st = dash.data('gd_2027_' + mo); if (st.status === 'ok') st.data.forEach(g => { if (days7.includes(g.date)) flow[g.game_id] = g; }); else if (st.status === 'loading') loading = true; });
    const best = Object.values(flow).filter(g => Number.isFinite(n(g.swing))).sort((x, y) => n(y.swing) - n(x.swing))[0];
    if (best) {
      const H = byId[String(best.home_id)], A = byId[String(best.away_id)];
      const hw = n(best.home_pts) > n(best.away_pts); const Wt = hw ? H : A, Lt = hw ? A : H;
      const per = n(best.periods); const ot = per > 2 ? (per === 3 ? ' (OT)' : ` (${per - 2}OT)`) : '';
      tile('tile-gotw', 'Game of the week', `${Wt ? nm(Wt) : ''} ${hw ? best.home_pts : best.away_pts}, ${Lt ? nm(Lt) : ''} ${hw ? best.away_pts : best.home_pts}${ot}`,
        `Excitement ${f1(n(best.swing))} (median game ≈ 2.7) · ${f0(n(best.lead_changes))} lead changes · winner's low ${pc(n(best.winner_low))} · ${fmd(pdate(best.date))}`,
        () => openGame(best.game_id, Wt ? Wt.team_id : best.home_id, Wt ? nm(Wt) : ''));
    } else tile('tile-gotw', 'Game of the week', loading ? 'Loading…' : '—', '');
    // 6. best game on the next slate (Games tab score)
    const X = dash.data('next7');
    if (X.status === 'ok' && X.data.length) {
      const day0 = X.data[0].day; const R = {}; cur.forEach(r => { R[r.team] = r.rank; });
      const sl = X.data.filter(r => r.day === day0).map(r => { const g = parseGame(String(r.game)); const m = n(r.margin); const p = phi(m / SIGMA);
        const ra = g ? R[g.away] : NaN, rh = g ? R[g.home] : NaN;
        return { ...r, g, ra, rh, p, sc: Number.isFinite(ra) && Number.isFinite(rh) && Number.isFinite(m) ? gscore(Math.max(ra, rh), Math.min(ra, rh), N, p) : NaN }; })
        .filter(r => Number.isFinite(r.sc)).sort((x, y) => y.sc - x.sc);
      const t = sl[0];
      if (t) tile('tile-next', `Best game ${/today/i.test(day0) ? 'today' : 'on ' + day0}`, `No. ${t.ra} ${short[byIdName(t.g.away)] || t.g.away} ${t.g.sep} No. ${t.rh} ${short[byIdName(t.g.home)] || t.g.home}`,
        `Game score ${Math.round(t.sc)} · ${t.favorite} ${t.win_prob} · ${t.time_et || ''} ET · ${sl.length} D1 games on the slate`);
      else tile('tile-next', 'Next slate', '—', 'No D1 games scheduled in the next 7 days');
    } else if (X.status !== 'loading') tile('tile-next', 'Next slate', '—', 'No D1 games scheduled in the next 7 days');
    function byIdName(full) { const r = cur.find(c => c.team === full); return r ? String(r.team_id) : ''; }
  }
  dash.onData(draw);
  draw();
})();
