/* ---------- characters (결정 34(char-select)) ----------
   A character is data, never a name check: capability flags, the moves it owns, and (for a non-Mishima character)
   the just-frame recipe its button resolves through. The judging engine — the 60Hz grid, the staged 6N3 slot
   (mistDir/mistButton), the wave machine, the input log and the challenge plumbing — is shared by every character.
   caps: wave = 6N23 crouch dash and the 6 N 6N23 wave loop · kbd = Korean backdash judging (bd machine, bd10; every
   character shares BD.CURVE, 2026-10-11 user decision) · wsc = 웨캔기어 · giwon = 기원권 recovery and the 기원초 link.
   mishima: use the shared Mishima command parser (6N23 + RP/RK, 6N3 + RP); each move, including a staged attack, must pass moveOn().
   alt: {move, btn} — a Mishima character's own same-60Hz-frame d/f + btn move (6N23 and 6N3 routes). The parser reads the
   button from here (altMove), but the judging and presentation are still written for 최속무신각 by name: warGodKick
   (16-strikes.js, the ewgk.* / pop.* keys), HIT_TYPE and isElectricHit (31-stage.js) and the rush points (32-rush.js).
   A second alt move must generalise those four places as well.
   jf: {move, btn} — a 6N3 + btn same-60Hz-frame just frame judged through the staged 6N3 path (결정 33(jfsr)).
   tj: {move} — the taunt (1+3+4) whose knee is cancelled into a follow-up, judged slot by slot in 16-tju.js against the TJ
   model (결정 37(tju)); the Jet Upper 6 N 4+RP is read by the same parser with or without a taunt in front.
   refs: {anim kind: sheet} — a move recorded in the game and cut out, one cell per game frame from the press, drawn beside the fighter
   while that move plays (drawRefSprite in 35-dojo3d.js; visual only). {src, w, h, cols, n, footX, ground: the recorded attacker's
   feet in the cell, hgt: drawn cell height and gap: fighter → those feet, CSS px; a narrow stage shrinks the cell, never that gap's
   clearance in front of the cell; keep: plays to its last cell whatever the fighter does next, only the move again restarts it}.
   Kazuya's 기원권 shows the counter-hit opponent too and plays on every 기원권, hit or whiff (strike in 16-strikes.js).
   portrait: the character-select image (official tekken.com fighter-select art, 2026-10-11 user decision — 결정 3(no-official-ip)
   exception, inlined from src/assets by tools/assemble.js); the player's SD doll and outfit are untouched. */
const CHARS = {
  kazuya:   {caps:{wave:true, kbd:true, wsc:true,  giwon:true},  moves:['ewgf','mist','tongbal','hellsweep','giwon'], mishima:true, refs:{giwon:{src:'sprites/kazuya-giwon.webp', w:254, h:160, cols:12, n:132, footX:0.308, ground:0.955, hgt:135, gap:175, keep:true}}, portrait:'@@DATA_URI:assets/portrait-kazuya.webp@@'},
  hwoarang: {caps:{wave:true, kbd:true, wsc:false, giwon:false}, moves:['jfsr'], jf:{move:'jfsr', btn:4}, portrait:'@@DATA_URI:assets/portrait-hwoarang.webp@@'},
  reina:    {caps:{wave:true, kbd:true, wsc:false, giwon:false}, moves:['ewgf','mist','tongbal','hellsweep','ewgk'], mishima:true, alt:{move:'ewgk', btn:3}, portrait:'@@DATA_URI:assets/portrait-reina.webp@@'},
  bryan:    {caps:{wave:false, kbd:true, wsc:false, giwon:false}, moves:['tju'], tj:{move:'tju'}, refs:{taunt:{src:'sprites/bryan-taunt.webp', w:168, h:200, cols:11, n:77, footX:0.265, ground:0.979, hgt:135, gap:120}}, portrait:'@@DATA_URI:assets/portrait-bryan.webp@@'}, // 2026-10-15: backdash yes, no wave and no Mishima move
};
const CHAR_IDS = Object.keys(CHARS), CHAR_DEFAULT = 'kazuya';
const charId = () => CHARS[store.char] ? store.char : CHAR_DEFAULT;
const charOf = () => CHARS[charId()];
const charCap = k => !!charOf().caps[k];
const charHas = k => charOf().moves.includes(k);
const altMove = n => { const a = charOf().alt; return a && n===a.btn ? a.move : null; }; // the move this button finishes on the d/f frame, or null
// 기술 온오프는 캐릭터마다 따로 (결정 32(move-toggle), 2026-10-12): a character's moves are exactly its switchable list. 1 = 켜짐
const movesDefault = () => Object.fromEntries(CHAR_IDS.map(c => [c, Object.fromEntries(CHARS[c].moves.map(k => [k,1]))]));
// a character may word a shared string its own way: '<key>.<char id>' wins when it exists (the default character uses the plain key)
const charKey = k => I18N.ko[k+'.'+charId()]!=null ? k+'.'+charId() : k;
