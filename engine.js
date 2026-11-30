/* =====================================================================
   VORIX SCHACH – Regeln und Rechen-Kern („Engine")
   © 2026 Ibralox37 / VORIX – WE CREATE GAMES

   Diese Datei kennt alle Schach-Regeln (Rochade, en passant, Umwandlung,
   Matt, Patt, Remis) und kann selbst Züge ausrechnen. Sie wird zweimal
   benutzt: in der Seite (für die Regeln) und in einem Web Worker
   (für Bots und Analyse, damit die Seite nicht ruckelt).

   Geprüft wird sie mit „node pruefen.js" (Zug-Zähler „perft" gegen die
   bekannten Zahlen). Nach jeder Änderung hier: pruefen.js laufen lassen.

   Brett: 0x88. Feld = Reihe * 16 + Linie. a1 = 0, h1 = 7, a8 = 112.
   Figuren: 1 Bauer, 2 Springer, 3 Läufer, 4 Turm, 5 Dame, 6 König,
   Schwarz = +8.
   ===================================================================== */
(function (welt) {
'use strict';

const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
const DIR_N = [31, 33, 14, 18, -31, -33, -14, -18];
const DIR_B = [15, 17, -15, -17];
const DIR_R = [1, -1, 16, -16];
const DIR_K = [1, -1, 16, -16, 15, 17, -15, -17];
const WERT = [0, 100, 320, 330, 500, 900, 0];
const MATT = 30000, UNENDLICH = 32000;
const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const FEN_ZEICHEN = ' PNBRQK  pnbrqk';
const BUCHSTABE = ['', '', 'N', 'B', 'R', 'Q', 'K'];

/* ---------- Feld-Tabellen (aus Sicht von Weiß, oberste Zeile = 8. Reihe) ---------- */
const TAB = {
  1: [ 0,  0,  0,  0,  0,  0,  0,  0,
      50, 50, 50, 50, 50, 50, 50, 50,
      10, 10, 20, 30, 30, 20, 10, 10,
       5,  5, 10, 25, 25, 10,  5,  5,
       0,  0,  0, 20, 20,  0,  0,  0,
       5, -5,-10,  0,  0,-10, -5,  5,
       5, 10, 10,-20,-20, 10, 10,  5,
       0,  0,  0,  0,  0,  0,  0,  0],
  2: [-50,-40,-30,-30,-30,-30,-40,-50,
      -40,-20,  0,  0,  0,  0,-20,-40,
      -30,  0, 10, 15, 15, 10,  0,-30,
      -30,  5, 15, 20, 20, 15,  5,-30,
      -30,  0, 15, 20, 20, 15,  0,-30,
      -30,  5, 10, 15, 15, 10,  5,-30,
      -40,-20,  0,  5,  5,  0,-20,-40,
      -50,-40,-30,-30,-30,-30,-40,-50],
  3: [-20,-10,-10,-10,-10,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5, 10, 10,  5,  0,-10,
      -10,  5,  5, 10, 10,  5,  5,-10,
      -10,  0, 10, 10, 10, 10,  0,-10,
      -10, 10, 10, 10, 10, 10, 10,-10,
      -10,  5,  0,  0,  0,  0,  5,-10,
      -20,-10,-10,-10,-10,-10,-10,-20],
  4: [ 0,  0,  0,  0,  0,  0,  0,  0,
       5, 10, 10, 10, 10, 10, 10,  5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
      -5,  0,  0,  0,  0,  0,  0, -5,
       0,  0,  0,  5,  5,  0,  0,  0],
  5: [-20,-10,-10, -5, -5,-10,-10,-20,
      -10,  0,  0,  0,  0,  0,  0,-10,
      -10,  0,  5,  5,  5,  5,  0,-10,
       -5,  0,  5,  5,  5,  5,  0, -5,
        0,  0,  5,  5,  5,  5,  0, -5,
      -10,  5,  5,  5,  5,  5,  0,-10,
      -10,  0,  5,  0,  0,  0,  0,-10,
      -20,-10,-10, -5, -5,-10,-10,-20],
  6: [-30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -30,-40,-40,-50,-50,-40,-40,-30,
      -20,-30,-30,-40,-40,-30,-30,-20,
      -10,-20,-20,-20,-20,-20,-20,-10,
       20, 20,  0,  0,  0,  0, 20, 20,
       20, 30, 10,  0,  0, 10, 30, 20],
};
const TAB_KOENIG_ENDSPIEL =
     [-50,-40,-30,-20,-20,-30,-40,-50,
      -30,-20,-10,  0,  0,-10,-20,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 30, 40, 40, 30,-10,-30,
      -30,-10, 20, 30, 30, 20,-10,-30,
      -30,-30,  0,  0,  0,  0,-30,-30,
      -50,-30,-30,-30,-30,-30,-30,-50];
const FREIBAUER = [0, 8, 14, 24, 42, 70, 110, 0];      // Bonus nach Reihe (aus Sicht des Bauern)

// pstMg[figur * 128 + feld], Material schon eingerechnet
const pstMg = new Int16Array(16 * 128), pstEg = new Int16Array(16 * 128);
for (let typ = 1; typ <= 6; typ++) {
  for (let r = 0; r < 8; r++) for (let l = 0; l < 8; l++) {
    const feld = r * 16 + l, iw = (7 - r) * 8 + l, is = r * 8 + l;
    const egTab = typ === 6 ? TAB_KOENIG_ENDSPIEL : TAB[typ];
    pstMg[typ * 128 + feld] = WERT[typ] + TAB[typ][iw];
    pstEg[typ * 128 + feld] = WERT[typ] + egTab[iw];
    pstMg[(typ | 8) * 128 + feld] = WERT[typ] + TAB[typ][is];
    pstEg[(typ | 8) * 128 + feld] = WERT[typ] + egTab[is];
  }
}

/* ---------- Zufallszahlen für den Stellungs-Fingerabdruck (Zobrist) ---------- */
function zufall32(start) {
  let a = start >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) | 0;
  };
}
const zz = zufall32(20261130);
const zLo = new Int32Array(16 * 128), zHi = new Int32Array(16 * 128);
for (let i = 0; i < zLo.length; i++) { zLo[i] = zz(); zHi[i] = zz(); }
const zRochLo = new Int32Array(16), zRochHi = new Int32Array(16);
for (let i = 0; i < 16; i++) { zRochLo[i] = zz(); zRochHi[i] = zz(); }
const zEpLo = new Int32Array(128), zEpHi = new Int32Array(128);
for (let i = 0; i < 128; i++) { zEpLo[i] = zz(); zEpHi[i] = zz(); }
const zSeiteLo = zz(), zSeiteHi = zz();

const ROCH_MASKE = new Int8Array(128).fill(15);
ROCH_MASKE[0] = 13; ROCH_MASKE[4] = 12; ROCH_MASKE[7] = 14;
ROCH_MASKE[112] = 7; ROCH_MASKE[116] = 3; ROCH_MASKE[119] = 11;

const mk = (von, nach, um, art) => von | (nach << 7) | (um << 14) | (art << 17);
const feldName = s => 'abcdefgh'[s & 7] + ((s >> 4) + 1);
const feldVonName = n => (n.charCodeAt(0) - 97) + (n.charCodeAt(1) - 49) * 16;
const zugVon = m => m & 127, zugNach = m => (m >> 7) & 127, zugUm = m => (m >> 14) & 7, zugArt = m => m >> 17;
function uci(m) { return feldName(m & 127) + feldName((m >> 7) & 127) + (zugUm(m) ? ' nbrq'[zugUm(m) - 1] : ''); }

const TT_BITS = 19, TT_GROESSE = 1 << TT_BITS, TT_MASKE = TT_GROESSE - 1;

/* =====================================================================
   Ein Brett mit allem, was dazugehört
   ===================================================================== */
function Schach(startFen) {
  const brett = new Int8Array(128);
  const koenig = [4, 116];
  let seite = 0, rochade = 0, ep = -1, halb = 0, zugNr = 1, hLo = 0, hHi = 0;
  const uZug = [], uGeschl = [], uRoch = [], uEp = [], uHalb = [], uLo = [], uHi = [];

  /* ---------- FEN ---------- */
  function ladeFen(fen) {
    const t = String(fen || START_FEN).trim().split(/\s+/);
    if (t.length < 2) throw new Error('FEN unvollständig');
    brett.fill(0);
    uZug.length = uGeschl.length = uRoch.length = uEp.length = uHalb.length = uLo.length = uHi.length = 0;
    const reihen = t[0].split('/');
    if (reihen.length !== 8) throw new Error('FEN: 8 Reihen erwartet');
    let kw = 0, ks = 0;
    for (let i = 0; i < 8; i++) {
      let l = 0; const r = 7 - i;
      for (const c of reihen[i]) {
        if (c >= '1' && c <= '8') { l += +c; continue; }
        const f = FEN_ZEICHEN.indexOf(c);
        if (f < 1 || l > 7) throw new Error('FEN: unbekanntes Zeichen');
        brett[r * 16 + l] = f;
        if (f === 6) { koenig[0] = r * 16 + l; kw++; }
        if (f === 14) { koenig[1] = r * 16 + l; ks++; }
        l++;
      }
      if (l !== 8) throw new Error('FEN: Reihe hat nicht 8 Felder');
    }
    if (kw !== 1 || ks !== 1) throw new Error('FEN: jede Seite braucht genau einen König');
    seite = t[1] === 'b' ? 8 : 0;
    rochade = 0;
    const ro = t[2] || '-';
    if (ro.includes('K') && brett[4] === 6 && brett[7] === 4) rochade |= 1;
    if (ro.includes('Q') && brett[4] === 6 && brett[0] === 4) rochade |= 2;
    if (ro.includes('k') && brett[116] === 14 && brett[119] === 12) rochade |= 4;
    if (ro.includes('q') && brett[116] === 14 && brett[112] === 12) rochade |= 8;
    ep = -1;
    if (t[3] && /^[a-h][36]$/.test(t[3])) {
      const s = feldVonName(t[3]), b = s + (seite ? 16 : -16), eigener = P | seite;   // b = Feld des Bauern, der gerade zog
      if (brett[b] === (P | (seite ^ 8)) &&
          ((!((b + 1) & 0x88) && brett[b + 1] === eigener) || (!((b - 1) & 0x88) && brett[b - 1] === eigener))) ep = s;
    }
    halb = Math.max(0, parseInt(t[4], 10) || 0);
    zugNr = Math.max(1, parseInt(t[5], 10) || 1);
    hLo = 0; hHi = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const f = brett[s];
      if (f) { hLo ^= zLo[f * 128 + s]; hHi ^= zHi[f * 128 + s]; }
    }
    hLo ^= zRochLo[rochade]; hHi ^= zRochHi[rochade];
    if (ep >= 0) { hLo ^= zEpLo[ep]; hHi ^= zEpHi[ep]; }
    if (seite) { hLo ^= zSeiteLo; hHi ^= zSeiteHi; }
    if (angegriffen(koenig[(seite ^ 8) >> 3], seite)) throw new Error('FEN: die Seite, die nicht am Zug ist, steht im Schach');
  }
  function fen() {
    let t = '';
    for (let r = 7; r >= 0; r--) {
      let leer = 0;
      for (let l = 0; l < 8; l++) {
        const f = brett[r * 16 + l];
        if (!f) { leer++; continue; }
        if (leer) { t += leer; leer = 0; }
        t += FEN_ZEICHEN[f];
      }
      if (leer) t += leer;
      if (r) t += '/';
    }
    const ro = (rochade & 1 ? 'K' : '') + (rochade & 2 ? 'Q' : '') + (rochade & 4 ? 'k' : '') + (rochade & 8 ? 'q' : '');
    return t + (seite ? ' b ' : ' w ') + (ro || '-') + ' ' + (ep >= 0 ? feldName(ep) : '-') + ' ' + halb + ' ' + zugNr;
  }

  /* ---------- Angriffe ---------- */
  function angegriffen(feld, von) {            // Wird „feld" von der Farbe „von" (0 oder 8) angegriffen?
    let t, f;
    if (von === 0) {
      t = feld - 15; if (!(t & 0x88) && brett[t] === 1) return true;
      t = feld - 17; if (!(t & 0x88) && brett[t] === 1) return true;
    } else {
      t = feld + 15; if (!(t & 0x88) && brett[t] === 9) return true;
      t = feld + 17; if (!(t & 0x88) && brett[t] === 9) return true;
    }
    const sp = N | von, kg = K | von, lf = B | von, tm = R | von, dm = Q | von;
    for (let i = 0; i < 8; i++) {
      t = feld + DIR_N[i]; if (!(t & 0x88) && brett[t] === sp) return true;
      t = feld + DIR_K[i]; if (!(t & 0x88) && brett[t] === kg) return true;
    }
    for (let i = 0; i < 4; i++) {
      let d = DIR_B[i]; t = feld + d;
      while (!(t & 0x88)) { f = brett[t]; if (f) { if (f === lf || f === dm) return true; break; } t += d; }
      d = DIR_R[i]; t = feld + d;
      while (!(t & 0x88)) { f = brett[t]; if (f) { if (f === tm || f === dm) return true; break; } t += d; }
    }
    return false;
  }
  const imSchach = () => angegriffen(koenig[seite >> 3], seite ^ 8);

  /* ---------- Züge erzeugen (noch ohne Prüfung, ob der eigene König danach im Schach steht) ---------- */
  function erzeuge(nurSchlag) {
    const z = [], gegner = seite ^ 8;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const fig = brett[s];
      if (!fig || (fig & 8) !== seite) continue;
      const typ = fig & 7;
      if (typ === P) {
        const vor = seite ? -16 : 16, startR = seite ? 6 : 1, umR = seite ? 0 : 7;
        let t = s + vor;
        if (!(t & 0x88) && !brett[t]) {
          if ((t >> 4) === umR) {
            z.push(mk(s, t, Q, 0));
            if (!nurSchlag) z.push(mk(s, t, N, 0), mk(s, t, R, 0), mk(s, t, B, 0));
          } else if (!nurSchlag) {
            z.push(mk(s, t, 0, 0));
            if ((s >> 4) === startR && !brett[t + vor]) z.push(mk(s, t + vor, 0, 8));
          }
        }
        for (let k = -1; k <= 1; k += 2) {
          t = s + vor + k;
          if (t & 0x88) continue;
          const ziel = brett[t];
          if (ziel && (ziel & 8) === gegner) {
            if ((t >> 4) === umR) {
              z.push(mk(s, t, Q, 1));
              if (!nurSchlag) z.push(mk(s, t, N, 1), mk(s, t, R, 1), mk(s, t, B, 1));
            } else z.push(mk(s, t, 0, 1));
          } else if (t === ep) z.push(mk(s, t, 0, 3));
        }
      } else if (typ === N || typ === K) {
        const dirs = typ === N ? DIR_N : DIR_K;
        for (let i = 0; i < 8; i++) {
          const t = s + dirs[i];
          if (t & 0x88) continue;
          const ziel = brett[t];
          if (!ziel) { if (!nurSchlag) z.push(mk(s, t, 0, 0)); }
          else if ((ziel & 8) === gegner) z.push(mk(s, t, 0, 1));
        }
        if (typ === K && !nurSchlag) {
          if (seite === 0 && s === 4) {
            if ((rochade & 1) && !brett[5] && !brett[6] && !angegriffen(4, 8) && !angegriffen(5, 8) && !angegriffen(6, 8)) z.push(mk(4, 6, 0, 4));
            if ((rochade & 2) && !brett[3] && !brett[2] && !brett[1] && !angegriffen(4, 8) && !angegriffen(3, 8) && !angegriffen(2, 8)) z.push(mk(4, 2, 0, 4));
          } else if (seite === 8 && s === 116) {
            if ((rochade & 4) && !brett[117] && !brett[118] && !angegriffen(116, 0) && !angegriffen(117, 0) && !angegriffen(118, 0)) z.push(mk(116, 118, 0, 4));
            if ((rochade & 8) && !brett[115] && !brett[114] && !brett[113] && !angegriffen(116, 0) && !angegriffen(115, 0) && !angegriffen(114, 0)) z.push(mk(116, 114, 0, 4));
          }
        }
      } else {
        const dirs = typ === B ? DIR_B : typ === R ? DIR_R : DIR_K, n = dirs.length;
        for (let i = 0; i < n; i++) {
          const d = dirs[i];
          let t = s + d;
          while (!(t & 0x88)) {
            const ziel = brett[t];
            if (!ziel) { if (!nurSchlag) z.push(mk(s, t, 0, 0)); }
            else { if ((ziel & 8) === gegner) z.push(mk(s, t, 0, 1)); break; }
            t += d;
          }
        }
      }
    }
    return z;
  }

  /* ---------- Zug machen und zurücknehmen ---------- */
  function ziehe(m) {
    const von = m & 127, nach = (m >> 7) & 127, um = (m >> 14) & 7, art = m >> 17;
    const fig = brett[von];
    let geschl = brett[nach];
    uZug.push(m); uRoch.push(rochade); uEp.push(ep); uHalb.push(halb); uLo.push(hLo); uHi.push(hHi);
    hLo ^= zRochLo[rochade]; hHi ^= zRochHi[rochade];
    if (ep >= 0) { hLo ^= zEpLo[ep]; hHi ^= zEpHi[ep]; }
    if (art & 2) {
      const s = nach + (seite ? 16 : -16);
      geschl = brett[s]; brett[s] = 0;
      hLo ^= zLo[geschl * 128 + s]; hHi ^= zHi[geschl * 128 + s];
    } else if (geschl) { hLo ^= zLo[geschl * 128 + nach]; hHi ^= zHi[geschl * 128 + nach]; }
    uGeschl.push(geschl);
    brett[von] = 0; hLo ^= zLo[fig * 128 + von]; hHi ^= zHi[fig * 128 + von];
    const neu = um ? (um | seite) : fig;
    brett[nach] = neu; hLo ^= zLo[neu * 128 + nach]; hHi ^= zHi[neu * 128 + nach];
    if ((fig & 7) === K) {
      koenig[seite >> 3] = nach;
      if (art & 4) {
        let tv, tn;
        if ((nach & 7) === 6) { tv = nach + 1; tn = nach - 1; } else { tv = nach - 2; tn = nach + 1; }
        const turm = brett[tv];
        brett[tv] = 0; brett[tn] = turm;
        hLo ^= zLo[turm * 128 + tv] ^ zLo[turm * 128 + tn]; hHi ^= zHi[turm * 128 + tv] ^ zHi[turm * 128 + tn];
      }
    }
    rochade &= ROCH_MASKE[von] & ROCH_MASKE[nach];
    ep = -1;
    if (art & 8) {          // Doppelschritt: en passant nur merken, wenn ein gegnerischer Bauer daneben steht
      const gb = P | (seite ^ 8);
      if ((!((nach + 1) & 0x88) && brett[nach + 1] === gb) || (!((nach - 1) & 0x88) && brett[nach - 1] === gb)) ep = (von + nach) >> 1;
    }
    halb = ((fig & 7) === P || geschl) ? 0 : halb + 1;
    hLo ^= zRochLo[rochade]; hHi ^= zRochHi[rochade];
    if (ep >= 0) { hLo ^= zEpLo[ep]; hHi ^= zEpHi[ep]; }
    hLo ^= zSeiteLo; hHi ^= zSeiteHi;
    if (seite) zugNr++;
    seite ^= 8;
    if (angegriffen(koenig[(seite ^ 8) >> 3], seite)) { nimmZurueck(); return false; }
    return true;
  }
  function nimmZurueck() {
    const m = uZug.pop(), geschl = uGeschl.pop();
    seite ^= 8;
    if (m === 0) {            // Nullzug (nur in der Suche)
      rochade = uRoch.pop(); ep = uEp.pop(); halb = uHalb.pop(); hLo = uLo.pop(); hHi = uHi.pop();
      return;
    }
    if (seite) zugNr--;
    rochade = uRoch.pop(); ep = uEp.pop(); halb = uHalb.pop(); hLo = uLo.pop(); hHi = uHi.pop();
    const von = m & 127, nach = (m >> 7) & 127, um = (m >> 14) & 7, art = m >> 17;
    const fig = um ? (P | seite) : brett[nach];
    brett[von] = fig;
    if (art & 2) { brett[nach] = 0; brett[nach + (seite ? 16 : -16)] = geschl; }
    else brett[nach] = geschl;
    if ((fig & 7) === K) {
      koenig[seite >> 3] = von;
      if (art & 4) {
        if ((nach & 7) === 6) { brett[nach + 1] = brett[nach - 1]; brett[nach - 1] = 0; }
        else { brett[nach - 2] = brett[nach + 1]; brett[nach + 1] = 0; }
      }
    }
  }
  function nullZug() {
    uZug.push(0); uGeschl.push(0); uRoch.push(rochade); uEp.push(ep); uHalb.push(halb); uLo.push(hLo); uHi.push(hHi);
    if (ep >= 0) { hLo ^= zEpLo[ep]; hHi ^= zEpHi[ep]; }
    ep = -1; halb = 0;
    hLo ^= zSeiteLo; hHi ^= zSeiteHi;
    seite ^= 8;
  }
  function legaleZuege() {
    const alle = erzeuge(false), z = [];
    for (let i = 0; i < alle.length; i++) if (ziehe(alle[i])) { nimmZurueck(); z.push(alle[i]); }
    return z;
  }
  function perft(tiefe) {
    if (tiefe === 0) return 1;
    const z = erzeuge(false);
    let n = 0;
    for (let i = 0; i < z.length; i++) if (ziehe(z[i])) { n += perft(tiefe - 1); nimmZurueck(); }
    return n;
  }

  /* ---------- Spielstand ---------- */
  function wiederholungen() {        // Wie oft gab es genau diese Stellung schon (ohne die jetzige)?
    const n = uLo.length, grenze = Math.max(0, n - halb);
    let c = 0;
    for (let i = n - 2; i >= grenze; i -= 2) if (uLo[i] === hLo && uHi[i] === hHi) c++;
    return c;
  }
  function zuWenigMaterial() {
    let leichte = 0, laeuferFarben = 0, springer = 0;
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const t = brett[s] & 7;
      if (t === P || t === R || t === Q) return false;
      if (t === N) { leichte++; springer++; }
      if (t === B) { leichte++; laeuferFarben |= (((s >> 4) + (s & 7)) & 1) ? 1 : 2; }
    }
    if (leichte <= 1) return true;
    return springer === 0 && laeuferFarben !== 3;      // nur Läufer, alle auf derselben Feldfarbe
  }
  function status() {
    const z = legaleZuege();
    if (!z.length) return imSchach() ? { ende: true, grund: 'matt', sieger: seite ? 'w' : 's' } : { ende: true, grund: 'patt', sieger: null };
    if (zuWenigMaterial()) return { ende: true, grund: 'material', sieger: null };
    if (halb >= 100) return { ende: true, grund: '50', sieger: null };
    if (wiederholungen() >= 2) return { ende: true, grund: 'dreifach', sieger: null };
    return { ende: false, grund: '', sieger: null };
  }

  /* ---------- Schreibweise ---------- */
  function san(m, legale) {
    legale = legale || legaleZuege();
    const von = m & 127, nach = (m >> 7) & 127, um = (m >> 14) & 7, art = m >> 17, typ = brett[von] & 7;
    let t;
    if (art & 4) t = (nach & 7) === 6 ? 'O-O' : 'O-O-O';
    else if (typ === P) {
      t = ((art & 1) ? 'abcdefgh'[von & 7] + 'x' : '') + feldName(nach) + (um ? '=' + BUCHSTABE[um] : '');
    } else {
      t = BUCHSTABE[typ];
      let andere = false, gleicheLinie = false, gleicheReihe = false;
      for (const x of legale) {
        const xv = x & 127;
        if (xv !== von && ((x >> 7) & 127) === nach && (brett[xv] & 7) === typ) {
          andere = true;
          if ((xv & 7) === (von & 7)) gleicheLinie = true;
          if ((xv >> 4) === (von >> 4)) gleicheReihe = true;
        }
      }
      if (andere) t += !gleicheLinie ? 'abcdefgh'[von & 7] : !gleicheReihe ? String((von >> 4) + 1) : feldName(von);
      t += ((art & 1) ? 'x' : '') + feldName(nach);
    }
    ziehe(m);
    if (imSchach()) t += legaleZuege().length ? '+' : '#';
    nimmZurueck();
    return t;
  }
  function vonUci(text) {
    const z = legaleZuege();
    for (const m of z) if (uci(m) === text) return m;
    return 0;
  }
  function vonSan(text) {
    const sauber = String(text).replace(/[+#!?]+$/g, '').replace(/^0-0-0$/, 'O-O-O').replace(/^0-0$/, 'O-O');
    const z = legaleZuege();
    for (const m of z) if (san(m, z).replace(/[+#]$/, '') === sauber) return m;
    return 0;
  }

  /* ---------- Stellung bewerten (aus Sicht der Seite, die am Zug ist; 100 = ein Bauer) ---------- */
  const wAnz = new Int8Array(10), sAnz = new Int8Array(10), wVorn = new Int8Array(10), sVorn = new Int8Array(10);
  const bauernW = new Int16Array(8), bauernS = new Int16Array(8);
  function bewerte() {
    let mg = 0, eg = 0, phase = 0, nw = 0, ns = 0, wLaeufer = 0, sLaeufer = 0, wMat = 0, sMat = 0;
    for (let i = 0; i < 10; i++) { wAnz[i] = 0; sAnz[i] = 0; wVorn[i] = 8; sVorn[i] = -1; }
    const turmFelder = [];
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const f = brett[s];
      if (!f) continue;
      const typ = f & 7, l = (s & 7) + 1, r = s >> 4;
      if (f & 8) {
        mg -= pstMg[f * 128 + s]; eg -= pstEg[f * 128 + s];
        if (typ === P) { sAnz[l]++; if (r > sVorn[l]) sVorn[l] = r; if (ns < 8) bauernS[ns++] = s; }
        else if (typ !== K) { sMat += WERT[typ]; if (typ === B) sLaeufer++; if (typ === R) turmFelder.push(s); }
      } else {
        mg += pstMg[f * 128 + s]; eg += pstEg[f * 128 + s];
        if (typ === P) { wAnz[l]++; if (r < wVorn[l]) wVorn[l] = r; if (nw < 8) bauernW[nw++] = s; }
        else if (typ !== K) { wMat += WERT[typ]; if (typ === B) wLaeufer++; if (typ === R) turmFelder.push(s); }
      }
      if (typ === N || typ === B) phase += 1; else if (typ === R) phase += 2; else if (typ === Q) phase += 4;
    }
    if (wLaeufer >= 2) { mg += 30; eg += 40; }
    if (sLaeufer >= 2) { mg -= 30; eg -= 40; }
    // Bauern: doppelt, allein, Freibauer
    // wVorn[l] = hinterste Reihe eines weißen Bauern auf der Linie (8 = keiner), sVorn[l] = hinterste (höchste) Reihe eines schwarzen (-1 = keiner)
    for (let i = 0; i < nw; i++) {
      const s = bauernW[i], l = (s & 7) + 1, r = s >> 4;
      if (wAnz[l] > 1) { mg -= 8; eg -= 12; }
      if (!wAnz[l - 1] && !wAnz[l + 1]) { mg -= 10; eg -= 12; }
      if (sVorn[l - 1] <= r && sVorn[l] <= r && sVorn[l + 1] <= r) { mg += FREIBAUER[r] >> 1; eg += FREIBAUER[r]; }
    }
    for (let i = 0; i < ns; i++) {
      const s = bauernS[i], l = (s & 7) + 1, r = s >> 4;
      if (sAnz[l] > 1) { mg += 8; eg += 12; }
      if (!sAnz[l - 1] && !sAnz[l + 1]) { mg += 10; eg += 12; }
      if (wVorn[l - 1] >= r && wVorn[l] >= r && wVorn[l + 1] >= r) { mg -= FREIBAUER[7 - r] >> 1; eg -= FREIBAUER[7 - r]; }
    }
    // Türme auf offenen Linien
    for (let i = 0; i < turmFelder.length; i++) {
      const s = turmFelder[i], l = (s & 7) + 1, schwarz = brett[s] & 8;
      const eigene = schwarz ? sAnz[l] : wAnz[l], fremde = schwarz ? wAnz[l] : sAnz[l];
      if (!eigene) { const b = fremde ? 10 : 20; if (schwarz) mg -= b; else mg += b; }
    }
    // Bauern vor dem König (nur im Mittelspiel wichtig)
    let kw = koenig[0], ks = koenig[1], t;
    if ((kw >> 4) <= 1) for (let d = -1; d <= 1; d++) { t = kw + 16 + d; if (!(t & 0x88)) { if (brett[t] === 1) mg += 10; else if (brett[t + 16] === 1) mg += 4; } }
    if ((ks >> 4) >= 6) for (let d = -1; d <= 1; d++) { t = ks - 16 + d; if (!(t & 0x88)) { if (brett[t] === 9) mg -= 10; else if (brett[t - 16] === 9) mg -= 4; } }
    // Endspiel mit klarem Vorteil: den gegnerischen König an den Rand treiben (damit der Bot auch mattsetzen kann)
    if (phase <= 10 && !nw && !ns || (wMat === 0 && ns === 0) || (sMat === 0 && nw === 0)) {
      const diff = wMat - sMat;
      if (diff >= 400 || diff <= -400) {
        const verlierer = diff > 0 ? ks : kw;
        const vl = verlierer & 7, vr = verlierer >> 4;
        const rand = Math.max(3 - vl, vl - 4) + Math.max(3 - vr, vr - 4);
        const abstand = Math.abs((kw & 7) - (ks & 7)) + Math.abs((kw >> 4) - (ks >> 4));
        const bonus = rand * 12 + (14 - abstand) * 5;
        eg += diff > 0 ? bonus : -bonus;
      }
    }
    if (phase > 24) phase = 24;
    const wert = ((mg * phase + eg * (24 - phase)) / 24) | 0;
    return (seite ? -wert : wert) + 10;
  }

  /* ---------- Suche ---------- */
  let ttHi = null, ttZug, ttWert, ttTiefe, ttArt;
  const killer1 = new Int32Array(128), killer2 = new Int32Array(128), hist = new Int32Array(16 * 128);
  let knoten = 0, stopp = false, zeitEnde = 0, wurzelZug = 0;
  function ttAnlegen() {
    if (ttHi) return;
    ttHi = new Int32Array(TT_GROESSE); ttZug = new Int32Array(TT_GROESSE);
    ttWert = new Int16Array(TT_GROESSE); ttTiefe = new Int8Array(TT_GROESSE); ttArt = new Int8Array(TT_GROESSE);
  }
  function hatFiguren() {
    for (let s = 0; s < 120; s++) {
      if (s & 0x88) { s += 7; continue; }
      const f = brett[s];
      if (f && (f & 8) === seite && (f & 7) > 1 && (f & 7) < 6) return true;
    }
    return false;
  }
  function sortiere(z, ttm, ply) {
    const n = z.length, p = new Int32Array(n);
    for (let i = 0; i < n; i++) {
      const m = z[i];
      if (m === ttm) { p[i] = 2000000; continue; }
      const art = m >> 17, um = (m >> 14) & 7;
      if (art & 1) p[i] = 1000000 + ((art & 2) ? 100 : WERT[brett[(m >> 7) & 127] & 7]) * 16 - (brett[m & 127] & 7) + (um === Q ? 5000 : 0);
      else if (um === Q) p[i] = 900000;
      else if (m === killer1[ply]) p[i] = 800000;
      else if (m === killer2[ply]) p[i] = 700000;
      else p[i] = hist[brett[m & 127] * 128 + ((m >> 7) & 127)];
    }
    return p;
  }
  function naechster(z, p, i) {          // den besten übrigen Zug nach vorne holen
    let b = i;
    for (let j = i + 1; j < z.length; j++) if (p[j] > p[b]) b = j;
    if (b !== i) { const m = z[i]; z[i] = z[b]; z[b] = m; const q = p[i]; p[i] = p[b]; p[b] = q; }
    return z[i];
  }
  function ruhe(alpha, beta, ply) {
    if ((++knoten & 2047) === 0 && Date.now() > zeitEnde) stopp = true;
    if (stopp) return 0;
    const stand = bewerte();
    if (stand >= beta) return beta;
    if (stand > alpha) alpha = stand;
    if (ply > 80) return alpha;
    const z = erzeuge(true), p = sortiere(z, 0, 0);
    for (let i = 0; i < z.length; i++) {
      const m = naechster(z, p, i);
      const art = m >> 17;
      if (!((m >> 14) & 7) && stand + ((art & 2) ? 100 : WERT[brett[(m >> 7) & 127] & 7]) + 200 < alpha) continue;
      if (!ziehe(m)) continue;
      const w = -ruhe(-beta, -alpha, ply + 1);
      nimmZurueck();
      if (stopp) return 0;
      if (w > alpha) { alpha = w; if (alpha >= beta) return beta; }
    }
    return alpha;
  }
  function suchen(tiefe, alpha, beta, ply, nullErlaubt) {
    if ((++knoten & 2047) === 0 && Date.now() > zeitEnde) stopp = true;
    if (stopp) return 0;
    if (ply > 0 && (halb >= 100 || wiederholungen() > 0)) return 0;
    const schach = imSchach();
    if (schach) tiefe++;
    if (tiefe <= 0) return ruhe(alpha, beta, ply);
    if (ply > 90) return bewerte();
    const idx = hLo & TT_MASKE;
    let ttm = 0;
    if (ttHi[idx] === hHi && ttZug[idx] !== -1) {
      ttm = ttZug[idx];
      if (ply > 0 && ttTiefe[idx] >= tiefe) {
        let w = ttWert[idx];
        if (w > MATT - 500) w -= ply; else if (w < -MATT + 500) w += ply;
        const a = ttArt[idx];
        if (a === 0) return w;
        if (a === 1 && w >= beta) return w;
        if (a === 2 && w <= alpha) return w;
      }
    }
    if (nullErlaubt && !schach && tiefe >= 3 && ply > 0 && beta < MATT - 500 && hatFiguren()) {
      nullZug();
      const w = -suchen(tiefe - 3, -beta, -beta + 1, ply + 1, false);
      nimmZurueck();
      if (stopp) return 0;
      if (w >= beta) return beta;
    }
    const z = erzeuge(false), p = sortiere(z, ttm, ply), alphaAlt = alpha;
    let legal = 0, best = -UNENDLICH, bestZug = 0;
    for (let i = 0; i < z.length; i++) {
      const m = naechster(z, p, i);
      const ruhig = !((m >> 17) & 1) && !((m >> 14) & 7), figur = brett[m & 127];
      if (!ziehe(m)) continue;
      legal++;
      let w;
      if (legal === 1) w = -suchen(tiefe - 1, -beta, -alpha, ply + 1, true);
      else {
        let red = 0;
        if (tiefe >= 3 && legal > 4 && ruhig && !schach && !imSchach()) red = legal > 14 && tiefe >= 5 ? 2 : 1;
        w = -suchen(tiefe - 1 - red, -alpha - 1, -alpha, ply + 1, true);
        if (w > alpha && (red || w < beta)) w = -suchen(tiefe - 1, -beta, -alpha, ply + 1, true);
      }
      nimmZurueck();
      if (stopp) return 0;
      if (w > best) {
        best = w; bestZug = m;
        if (ply === 0) wurzelZug = m;
        if (w > alpha) {
          alpha = w;
          if (alpha >= beta) {
            if (ruhig) {
              if (killer1[ply] !== m) { killer2[ply] = killer1[ply]; killer1[ply] = m; }
              const h = figur * 128 + ((m >> 7) & 127);
              hist[h] += tiefe * tiefe;
              if (hist[h] > 600000) for (let k = 0; k < hist.length; k++) hist[k] >>= 1;
            }
            break;
          }
        }
      }
    }
    if (!legal) return schach ? -MATT + ply : 0;
    let sw = best;
    if (sw > MATT - 500) sw += ply; else if (sw < -MATT + 500) sw -= ply;
    ttHi[idx] = hHi; ttZug[idx] = bestZug; ttWert[idx] = sw; ttTiefe[idx] = tiefe;
    ttArt[idx] = best <= alphaAlt ? 2 : best >= beta ? 1 : 0;
    return best;
  }
  function hauptlinie(max) {
    const linie = [];
    while (linie.length < max) {
      const idx = hLo & TT_MASKE;
      if (ttHi[idx] !== hHi || !ttZug[idx]) break;
      const m = ttZug[idx];
      if (legaleZuege().indexOf(m) < 0) break;
      ziehe(m); linie.push(m);
      if (wiederholungen() > 0) break;
    }
    for (let i = 0; i < linie.length; i++) nimmZurueck();
    return linie;
  }
  // Beste Fortsetzung suchen. opt: { zeit: Millisekunden, tiefe: höchste Tiefe }
  function suche(opt) {
    opt = opt || {};
    ttAnlegen();
    killer1.fill(0); killer2.fill(0); hist.fill(0);
    knoten = 0; stopp = false;
    const start = Date.now(), zeit = opt.zeit || 3600000;
    zeitEnde = start + zeit;
    const maxTiefe = Math.min(opt.tiefe || 40, 40), legale = legaleZuege();
    const erg = { zug: 0, wert: 0, tiefe: 0, knoten: 0, linie: [] };
    if (!legale.length) { erg.wert = imSchach() ? -MATT : 0; return erg; }
    erg.zug = legale[0];
    for (let t = 1; t <= maxTiefe; t++) {
      wurzelZug = 0;
      const w = suchen(t, -UNENDLICH, UNENDLICH, 0, false);
      if (stopp) break;
      if (wurzelZug) { erg.zug = wurzelZug; erg.wert = w; erg.tiefe = t; }
      if (w > MATT - 500 || w < -MATT + 500) break;
      if (Date.now() - start > zeit * 0.5) break;
    }
    erg.knoten = knoten;
    erg.linie = hauptlinie(8);
    if (!erg.linie.length || erg.linie[0] !== erg.zug) erg.linie = [erg.zug];
    return erg;
  }
  // Jeden erlaubten Zug einzeln bewerten (für die schwächeren Bots). Liefert [{zug, wert}], bester zuerst.
  function alleBewerten(tiefe) {
    ttAnlegen();
    killer1.fill(0); killer2.fill(0); hist.fill(0);
    knoten = 0; stopp = false; zeitEnde = Date.now() + 8000;
    const liste = [];
    for (const m of legaleZuege()) {
      ziehe(m);
      const w = -suchen(tiefe - 1, -UNENDLICH, UNENDLICH, 1, true);
      nimmZurueck();
      if (stopp) break;
      liste.push({ zug: m, wert: w });
    }
    liste.sort((a, b) => b.wert - a.wert);
    return liste;
  }

  ladeFen(startFen || START_FEN);
  return {
    ladeFen, fen, legaleZuege, ziehe, nimmZurueck, imSchach, status, san, vonUci, vonSan, perft, bewerte, suche, alleBewerten,
    figur: s => brett[s], amZug: () => (seite ? 's' : 'w'), halbzuege: () => uZug.length, zugNummer: () => zugNr,
    letzterZug: () => (uZug.length ? uZug[uZug.length - 1] : 0), wiederholungen, koenigsFeld: farbe => koenig[farbe === 's' ? 1 : 0],
    zieheUci(text) { const m = vonUci(text); if (!m) throw new Error('Zug nicht erlaubt: ' + text); ziehe(m); return m; },
  };
}

/* =====================================================================
   Bots: acht Stärken. Die Elo-Zahlen sind geschätzt, nicht gemessen.
   zufall  = wie oft der Bot einfach irgendeinen Zug spielt
   rauschen = wie ungenau er die Züge einschätzt (in Hundertstel Bauern)
   ===================================================================== */
const BOT_STUFEN = [
  { elo: 250,  tiefe: 1, zufall: 0.50, rauschen: 300 },
  { elo: 500,  tiefe: 1, zufall: 0.28, rauschen: 200 },
  { elo: 800,  tiefe: 2, zufall: 0.14, rauschen: 120 },
  { elo: 1100, tiefe: 2, zufall: 0.05, rauschen: 70 },
  { elo: 1400, tiefe: 3, zufall: 0.02, rauschen: 40 },
  { elo: 1700, tiefe: 4, zufall: 0,    rauschen: 15 },
  { elo: 2000, voll: true, zeit: 700,  tiefe: 7 },
  { elo: 2200, voll: true, zeit: 2500, tiefe: 40 },
];
function glocke() {          // Zufallszahl um 0 herum (Normalverteilung)
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
function botZug(spiel, stufe) {
  const S = BOT_STUFEN[Math.max(0, Math.min(BOT_STUFEN.length - 1, stufe | 0))];
  const legale = spiel.legaleZuege();
  if (!legale.length) return { zug: 0, wert: 0 };
  if (legale.length === 1) return { zug: legale[0], wert: 0 };
  if (S.voll) { const e = spiel.suche({ zeit: S.zeit, tiefe: S.tiefe }); return { zug: e.zug, wert: e.wert }; }
  const liste = spiel.alleBewerten(S.tiefe);
  if (!liste.length) return { zug: legale[0], wert: 0 };
  if (liste[0].wert > MATT - 500 && S.elo >= 800) return liste[0];              // ein Matt lässt sich ab 800 keiner entgehen
  if (Math.random() < S.zufall) return liste[(Math.random() * liste.length) | 0];
  let best = liste[0], bw = -Infinity;
  for (const e of liste) {
    const w = e.wert + glocke() * S.rauschen;
    if (w > bw) { bw = w; best = e; }
  }
  return best;
}
// Wert für die Anzeige: aus Sicht von Weiß, Matt als Anzahl Züge
function anzeigeWert(wert, amZug) {
  const vz = amZug === 's' ? -1 : 1;
  if (wert > MATT - 500) return { cp: vz * 10000, matt: vz * Math.ceil((MATT - wert) / 2) };
  if (wert < -MATT + 500) return { cp: -vz * 10000, matt: -vz * Math.ceil((MATT + wert) / 2) };
  return { cp: vz * wert, matt: 0 };
}

/* ---------- Ein Auftrag: „bot" (Zug für einen Bot) oder „analyse" (Stellung bewerten) ----------
   a = { id, typ, fen, zuege: [uci …], stufe | zeit, tiefe }.  Läuft im Worker, zur Not auch in der Seite. */
function auftrag(spiel, a) {
  try {
    spiel.ladeFen(a.fen || START_FEN);
    for (const u of (a.zuege || [])) spiel.zieheUci(u);
    if (a.typ === 'bot') {
      const r = botZug(spiel, a.stufe);
      return { id: a.id, typ: 'bot', zug: r.zug ? uci(r.zug) : '' };
    }
    const amZug = spiel.amZug(), r = spiel.suche({ zeit: a.zeit || 300, tiefe: a.tiefe || 40 });
    const w = anzeigeWert(r.wert, amZug);
    return { id: a.id, typ: 'analyse', cp: w.cp, matt: w.matt, best: r.zug ? uci(r.zug) : '', linie: r.linie.map(uci), tiefe: r.tiefe, ende: !r.zug };
  } catch (fehler) {
    return { id: a.id, typ: 'fehler', text: String(fehler && fehler.message || fehler) };
  }
}

const API = { Schach, botZug, auftrag, anzeigeWert, uci, feldName, feldVonName, zugVon, zugNach, zugUm, zugArt, BOT_STUFEN, START_FEN, MATT };

/* ---------- Als Web Worker: Aufträge annehmen ---------- */
if (typeof WorkerGlobalScope !== 'undefined' && typeof self !== 'undefined' && self instanceof WorkerGlobalScope) {
  const spiel = Schach();
  self.onmessage = function (e) { self.postMessage(auftrag(spiel, e.data || {})); };
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = API;
} else {
  welt.VorixSchach = API;
}
})(typeof self !== 'undefined' ? self : this);
