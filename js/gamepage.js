(function () {
  // Game page: opened by clicking a game in the Teams tab schedule (window.pnpGame.open).
  const n = (v) => (v === '' || v == null ? NaN : Number(v));
  const $ = (id) => document.getElementById(id);
  const f1 = d3.format('.1f'), f0 = d3.format(',.0f');
  const sg = (v) => (Number.isNaN(v) ? '—' : (v > 0 ? '+' : v < 0 ? '−' : '') + f1(Math.abs(v)));
  const pc = (p) => (Number.isNaN(p) ? '—' : p >= 99.5 ? '>99%' : p <= 0.5 ? '<1%' : Math.round(p) + '%');
  const CUT = [[97, 'A+'], [92, 'A'], [87, 'A-'], [80, 'B+'], [70, 'B'], [62, 'B-'], [54, 'C+'], [42, 'C'], [34, 'C-'], [25, 'D+'], [15, 'D'], [8, 'D-']];
  const grade = (p) => { if (Number.isNaN(p)) return '—'; for (const [c, g] of CUT) if (p >= c) return g; return 'F'; };
  const NOW_S = 2027;
  const SEASON = (s) => (s - 1) + '-' + String(s).slice(2);
  const pdate = d3.timeParse('%Y-%m-%d'), fdate = d3.timeFormat('%a, %b %-d, %Y');
  let cur = null;                                         // {season, game_id, team_id}

  const setText = (id, t) => { const el = $(id); if (el) el.textContent = t; };
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

  function games(s) { const st = dash.data(s === NOW_S ? 'team_games' : 'team_games_' + s); return st.status === 'ok' ? st.data : st.status === 'loading' ? null : []; }
  function info(s) {                                      // {by: team_id -> {team, rank, net}}
    if (s === NOW_S) {
      const c = dash.data('current'); if (c.status !== 'ok') return null;
      const by = {}; c.data.forEach(r => { by[String(r.team_id)] = { team: r.team, rank: n(r.rank), net: n(r.adj_o) - n(r.adj_d) }; });
      const t = dash.data('teams'); if (t.status === 'ok') t.data.forEach(r => { const b = by[String(r.team_id)]; if (b) b.team = r.team; });
      return { by };
    }
    const st = dash.data('team_seasons'); if (st.status !== 'ok') return null;
    const by = {}; st.data.filter(r => Number(r.season) === s).forEach(r => { by[String(r.team_id)] = { team: r.team, rank: n(r.rank), net: n(r.adj_o) - n(r.adj_d) }; });
    return { by };
  }
  function chunk(kind, date) {                            // gd_/gp_ month file for this season; null while loading
    const st = dash.data(kind + '_' + NOW_S + '_' + date.slice(5, 7));
    return st.status === 'ok' ? st.data : st.status === 'loading' ? null : [];
  }

  // ---- win probability chart ----
  const clock = (e) => {
    const mmss = (s) => Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0');
    if (e < 1200) return '1st half ' + mmss(1200 - e);
    if (e < 2400) return '2nd half ' + mmss(2400 - e);
    const k = Math.floor((e - 2400) / 300); return (k ? (k + 1) + 'OT ' : 'OT ') + mmss(300 - (e - 2400 - 300 * k));
  };
  function chart(box, pts, flip, names, pre) {
    box.replaceChildren();
    const W = Math.max(280, box.clientWidth || 600), H = 230, M = { l: 38, r: 12, t: 12, b: 26 };
    const xmax = Math.max(2400, pts[pts.length - 1].e);
    const x = d3.scaleLinear().domain([0, xmax]).range([M.l, W - M.r]);
    const y = d3.scaleLinear().domain([0, 100]).range([H - M.b, M.t]);
    const svg = d3.select(box).append('svg').attr('width', W).attr('height', H).attr('role', 'img')
      .attr('aria-label', 'Win probability for ' + names[0] + ' through the game');
    [0, 25, 50, 75, 100].forEach(v => {
      svg.append('line').attr('class', v === 50 ? 'zero' : 'grid').attr('x1', M.l).attr('x2', W - M.r).attr('y1', y(v)).attr('y2', y(v));
      svg.append('text').attr('class', 'ax').attr('x', M.l - 6).attr('y', y(v) + 4).attr('text-anchor', 'end').text(v + '%');
    });
    const marks = [[0, 'Tip'], [1200, 'Half'], [2400, xmax > 2400 ? 'OT' : 'End']];
    for (let e = 2700; e <= xmax; e += 300) marks.push([e, e === xmax ? 'End' : (e - 2400) / 300 + 1 + 'OT']);
    marks.forEach(([e, t]) => {
      if (e > 0 && e < xmax) svg.append('line').attr('class', 'grid').attr('x1', x(e)).attr('x2', x(e)).attr('y1', M.t).attr('y2', H - M.b);
      svg.append('text').attr('class', 'ax').attr('x', x(e)).attr('y', H - 8).attr('text-anchor', e === 0 ? 'start' : e === xmax ? 'end' : 'middle').text(t);
    });
    const v = (p) => (flip ? 100 - p.w : p.w);
    const line = d3.line().x(p => x(p.e)).y(p => y(v(p))).curve(d3.curveStepAfter);
    svg.append('path').datum(pts).attr('class', 'wpline').attr('d', line);
    if (Number.isFinite(pre)) {
      svg.append('circle').attr('class', 'wppre').attr('cx', x(0)).attr('cy', y(pre)).attr('r', 4)
        .append('title').text('Our published pregame chance: ' + pc(pre));
    }
    const rule = svg.append('line').attr('class', 'wprule').attr('y1', M.t).attr('y2', H - M.b).style('display', 'none');
    const dot = svg.append('circle').attr('class', 'wpdot').attr('r', 3.5).style('display', 'none');
    const out = $('gp-hover');
    const show = (p) => {
      rule.attr('x1', x(p.e)).attr('x2', x(p.e)).style('display', null); dot.attr('cx', x(p.e)).attr('cy', y(v(p))).style('display', null);
      const a = flip ? p.a : p.h, b = flip ? p.h : p.a;
      out.textContent = (p.e === 0 ? 'Tip-off' : clock(p.e)) + ': ' + names[0] + ' ' + a + ', ' + names[1] + ' ' + b + ' — ' + names[0] + ' ' + pc(v(p));
    };
    const bis = d3.bisector(p => p.e).right;
    svg.append('rect').attr('x', M.l).attr('y', M.t).attr('width', W - M.l - M.r).attr('height', H - M.t - M.b).attr('fill', 'transparent')
      .on('pointermove', (ev) => { const [mx] = d3.pointer(ev); const i = Math.max(0, bis(pts, x.invert(mx)) - 1); show(pts[i]); })
      .on('pointerleave', () => { rule.style('display', 'none'); dot.style('display', 'none'); out.textContent = 'Point at the chart to see the score and chance at any moment.'; });
    out.textContent = 'Point at the chart to see the score and chance at any moment.';
  }

  // ---- tables ----
  function teamLine(r) {
    const poss = n(r.poss), fga = n(r.fga);
    return {
      pts: n(r.pts), poss, ppp: 100 * n(r.pts) / poss, efg: 100 * (n(r.fgm) + 0.5 * n(r.tpm)) / fga, to: 100 * n(r.tov) / poss,
      or: 100 * n(r.orb) / (n(r.orb) + n(r.o_drb)), ftr: 100 * n(r.fta) / fga, tpr: 100 * n(r.tpa) / fga,
    };
  }
  function fillTable(tb, rows) {
    tb.replaceChildren(...rows.map(cells => { const tr = el('tr'); cells.forEach(([t, c]) => tr.append(el('td', c || '', t))); return tr; }));
  }
  function playerTable(wrap, name, P) {
    const h = el('h3', 'sub-h', name); const sc = el('div', 'scroll'); sc.style.maxHeight = 'none';
    const t = el('table'); t.className = 'gp-players';
    const head = [['Player', 'l'], ['Min', 'hide-narrow'], ['Pts'], ['FG', 'hide-narrow'], ['3PT', 'hide-narrow'], ['FT', 'hide-narrow'], ['Reb'], ['Ast'],
      ['Stl', 'hide-narrow'], ['Blk', 'hide-narrow'], ['TO', 'hide-narrow'], ['PF', 'hide-narrow'], ['+/−', 'hide-narrow'], ['TS%', 'hide-narrow'],
      ['Usg%', 'hide-narrow'], ['Game score', 'hide-narrow'], ['Adj. score'], ['Grade']];
    const thr = el('tr'); head.forEach(([x, c]) => thr.append(el('th', c || '', x))); const th = el('thead'); th.append(thr); t.append(th);
    const tb = el('tbody');
    const rows = P.slice().sort((a, b) => (n(b.starter) - n(a.starter)) || (n(b.mins) - n(a.mins)));
    const cellsOf = (p) => [[p.name + (n(p.starter) ? ' *' : ''), 'l team'], [f0(n(p.mins)), 'hide-narrow'], [f0(n(p.pts))],
      [p.fgm + '-' + p.fga, 'hide-narrow'], [p.tpm + '-' + p.tpa, 'hide-narrow'], [p.ftm + '-' + p.fta, 'hide-narrow'],
      [f0(n(p.oreb) + n(p.dreb))], [f0(n(p.ast))], [f0(n(p.stl)), 'hide-narrow'], [f0(n(p.blk)), 'hide-narrow'], [f0(n(p.tov)), 'hide-narrow'],
      [f0(n(p.pf)), 'hide-narrow'], [p.pm === '' ? '—' : (n(p.pm) > 0 ? '+' : n(p.pm) < 0 ? '−' : '') + Math.abs(n(p.pm)), 'hide-narrow'],
      [p.ts === '' ? '—' : f1(n(p.ts)), 'hide-narrow'], [p.usg === '' ? '—' : f1(n(p.usg)), 'hide-narrow'], [f1(n(p.gmsc)), 'hide-narrow'], [p.gmsc_adj === '' || p.gmsc_adj == null ? '—' : f1(n(p.gmsc_adj))], [null, 'gcell', p]];
    rows.forEach(p => {
      const tr = el('tr');
      cellsOf(p).forEach(([x, c, pp]) => {
        const td = el('td', c || '');
        if (c === 'gcell') { const g = n(pp.gs_pct); if (Number.isNaN(g)) td.textContent = '—'; else { const s = el('span', 'grade sm g' + grade(g)[0], grade(g)); s.title = f0(g) + 'th percentile of adjusted game scores this season (player-games with 10+ minutes)'; td.append(s); } }
        else td.textContent = x;
        tr.append(td);
      });
      tb.append(tr);
    });
    const S = (k) => d3.sum(P, p => n(p[k]));
    const tot = el('tr', 'gp-tot');
    [['Team', 'l team'], [f0(S('mins')), 'hide-narrow'], [f0(S('pts'))], [S('fgm') + '-' + S('fga'), 'hide-narrow'], [S('tpm') + '-' + S('tpa'), 'hide-narrow'],
      [S('ftm') + '-' + S('fta'), 'hide-narrow'], [f0(S('oreb') + S('dreb'))], [f0(S('ast'))], [f0(S('stl')), 'hide-narrow'], [f0(S('blk')), 'hide-narrow'],
      [f0(S('tov')), 'hide-narrow'], [f0(S('pf')), 'hide-narrow'], ['', 'hide-narrow'], ['', 'hide-narrow'], ['', 'hide-narrow'], ['', 'hide-narrow'], [''], ['']]
      .forEach(([x, c]) => tot.append(el('td', c || '', x)));
    tb.append(tot); t.append(tb); sc.append(t); wrap.append(h, sc);
  }

  function draw() {
    const card = $('game-card'); if (!card) return;
    const empty = $('gp-empty'), body = $('gp-body');
    if (!cur) { empty.hidden = false; body.hidden = true; return; }
    empty.hidden = true; body.hidden = false;
    const G = games(cur.season), I = info(cur.season);
    if (G === null || !I) { setText('gp-title', 'Loading…'); return; }
    const pair = G.filter(r => String(r.game_id) === String(cur.game_id));
    const me = pair.find(r => String(r.team_id) === String(cur.team_id)) || pair[0];
    if (!me) { setText('gp-title', 'Game not found'); return; }
    const op = pair.find(r => r !== me && String(r.team_id) === String(me.opp_id));
    const nm = (id) => ((I.by[String(id)] || {}).team) || String(id);
    const A = nm(me.team_id), B = nm(me.opp_id);
    const fin = String(me.final) === 'True' || me.final === true;
    const site = me.site === 'H' ? 'at ' + A : me.site === 'A' ? 'at ' + B : 'neutral site';
    const prob = n(me.prob), pm = n(me.pred_margin);
    const fav = pm >= 0 ? A : B;
    setText('gp-title', fin ? (n(me.pts) > n(me.opp_pts) ? A + ' ' + me.pts + ', ' + B + ' ' + me.opp_pts : B + ' ' + me.opp_pts + ', ' + A + ' ' + me.pts) : me.site === 'H' ? B + ' at ' + A : me.site === 'A' ? A + ' at ' + B : A + ' vs. ' + B);
    const gd = fin && cur.season === NOW_S ? chunk('gd', me.date) : [];
    const grow = gd ? gd.find(r => String(r.game_id) === String(me.game_id)) : null;
    const per = grow ? n(grow.periods) : NaN;
    setText('gp-sub', fdate(pdate(me.date)) + (/\d/.test(me.time_et || '') && !fin ? ', ' + me.time_et + ' ET' : '') + ' · ' + site + (fin ? ' · Final' + (per > 2 ? (per === 3 ? '/OT' : '/' + (per - 2) + 'OT') : '') : '') + ' · ' + SEASON(cur.season));
    // pregame line and result
    let line = '';
    if (Number.isFinite(pm)) {
      const fp = pm >= 0 ? prob : 100 - prob;
      line = (fin ? (cur.season === NOW_S ? 'Our pregame line (published the morning of the game): ' : 'Our pregame line (walk-forward: made with only earlier games): ') : 'Our line as of this morning: ')
        + fav + ' by ' + f1(Math.abs(pm)) + ', ' + pc(fp) + ' to win.';
      if (fin) {
        const mg = n(me.pts) - n(me.opp_pts), W = mg > 0 ? A : B, wp = mg > 0 ? prob : 100 - prob;
        line += ' ' + W + ' won by ' + Math.abs(mg) + (wp < 50 ? ' as a ' + pc(wp) + ' underdog.' : ', as expected.');
      }
    } else line = 'No pregame line on record for this game.';
    setText('gp-line', line + (fin ? '' : ' The win probability chart and box scores fill in after the game.') + ' Projections, not betting advice.');
    // win probability
    const wpw = $('gp-wp-wrap');
    if (gd === null) { wpw.hidden = false; $('gp-wp').replaceChildren(); setText('gp-hover', 'Loading play-by-play…'); }
    else if (grow && grow.wp) {
      wpw.hidden = false;
      const pts = String(grow.wp).split('|').map(s => { const [e, w, h, a] = s.split(':').map(Number); return { e, w, h, a }; });
      const flip = String(grow.home_id) !== String(me.team_id);
      const preHome = n(grow.pre_prob_home);
      chart($('gp-wp'), pts, flip, [A, B], flip ? 100 - preHome : preHome);
      const winA = n(me.pts) > n(me.opp_pts), W = winA ? A : B;
      const lead = (id) => n(String(grow.home_id) === String(id) ? grow.home_max_lead : grow.away_max_lead);
      $('gp-flow').replaceChildren(...[
        ['Excitement', f1(n(grow.swing)), 'total movement in the win probability line (1.0 = 100 points); median game about 2.7'],
        ['In doubt', f0(n(grow.tension)) + '%', 'share of the game with neither team above 80%'],
        ['Comeback', pc(n(grow.winner_low)), W + '\'s lowest chance at any point'],
        ['Lead changes', f0(n(grow.lead_changes)), f0(n(grow.ties)) + ' ties'],
        ['Largest lead', A + ' ' + f0(lead(me.team_id)), B + ' ' + f0(lead(me.opp_id))],
      ].map(([l, b, s]) => { const t = el('div', 'tile'); t.append(el('div', 'label', l), el('div', 'mid', b), el('div', 'sub', s)); return t; }));
      setText('gp-wp-note', 'Line = ' + A + '\'s chance to win, play by play, from our pregame margin and the live score: the pregame edge fades as the clock runs down and the scoreboard takes over (fitted to this season\'s games through Dec 1). The dot at tip-off is the chance we published that morning; the line starts a little closer to 50% because early-season pregame odds have run slightly hot. Plays: ' + (grow.plays_src === 'ESPN' ? 'ESPN game summary' : 'ESPN via hoopR') + '.');
    } else {
      wpw.hidden = !fin;
      $('gp-wp').replaceChildren(); $('gp-flow').replaceChildren(); setText('gp-hover', '');
      setText('gp-wp-note', !fin ? '' : cur.season !== NOW_S ? 'Win probability charts and player box scores are for 2026-27 games.' : 'Play-by-play for this game isn\'t available yet (it usually posts within a day or two).');
    }
    // team box
    const tw = $('gp-team-wrap');
    if (fin && op && Number.isFinite(n(me.poss))) {
      tw.hidden = false;
      const rowsOf = [[A, me, op], [B, op, me]].map(([name, r, o]) => {
        const L = teamLine(r); const mg = n(r.pts) - n(r.opp_pts); const exp = n(r.pred_margin);
        const delta = mg - exp, d100 = 100 * delta / n(r.poss), net = (I.by[String(r.team_id)] || {}).net;
        return { name, L, delta, d100, gr: net + d100, net };
      });
      fillTable(document.querySelector('#gp-team tbody'), rowsOf.map(x => [[x.name, 'l team'], [f0(x.L.pts)], [f1(x.L.poss), 'hide-narrow'], [f1(x.L.ppp)],
        [f1(x.L.efg), 'hide-narrow'], [f1(x.L.to), 'hide-narrow'], [f1(x.L.or), 'hide-narrow'], [f1(x.L.ftr), 'hide-narrow'], [f1(x.L.tpr), 'hide-narrow'], [Number.isFinite(x.delta) ? sg(x.delta) : '—'], [Number.isFinite(x.gr) ? sg(x.gr) : '—']]));
      const best = rowsOf[0];
      setText('gp-team-note', 'Four factors from the ESPN box score. Vs. line = actual margin minus our pregame margin. Game rating = the team\'s ' + (cur.season === NOW_S ? 'current' : 'end-of-season') + ' net rating plus how far it beat or missed our line per 100 possessions: the level it played at in this one game. '
        + (Number.isFinite(best.gr) ? A + ' played like a ' + sg(best.gr) + ' team (season ' + sg(best.net) + ').' : ''));
    } else tw.hidden = true;
    // players
    const pw = $('gp-players'); pw.replaceChildren();
    const gp = fin && cur.season === NOW_S ? chunk('gp', me.date) : [];
    if (gp === null) pw.append(el('p', 'note', 'Loading box score…'));
    else {
      const P = gp.filter(p => String(p.game_id) === String(me.game_id));
      if (P.length) {
        [[me.team_id, A], [me.opp_id, B]].forEach(([id, name]) => playerTable(pw, name, P.filter(p => String(p.team_id) === String(id))));
        const nopm = P.every(p => p.pm === '');
        pw.append(el('p', 'note', '* = starter. Game score (Hollinger): points + 0.4 FGM − 0.7 FGA − 0.4 missed FT + 0.7 OReb + 0.3 DReb + steals + 0.7 assists + 0.7 blocks − 0.4 fouls − turnovers; a typical starter\'s night is about 7. Adj. score = game score corrected for the opponent\'s defense, its pace and home/road, in this player\'s minutes (from how those move players\' game scores this season; today\'s ratings). Grade = percentile of the adjusted score among all 2026-27 player-games with 10+ minutes (one game is a small sample). The box score itself is as played. TS% = points / (2 × (FGA + 0.44 FTA)). Usg% = share of team plays used while on the floor. +/− = team points minus opponent points while on the floor, from play-by-play substitutions'
          + (nopm ? ' (not shown for this game: the substitution log doesn\'t add up).' : '.')));
      } else if (fin && cur.season === NOW_S) pw.append(el('p', 'note', 'Player box score not available yet.'));
    }
  }

  window.pnpGame = {
    open(o) { cur = Object.assign({}, o, { season: Number(o.season) }); draw(); const c = $('game-card'); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    clear() { cur = null; draw(); },
  };
  const back = $('gp-back');
  if (back) back.addEventListener('click', () => { const t = $('team-sched'); cur = null; draw(); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  ['tsel', 'tseason'].forEach(id => { const e = $(id); if (e) e.addEventListener('input', () => { cur = null; draw(); }); });
  let rw; window.addEventListener('resize', () => { clearTimeout(rw); rw = setTimeout(draw, 150); });
  dash.onData(draw);
  draw();
})();
