// Guide, about/contact and privacy page copy (English). tools/build-site.js renders each entry as a static page at /en/<slug>.
// Each page's updated (YYYY-MM-DD) is its shown last-updated date, JSON-LD dateModified and sitemap lastmod. Change the copy → change the date.
// Body links `href="@guide/ewgf/"` point at a page in the same language, `href="@"` at the practice app. Slugs must match ko.js and ja.js.
module.exports = {
  ui: {
    siteName: 'Mishima Dojo',
    practice: 'Practice',
    data: 'Data',
    dataLead: 'Explore seasonal rank distributions and measured sidestep performance by character.',
    lookupTitle: 'Tekken 8 match history',
    lookupLead: 'Explore most-played characters, game counts and ranked matches in the dojo viewer. Open the player’s EWGF profile to compare.',
    contents: 'On this page',
    guides: 'Guides',
    privacy: 'Privacy policy',
    about: 'About & contact',
    updated: 'Last updated',
    home: 'All guides',
    next: 'Read next',
    open: 'Practice it now in Mishima Dojo',
    contact: 'Contact',
    watch: 'Watch on YouTube',
    copy: '© 2026 master_shin. All rights reserved. Unofficial fan-made practice tool.',
  },
  pages: [
    {
      slug: 'guide/',
      updated: '2026-11-29',
      title: 'Tekken Input Guides',
      description: 'Free frame-by-frame guides to the Tekken 8 Mishima inputs: EWGF, wave dash, Korean backdash and the d/f+2 → EWGF link, with notation and a practice order.',
      lead: 'Choose a move to see its command and timing.',
      body: `
<div class="guide-index">
<ul class="cards">
<li><a href="@guide/ewgf/"><span class="card-name">EWGF input guide<span aria-hidden="true">→</span></span><code>6 · N · 2 · 3+RP</code><p>Press d/f and RP on the same frame. Includes the Mist Step route.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/wave-dash/"><span class="card-name">Wave dash guide<span aria-hidden="true">→</span></span><code>6N23 · 6 · N</code><p>Separate the cancel forward from the next dash’s forward.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/wsc/"><span class="card-name">Wave-cancel WS upper guide<span aria-hidden="true">→</span></span><code>6N23 · 4 · RP</code><p>Time the back input and the gap before RP.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/backdash/"><span class="card-name">Korean backdash guide<span aria-hidden="true">→</span></span><code>4 · 1 · 4 · N</code><p>Time the cancel to move back quickly.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/giwon-link/"><span class="card-name">d/f+2 → EWGF link guide<span aria-hidden="true">→</span></span><code>3+RP → 49f</code><p>Link EWGF by frame 49 after d/f+2.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/jfsr/"><span class="card-name">JF Sky Rocket guide<span aria-hidden="true">→</span></span><code>6 · N · 3+RK</code><p>Press Hwoarang’s d/f and RK on the same frame.</p></a></li>
<li><a href="@guide/tju/"><span class="card-name">Taunt Jet Upper guide<span aria-hidden="true">→</span></span><code>29f 6 · 30f N · 31f 4+RP</code><p>Enter f · n · b+RP starting the frame after the knee hits.</p><small class="card-video">Video</small></a></li>
<li><a href="@guide/frames/"><span class="card-name">Frames and input judging<span aria-hidden="true">→</span></span><code>60 Hz</code><p>How the trainer groups inputs and where devices differ.</p><small class="card-video">Video</small></a></li>
</ul>
<div class="guide-video-links">
<a href="https://www.youtube.com/shorts/obwjuT3O1UU" target="_blank" rel="noopener"><span aria-hidden="true">▶</span> See Mishima Dojo in action ↗</a>
<a href="https://www.youtube.com/@master_shin" target="_blank" rel="noopener">master_shin on YouTube ↗</a>
</div>
<details class="guide-basics"><summary>How to read the notation</summary>
<p>All guides use numpad notation, assuming your character faces right.</p>
<div class="table"><table>
<tr><th>Numpad</th><th>Direction</th><th>Tekken notation</th></tr>
<tr><td><code>6</code></td><td>forward →</td><td>f</td></tr>
<tr><td><code>4</code></td><td>back ←</td><td>b</td></tr>
<tr><td><code>2</code></td><td>down ↓</td><td>d</td></tr>
<tr><td><code>3</code></td><td>down-forward ↘</td><td>d/f</td></tr>
<tr><td><code>1</code></td><td>down-back ↙</td><td>d/b</td></tr>
<tr><td><code>N</code></td><td>neutral (stick released)</td><td>n</td></tr>
</table></div>
<p>Buttons are 1 (left punch, LP), 2 (right punch, RP), 3 (left kick, LK) and 4 (right kick, RK). “Button 2” in the text means RP. <code>+</code> means pressed together, a space means one after another. One frame (1f) is 1/60 of a second, about 16.67ms.</p>
</details>
<details class="guide-basics"><summary>Getting started</summary>
<h2>About these guides</h2>
<p>Mishima Dojo is a free browser tool that judges the core inputs of Tekken\'s Mishima-style characters frame by frame. The practice screen only has room for short verdicts, so these guides explain <strong>why</strong> an input is judged the way it is and in what order to practise. Every guide follows the same rules the app actually uses.</p>
<p>The site is an unofficial fan project. It judges keyboard, gamepad and leverless (hitbox) inputs without the game running; it never connects to the game and does not act like a macro.</p>

<h2>Suggested order</h2>
<ol>
<li>Read <strong>frames</strong> first. Once “the same frame” makes sense, everything else is easier.</li>
<li>Practise a standing <strong>EWGF</strong> in free practice, and check your EWGF rate and button-timing histogram under “Practice analysis”.</li>
<li>Practise the <strong>wave dash</strong> in free practice; once the chain holds, time it in Challenge Mode’s Wave 10s and join it to an EWGF in Dummy Rush 30s.</li>
<li>Move on to the <strong>backdash</strong> and the <strong>d/f+2 link</strong> when you are comfortable.</li>
</ol>

<h2>Who runs this and how to reach us</h2>
<p>Mishima Dojo is run by an individual developer who plays Tekken. If a verdict feels different from the game or a guide gets something wrong, please write to the address below. What the site stores is described in the <a href="@privacy/">privacy policy</a>, and how the site is run on the <a href="@about/">About &amp; contact</a> page.</p>
</details>
</div>
`,
    },
    {
      slug: 'guide/ewgf/',
      updated: '2026-11-29',
      title: 'EWGF Input Guide — the f,N,d,d/f+2 Just Frame',
      description: 'A frame-by-frame guide to the Tekken Electric Wind God Fist (EWGF, f,N,d,d/f+2): why you get a normal WGF, the 623 route, the f,N,d/f+2 shortcut, device tips and a practice plan.',
      lead: 'The hard part of the EWGF is not the motion but pressing d/f and button 2 in the same frame. This guide is about catching that one frame.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/obwjuT3O1UU" target="_blank" rel="noopener">How to practise EWGF and wave dash in the dojo ↗</a></p>
<h2>What the EWGF is</h2>
<p>The Electric Wind God Fist (EWGF) is the signature move shared by Mishima-style characters. The command is <code>f,N,d,d/f+2</code>, written <code>6N23+2</code> on this site. With the same motion, button 2 in the <strong>same frame</strong> as d/f gives the EWGF; one frame late gives the normal Wind God Fist (WGF). The EWGF is faster and safe on block, which is why every Mishima player drills it.</p>

<h2>Four pieces of the input</h2>
<div class="table"><table>
<tr><th>Step</th><th>Input</th><th>What it does</th></tr>
<tr><td>1</td><td><code>6</code></td><td>A short forward tap that starts the crouch dash.</td></tr>
<tr><td>2</td><td><code>N</code></td><td>Release to neutral, separating forward from down.</td></tr>
<tr><td>3</td><td><code>2</code></td><td>Down, ready to roll into d/f.</td></tr>
<tr><td>4</td><td><code>3+2</code></td><td>d/f and button 2 in the same frame.</td></tr>
</table></div>
<p>Steps 1–3 are the crouch dash (wind god step). Nearly all of the difficulty sits in step 4: the moment you roll into d/f and the moment you press the button must land within 16.67ms.</p>

<h2>Why you get a normal WGF</h2>
<p>Mishima Dojo rounds each input time to the nearest cell of a 60Hz grid and compares cells. There are three outcomes.</p>
<ul>
<li><strong>Same cell</strong>: EWGF.</li>
<li><strong>Button in a later cell</strong>: WGF. This is the most common miss, usually from pressing the button after d/f is “fully in”.</li>
<li><strong>Button in an earlier cell</strong>: the button came before d/f and the attempt is shown as a miss.</li>
</ul>
<p>The ms value in the result shows how far the button was from d/f. If it is always positive (late), press earlier; if negative, a touch later. The “EWGF button timing” chart under “Practice analysis” collects these values as a histogram so you can see which way your misses lean.</p>

<h3>Turning it into a feel</h3>
<ul>
<li>Do not press after d/f; treat <strong>rolling from d into d/f and the button as one motion</strong>.</li>
<li>On keyboard or leverless, hold down and press forward and the button <strong>together</strong> as a chord.</li>
<li>On a stick, trying to stop exactly on d/f makes you late. Press as the stick passes d/f; you do not need to park it there.</li>
</ul>

<h2>The no-neutral 623</h2>
<p><code>6 2 3+2</code>, going straight from forward to down without neutral, is also accepted as an EWGF. Mishima Dojo judges it on the same path and shows the skipped neutral as 0 in the input log. Some fast hands prefer 623, but on a stick the path from forward to down can brush d/f and scramble the command, so pick whichever is more reliable on your device.</p>

<h2>The f,N,d/f+2 shortcut (Mist Step EWGF)</h2>
<p>This route skips down entirely: <code>6 N 3+2</code>. With one step fewer it is, in theory, the quickest way to get the move out, which is why it is used for tight punishes. Mishima Dojo counts it as a success when d/f and button 2 share a cell, and additionally marks it <strong>fastest</strong> when forward and neutral each lasted no more than one frame.</p>
<p class="note">“Fastest” on this site means the input conditions were met. It does not guarantee a particular startup frame in the game or that a specific punish works.</p>

<h2>Practice plan</h2>
<ol>
<li>Repeat a standing EWGF in <strong>free practice</strong>. When d/f and +2 appear on one line of the input log, they were in the same frame.</li>
<li>Keep going and watch your <strong>EWGF rate</strong> and average button offset under “Practice analysis”. Move on once you pass about 80%.</li>
<li>After the wave dash, finish a dash with an EWGF. The high dummies in Challenge Mode’s <strong>Dummy Rush 30s</strong> train exactly this. A lower rate than standing is normal.</li>
<li>In matches you will often dash forward (<code>6 N</code>) straight into an EWGF to close distance. The app labels this as a dash EWGF.</li>
</ol>

<h2>Common mistakes</h2>
<ul>
<li><strong>Missing 6N2</strong>: pressing only d/f+2 gives a different move (d/f+2), not the EWGF. Start again from forward.</li>
<li><strong>Button too early</strong>: over-correcting a late habit into an early one. Adjust in small steps until the histogram centres on 0.</li>
<li><strong>Holding down too long</strong>: hesitating on down breaks the rhythm and the button timing with it. If the input log shows a long hold on down, just pass through it.</li>
</ul>
`,
    },
    {
      slug: 'guide/wave-dash/',
      updated: '2026-11-29',
      title: 'Wave Dash Guide — 6N23 6 N and the Cancel Forward',
      description: 'How the Tekken Mishima wave dash (chained crouch dashes, f,N,d,d/f f N) works: separating the cancel forward from the start forward, why chains break, and a plan to build speed.',
      lead: 'The wave dash chains crouch dashes without a break. The key is the “cancel forward” that comes right after d/f.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/obwjuT3O1UU" target="_blank" rel="noopener">How to practise EWGF and wave dash in the dojo ↗</a></p>
<h2>What the wave dash is</h2>
<p>The crouch dash (wind god step), <code>6N23</code>, slides the character forward in a low stance. On its own it ends with a short recovery, but a forward input straight after d/f cancels that recovery so the next dash can start at once. Chained together this is the wave dash:</p>
<p><code>6N23 6 N 6N23 6 N 6N23 …</code></p>
<p>Done quickly, the character surges forward in low waves, ducking highs while closing distance.</p>

<h2>Why forward appears twice</h2>
<p>The confusing part is that the forward after d/f and the forward that starts the next dash are <strong>two different inputs</strong>.</p>
<div class="table"><table>
<tr><th>Input</th><th>Name</th><th>Role</th></tr>
<tr><td><code>6N23</code></td><td>crouch dash</td><td>Slides forward.</td></tr>
<tr><td><code>6</code></td><td>cancel forward</td><td>Right after d/f, cancels the recovery. Not a dash.</td></tr>
<tr><td><code>N</code></td><td>neutral</td><td>Separates the cancel from the next start.</td></tr>
<tr><td><code>6N23</code></td><td>next dash</td><td>Starts again from a new forward.</td></tr>
</table></div>
<p>So one cycle is <code>6 N 2 3 6 N</code>, with forward twice. If you go straight down from the cancel forward, it doubles as the start forward and the next dash does not come out.</p>

<h2>Two ways a chain breaks</h2>
<p>When the chain breaks, Mishima Dojo names the cause.</p>
<h3>Missing cancel 6</h3>
<p>You started the next <code>6N23</code> right after d/f without a forward in between. The previous dash\'s recovery is still there, so the chain breaks. Practise flicking forward once right after d/f.</p>
<h3>Missing start 6</h3>
<p>You reused the cancel forward as the next start forward. Release the cancel forward to neutral, then press <strong>forward once more</strong>. As a rhythm: “forward, release, forward”.</p>

<h2>Skipping neutral (623)</h2>
<p>Skipping the neutral after the start forward, <code>623</code>, is also accepted. Mishima Dojo counts it on the same path as <code>6N23</code> and shows the skipped neutral as 0 in the input log. As you speed up, 623 creeps in naturally; just remember the neutral after the cancel forward is still required.</p>

<h2>Building speed</h2>
<ol>
<li><strong>Accuracy first</strong>: in free practice, get ten dashes in a row without a break. When it breaks, read the named cause.</li>
<li><strong>Rhythm</strong>: count three beats, “dash – cancel – release”. The input log shows how many frames each direction was held, so check you are not sitting on any direction.</li>
<li><strong>Wave 10s</strong>: counts crouch dashes over ten seconds and records dashes per second and your best chain. Check the speed chart for slowing down near the end.</li>
<li><strong>Wave ×5</strong>: times five crouch dashes from the first 6. Good for sharpening how fast the first few dashes come out.</li>
<li><strong>Dummy Rush 30s</strong>: wave in and hit high dummies with an EWGF, mids with f,f+2 and lows with hell sweep, the match-like test of speed and timing together.</li>
</ol>

<h2>Device tips</h2>
<ul>
<li><strong>Keyboard / leverless</strong>: tapping the forward key twice is clear-cut, so the cancel and start forwards are easy to separate. Make d/f by pressing forward while holding down.</li>
<li><strong>Stick</strong>: when returning from the cancel forward to neutral, use short finger motions so the stick does not bounce into another direction.</li>
<li><strong>Gamepad</strong>: the d-pad has cleaner direction boundaries than an analogue stick. Inputs can be remapped in settings.</li>
</ul>
<p class="note">The on-screen movement is illustration only. The site counts input order and timing; it does not reproduce in-game distance.</p>
`,
    },
    {
      slug: 'guide/wsc/',
      updated: '2026-11-29',
      title: 'Wave-Cancel WS Upper Guide — Back on Frame 8–10, Then RP',
      description: 'A frame-by-frame guide to the Tekken Mishima wave-cancel while-standing upper: back input on frame 8, 9 or 10 after d/f, the matching RP gaps, common mistakes and how to practise.',
      lead: 'Cancel a wave dash with back, then press RP as you rise to get the while-standing upper. When the command is right but nothing comes out, the timing is almost always the reason.',
      video: {id: 'bu4R8n7Y4J4', title: '웨캔기어 사용법, 커맨드는 맞는데 왜 안 될까? | 철권'}, videoNote: 'Video in Korean.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/pV20HzBoJ1c" target="_blank" rel="noopener">Two timings to check for the wave-cancel upper ↗</a></p>
<h2>What it is</h2>
<p>The wave-cancel WS upper cuts the crouching state of a wave dash (<code>6N23</code>) with back (4), then presses RP while rising to get the while-standing move. Conceptually:</p>
<p><code>6 N 2 3 … 4 … RP</code></p>
<p>The <code>…</code> marks a gap; it does not mean holding d/f or back. The hard part is not the command but getting <strong>two gaps</strong> right at once.</p>

<h2>Two windows: A and B</h2>
<div class="table"><table>
<tr><th>Window</th><th>Measures</th></tr>
<tr><td>A</td><td>From the wave's last d/f (3) to back (4)</td></tr>
<tr><td>B</td><td>From back (4) to RP</td></tr>
</table></div>
<p>A counts the d/f frame itself as <strong>1f</strong>, so A=8f is the moment 7 frames have passed. B counts the back frame as 0 and starts from the next frame.</p>

<h2>Success table</h2>
<p>The later A is, the wider the RP gap you are allowed.</p>
<div class="table"><table>
<tr><th>A (back)</th><th>B (RP gap)</th><th>Successes</th></tr>
<tr><td>8f</td><td>1f</td><td>8+1</td></tr>
<tr><td>9f</td><td>1–2f</td><td>9+1, 9+2</td></tr>
<tr><td>10f</td><td>1–3f</td><td>10+1, 10+2, 10+3</td></tr>
</table></div>
<p>It is <strong>not</strong> “any A of 8–10f with any B of 1–3f”: 8+2 and 9+3 fail. At first, aiming A late, near 10f, gives B the most room.</p>
<p class="note">This table summarises the operator's own tests with a while-standing RP in Tekken 8. It is not guaranteed for every character, while-standing move or game version. The site judges input gaps only and does not claim which move comes out in the game when it fails.</p>

<h2>Directions allowed between inputs</h2>
<ul>
<li><strong>Window A</strong>: holding d/f, neutral, or one forward (6) is fine, and so is passing through down or down-back on the way to back (the timing still counts from the frame back arrives). Two or more forwards, or any other direction, voids the attempt.</li>
<li><strong>Window B</strong>: hold back or go neutral, then RP. Any other direction fails.</li>
<li><strong>Back+RP together</strong>: B becomes 0 and fails. RP must come at least one frame after back.</li>
</ul>
<p>Chaining another wave dash replaces the d/f you are timing from, so however many dashes you do, time it from <strong>the last dash's d/f</strong>. Both <code>6N23</code> and the no-neutral <code>623</code> count as the lead-in wave.</p>

<h2>Why the right command does not come out</h2>
<ul>
<li><strong>Back too early (A of 7f or less)</strong>: you cancelled before the dash had travelled. Leave a short beat after d/f.</li>
<li><strong>Back too late (A of 11f or more)</strong>: you missed the cancel point.</li>
<li><strong>RP late</strong>: B is too long for your A. With A=8f the RP has to be on the very next frame.</li>
<li><strong>Back and RP as a chord</strong>: pressing them together makes B=0. Think “back, then RP”.</li>
</ul>

<h2>How to practise</h2>
<ol>
<li>In the <strong>Wave-cancel WS upper</strong> mode, do one wave dash and then the cancel, over and over. The frame table under the stage shows inputs after d/f in cells 1–15f, and the evaluation panel reports A and B separately.</li>
<li>Read whether A was early or late and whether B was early or late, and fix one at a time.</li>
<li>When it feels steady, run the <strong>10-try challenge</strong> to record success rate and best streak over 10 attempts. With a nickname set, the result goes on the leaderboard.</li>
<li>Stopping for more than a second marks the attempt as abandoned and leaves it out of the success rate.</li>
</ol>
`,
    },
    {
      slug: 'guide/backdash/',
      updated: '2026-11-29',
      title: 'Korean Backdash Guide — 414 N and Cancel Timing',
      description: 'How the Tekken Korean backdash (b,N,b,d/b repeated) works: the d/b cancel, the sidestep-cancel mistake, set speed grades and how to practise with Backdash 10s.',
      lead: 'The Korean backdash cancels the backdash recovery with down-back (1) and rolls straight into the next backdash to retreat fast.',
      video: {id: 'MFZ09Nwddjk', title: '백대시에 대한 분석, 어디까지 알고 있니? | 철권'}, videoNote: 'Video in Korean.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/9XXAxN3xXcA" target="_blank" rel="noopener">Backdash tiers by character ↗</a></p>
<h2>How it works</h2>
<p>A backdash in Tekken is <code>4 N 4</code> (b,N,b). Left alone it has recovery, so the next backdash cannot come out immediately. The Korean backdash cancels that recovery with down-back (1, ↙) and rolls from 1 straight into 4 to start the next <code>4 N 4</code>.</p>
<p><code>4 N 4 1 4 N 4 1 4 N …</code>, written <code>414 N 414 N …</code></p>
<p>Chained well, it opens distance quickly while you keep guarding, making the opponent\'s attacks whiff.</p>

<h2>Cancel timing</h2>
<p>A 1 cancel that is too early or too late both cost you.</p>
<ul>
<li><strong>Too early</strong>: cutting before the backdash has travelled far covers less ground. Even an early cancel keeps the distance already travelled.</li>
<li><strong>About right</strong>: counting the frame the backdash comes out as 1f, cancel at 11–13f (best 12–13f) and connect the next backdash quickly. The best cancel depends on the time your hand takes from pressing 1 to the next backdash.</li>
<li><strong>Too late</strong>: the next backdash waits for the recovery to end, wasting time.</li>
</ul>
<p>Mishima Dojo shows how many frames after the backdash your 1 arrived, how long you held 1 and how long the 4 N 4 took, in the “last backdash” bar.</p>
<p class="note">Distance follows a community-measured Tekken 8 curve averaged over five Mishima-style characters; a full backdash travels 0.638 m. Characters and versions may differ, and the uncancelled 26f recovery still needs further in-game verification. Use the timeline and set evaluation in the Backdash practice tab (or Backdash 10s in Challenge Mode) to compare cancel and hand-input times.</p>

<h2>Common mistakes</h2>
<h3>Neutral after 1</h3>
<p>Letting go after 1 and then pressing 4 (<code>1 N 4</code>) breaks the flow. <strong>Roll</strong> from 1 straight into 4.</p>
<h3>Sidestep cancel (2 or 8)</h3>
<p>Cancelling with down (2) or up (8) instead of 1 ends the recovery but mixes in a sidestep, dropping your guard. The site keeps the distance but marks it as a mistake.</p>
<h3>Forward (6)</h3>
<p>Forward during the backdash becomes a forward input and counts as a mistake. On a stick, make sure it does not bounce the other way between 4 and 1.</p>

<h2>Set speed grades</h2>
<p>Mishima Dojo grades each set by <strong>set speed (m/s)</strong>: the distance of that backdash divided by the time until the next one comes out.</p>
<div class="table"><table>
<tr><th>Grade</th><th>Set speed</th></tr>
<tr><td>Very fast</td><td>1.88 m/s or more</td></tr>
<tr><td>Fast</td><td>1.62 m/s or more</td></tr>
<tr><td>OK</td><td>1.27 m/s or more</td></tr>
<tr><td>Slow</td><td>below that</td></tr>
</table></div>

<h2>Practice plan</h2>
<ol>
<li>In <strong>free practice</strong>, repeat <code>4 N 4</code> until the backdash comes out every time. No verdict appears until your first 1 cancel.</li>
<li>In <strong>Backdash practice</strong>, add the 1 cancel and aim for a steady “OK” grade or better. There is no time limit, and the timeline below shows your cancel frame.</li>
<li>Use <strong>Backdash 10s</strong> to record how far you retreat in ten seconds (m). Ties on the leaderboard go to the player with more “Very fast” sets.</li>
</ol>
`,
    },
    {
      slug: 'guide/giwon-link/',
      updated: '2026-11-29',
      title: 'd/f+2 → EWGF Link Guide — EWGF by Frame 49',
      description: 'A frame-by-frame guide to linking d/f+2 into EWGF in Tekken: pre-input forward on frames 40–46, neutral on 48, EWGF by 49, and how to practise it.',
      lead: 'This is a link, not a move: an EWGF entered the moment d/f+2 recovers.',
      video: {id: '8YhAKsEC68Q', title: '풍신류의 로망, 기원초는 왜 어려울까? | 철권'}, videoNote: 'Video in Korean.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/4KKKcisv0ck" target="_blank" rel="noopener">d/f+2 into EWGF in a match ↗</a></p>
<h2>d/f+2 and the link</h2>
<p><strong>d/f+2</strong> is right punch pressed while holding down-forward. It shares a hand shape with the EWGF, so when you aim for an EWGF but drop the <code>f,N,d</code> you get this move instead. Mishima Dojo accepts it as d/f+2 and also tells you that the <code>6N23</code> was missing if you meant an EWGF.</p>
<p>The <strong>link</strong> is landing d/f+2 and then entering an EWGF as soon as its recovery ends. Nothing cancels or buffers it for you; the EWGF input must be finished within a set frame.</p>

<h2>Frame reference</h2>
<p>Count the d/f+2 input frame as 1f.</p>
<div class="table"><table>
<tr><th>Frame</th><th>Phase</th><th>What to do</th></tr>
<tr><td>1f</td><td>d/f+2 input</td><td><code>3+2</code></td></tr>
<tr><td>2f –</td><td>startup and recovery</td><td>No walking, dashing or moves come out.</td></tr>
<tr><td>40 – 46f</td><td>pre-input</td><td>The forward can be entered early here</td></tr>
<tr><td>48f</td><td>neutral</td><td>The first frame you can act. Neutral goes here</td></tr>
<tr><td>49f</td><td>attack</td><td>An EWGF out by this frame succeeds</td></tr>
</table></div>
<p>The quickest flow is <strong>forward on 40–46f → neutral on 48f → d, d/f+2 by 49f</strong>. Note that 47f is not part of the pre-input window.</p>
<p class="note">The 48f/49f targets and the pre-input window match what the operator checked in the game. The site\'s startup and recovery lengths themselves are approximations, and it does not simulate whether the hit connects or the opponent\'s grounded/airborne state. A success means “input conditions met”.</p>

<h2>What carries through recovery</h2>
<p>Not everything you press during recovery survives.</p>
<ul>
<li><strong>Directions</strong>: the only direction that carries past recovery is the <strong>start forward</strong>. Neutral, down and d/f must come after recovery ends.</li>
<li><strong>Buttons</strong>: only <strong>one</strong> button pressed in the short window just before recovery ends is kept. Pressing again overwrites it.</li>
</ul>
<p>So entering all of <code>6N23</code> early does not work. Put only the forward in early and enter the rest quickly once recovery ends.</p>

<h2>Any EWGF route counts</h2>
<p>For the link Mishima Dojo looks at one thing: <strong>on which frame the EWGF came out</strong>. <code>6N23+2</code>, the no-neutral <code>623+2</code> and the shortcut <code>6N3+2</code> are all EWGFs, and any of them out by 49f succeeds. The shortcut is shorter, so 49f is easier to reach with it.</p>

<h2>How to practise</h2>
<ol>
<li>In the <strong>d/f+2 → EWGF link</strong> mode, hit the dummy with d/f+2. It doubles over, and the gauge under its feet shows when recovery ends.</li>
<li>In the frame table under the stage, read the grey <strong>pre-input</strong>, gold <strong>neutral</strong> and red <strong>attack</strong> bands to see which cell each input landed in.</li>
<li>A late EWGF makes the dummy crumple weakly; a success launches it and the app pops “Demon Slayer Link!”.</li>
<li>When it feels steady, run the <strong>10-try challenge</strong> for success rate and best streak. With a nickname set, the result goes on the leaderboard.</li>
</ol>
`,
    },
    {
      slug: 'guide/jfsr/',
      updated: '2026-10-11',
      title: 'JF Sky Rocket guide — Hwoarang f,n,df:4',
      description: 'A frame-by-frame guide to Hwoarang\'s just-frame Sky Rocket (Lethal Sky Rocket, f,n,df:4) in Tekken: pressing d/f and 4 on one frame, why a normal Sky Rocket or d/f+4 comes out, and how to practice it.',
      lead: 'The JF Sky Rocket is Hwoarang\'s Sky Rocket entered on a just frame. Pick Hwoarang in Mishima Dojo\'s character selector to practice it.',
      body: `
<h2>What it is</h2>
<p>Sky Rocket is Hwoarang\'s mid launcher kick. <code>f,n,d,df+4</code> — 4 during the crouch dash — gives the normal Sky Rocket. Rolling <code>f,n,df</code> <strong>without the d</strong> and pressing <strong>d/f and 4 (RK) on the same frame</strong> gives the just-frame version: Lethal Sky Rocket (JFSR; Korean players call it 초스카이, Japanese players 青ライ). Tekken 8 lists it in the move list.</p>
<p>Community frame data (Wavu Wiki and others) gives both the same startup; the JF version is much safer on block and gives more on hit, which is why it is treated as a skill check like the EWGF. Numbers can change with patches, so check a current source.</p>

<h2>Inputs and how they are judged</h2>
<div class="table"><table>
<tr><th>Input</th><th>Mishima Dojo verdict</th><th>What the game does</th></tr>
<tr><td><code>f,n,df</code> + 4 on one frame</td><td>JF Sky Rocket</td><td>JF Sky Rocket</td></tr>
<tr><td>the same with forward and neutral 1f each</td><td>Fastest JF Sky Rocket</td><td>JF Sky Rocket</td></tr>
<tr><td><code>f,n,d,df</code> + 4</td><td>Normal Sky Rocket (went through d)</td><td>Sky Rocket</td></tr>
<tr><td><code>f,n,df</code> then a late 4</td><td>4 late</td><td>d/f+4 (mid Claymore)</td></tr>
<tr><td>4 before the d/f</td><td>4 early</td><td>no JF Sky Rocket</td></tr>
<tr><td><code>f,df</code> + 4, or d/f+4 alone</td><td>d/f+4 (no f,n)</td><td>d/f+4</td></tr>
<tr><td><code>f,n,d</code> + 4</td><td>d+4</td><td>d+4</td></tr>
</table></div>
<p>The judge is the same <a href="@guide/frames/">shared 60Hz grid</a> as the EWGF: d/f and 4 inside one frame cell is a success. It has the same shape as the mist-step EWGF (<code>f,n,df+2</code>) with a different button.</p>
<p class="note">The game\'s maximum leniency (how long f and n may be held) is unconfirmed, so the mist-step limits apply. The right-stance (flamingo) JF Sky Rocket, which is more lenient, is not covered. The game refuses the JF in the middle of a wavedash (<code>f,n,d,df,f,n,df+4</code>); the practice tool accepts it anyway. A success means the input condition was met; it does not reproduce a real hit or frame advantage.</p>

<h2>Common mistakes</h2>
<ul>
<li><strong>Going through d</strong>: dropping to down before d/f makes a crouch dash and a normal Sky Rocket. Roll straight from neutral to d/f.</li>
<li><strong>A late 4</strong>: waiting to see the d/f is too late. Press d/f and 4 together like one button.</li>
<li><strong>Losing the neutral</strong>: sliding from f straight to d/f has no neutral and gives d/f+4. Let the stick go for a moment.</li>
</ul>

<h2>How to practice</h2>
<ol>
<li>On the <a href="@">practice screen</a>, press the <strong>Character</strong> button left of the mode tabs and pick <strong>Hwoarang</strong>.</li>
<li>On the <strong>JF Sky Rocket</strong> tab every input shows the forward and neutral frames and the d/f ↔ 4 gap. A single <code>↘+4</code> row in the input log means one frame.</li>
<li>When the rate climbs, run the <strong>10-try challenge</strong>. With a nickname the result goes to the "JF Sky Rocket ×10" leaderboard.</li>
<li>Hwoarang can also play Wavedash 10s, Wave ×5 and Backdash 10s; those records share Kazuya\'s leaderboards with a character tag.</li>
</ol>
`,
    },
    {
      slug: 'guide/tju/',
      updated: '2026-11-29',
      title: 'Taunt Jet Upper guide — Bryan\'s taunt cancel on frame 29',
      description: 'A frame-by-frame guide to Bryan\'s Taunt Jet Upper (TJU) in Tekken: the unblockable knee on frame 28, the f on 29 · n on 30 · b+2 on 31 order, the cancel window, why it gets blocked, and how to practice it with the timeline.',
      lead: 'The Taunt Jet Upper lands the knee of Bryan\'s taunt (1+3+4), cancels the taunt and links a Jet Upper into a combo. Pick Bryan in Mishima Dojo\'s character selector to practice it.',
      video: {id: 'qViA8K8IBmU', title: '브라이언 도발과 도발 제트어퍼 완벽 가이드 | 철권'}, videoNote: 'Video in Korean.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/X4jDEjYFt9Q" target="_blank" rel="noopener">Try timing the Taunt Jet Upper ↗</a></p>
<h2>What it is</h2>
<p>Bryan\'s taunt (<code>1+3+4</code>) has a knee in the middle of it. The knee hits on <strong>frame 28</strong> and <strong>cannot be blocked</strong>. It leaves the opponent stuck for a moment; cancel the taunt in that moment and a Jet Upper (<code>f,n,b+2</code>, 14 frames) combos. That is the Taunt Jet Upper.</p>
<p>The catch is that there is no slack at all. The knee is +16 on hit, so only a move that lands <strong>by frame 44</strong> combos. A 14-frame Jet Upper lands on 44 only when b+2 is on frame 31, and the f and n in front of it get one frame each: <strong>f on 29 · n on 30 · b+2 on 31</strong> is the only order that works.</p>
<p class="note">The frames in this guide were measured by the operator in Tekken 8 Ver.3.02.02 practice mode, from the input history and the combo counter. The frame the taunt is pressed on is frame 1. Patches can change them.</p>

<h2>The taunt, frame by frame</h2>
<div class="table"><table>
<tr><th>Frame</th><th>What happens</th></tr>
<tr><td>1</td><td>1+3+4 pressed on one frame: the taunt starts</td></tr>
<tr><td>1–28</td><td>the first input cancels the taunt, but before the knee comes out, so the knee never hits</td></tr>
<tr><td>28</td><td>the knee hits (unblockable, active 28–31)</td></tr>
<tr><td>29–32</td><td>the first input cancels the taunt after the knee hit and its move comes out</td></tr>
<tr><td>33–77</td><td>inputs are ignored and the taunt plays out (−34 when never cancelled)</td></tr>
<tr><td>29–44</td><td>the knee\'s +16: a move that lands by 44 combos</td></tr>
</table></div>
<p>Other fast moves combo too. In the measurements, 10–13 frame moves combo when pressed on 29–32, 14 frames on 29–31, 15 frames on 29–30, and 16 frames (the taunt\'s <code>b+4</code> knee) only on 29. It is always the same rule: land by frame 44. A 17-frame move does not combo even on 29.</p>

<h2>Inputs and how they are judged</h2>
<div class="table"><table>
<tr><th>Input after the taunt</th><th>Mishima Dojo verdict</th><th>In the game</th></tr>
<tr><td>f 29 · n 30 · b+2 31</td><td>Taunt Jet Upper (lands 44)</td><td>combo</td></tr>
<tr><td>f on 30 or later</td><td>Guarded (lands 45 or later)</td><td>blocked</td></tr>
<tr><td>f on 28 or earlier</td><td>Cancelled before the knee</td><td>no knee, so the Jet Upper is blocked</td></tr>
<tr><td>f or n held 2 frames or more</td><td>Guarded</td><td>blocked</td></tr>
<tr><td>f → b+2 with no n</td><td>b+2 (17 frames)</td><td>b+2 comes out</td></tr>
<tr><td>2 before the b</td><td>RP first (10 frames)</td><td>a different move comes out</td></tr>
<tr><td>b 1–3 frames before the 2</td><td>starts that much later</td><td>the Jet Upper is late and blocked</td></tr>
<tr><td>first input on 33 or later</td><td>Input ignored</td><td>the taunt plays out</td></tr>
</table></div>
<p>The judge counts one cell of the <a href="@guide/frames/">shared 60Hz grid</a> as one frame, like the EWGF. As in the game, a frame reads only one direction, so f → n → b inside one cell never had its n. On a keyboard, adding b while f is still held gives a frame with both, which reads as neutral (n); the game did the same on a keyboard.</p>
<p>A Jet Upper on its own is far more lenient: measured, f for 1–5 frames, n for 1–6 frames, and b up to 3 frames before the 2 all still give the 14-frame Jet Upper. Mishima Dojo judges a <code>f,n,b+2</code> without a taunt as well and shows its f and n frames; f 1 · n 1 · b+2 together is the <strong>fastest Jet Upper</strong>, landing 16 frames after the f.</p>
<p class="note">A double taunt (a second 1+3+4 inside the cancel window, up to frame 32) is not a second taunt: the first one plays on and only the move becomes the double taunt. It kept the first press\'s frames in the measurements, so it is judged the same way. A success means the input condition was met; it does not reproduce a real hit or the opponent\'s situation (tech roll, wall).</p>

<h2>Reading the timeline</h2>
<p>The timeline on the <strong>Taunt Jet Upper</strong> tab draws one taunt with the press as frame 1. Frames 13–34 get one cell each, so the count to the knee and the cancel window are wide; 2–12 and the ignored 35–77 are folded into one cell each.</p>
<ul>
<li><strong>Top row</strong>: where an input cancels (up to 32) and where it is ignored (33–77).</li>
<li><strong>Frame cells</strong>: the input read on each frame. Red 28 is the knee, gold 29 · 30 · 31 are the targets (→ · ★ · ←+RP), green 44 is the last frame that combos (a green tick inside the folded 35–77 cell).</li>
<li><strong>+16 bar</strong>: the knee\'s advantage over frames 29–44.</li>
<li><strong>Bottom bars</strong>: the move you actually pressed, its command and its startup. Green when it lands by 44 (combo), red when it runs past (blocked).</li>
</ul>

<h2>Common mistakes</h2>
<ul>
<li><strong>The f one frame late</strong>: f on 30 makes the Jet Upper land on 45 and it is blocked. Waiting to see the knee is too late; count the beat from the taunt press.</li>
<li><strong>The f too early</strong>: an input on 28 or earlier cancels the taunt before the knee comes out.</li>
<li><strong>Losing the neutral</strong>: going straight from f to b gives b+2. Let go for one frame, or on a keyboard add b while still holding f.</li>
<li><strong>Splitting 1, 3 and 4</strong>: all three buttons must land on one frame for the taunt. As in the game, the settings can put 1+3+4 on one key (keyboard L and gamepad RB/R1 by default).</li>
</ul>

<h2>How to practice</h2>
<ol>
<li>On the <a href="@">practice screen</a>, press the <strong>Character</strong> button left of the mode tabs and pick <strong>Bryan</strong>.</li>
<li>Start on the <strong>Fastest Jet Upper</strong> tab with the Jet Upper alone, no taunt. The f is frame 1 and a 15-frame timeline draws your input; f 1 · n 1 · b+2 together (a 3-frame input) is the fastest. When no Jet Upper comes out it tells you why (no f, a diagonal in between, too slow).</li>
<li>On the <strong>Taunt Jet Upper</strong> tab, press the taunt and line the f up with frame 29 using the timeline and the first-input (cancel) frame.</li>
<li>When it sticks, run the <strong>10-try challenge</strong>. With a nickname the result goes to the "Taunt Jet Upper ×10" leaderboard.</li>
<li>Bryan has no wavedash and no Mishima moves like the EWGF, so those modes are hidden; Backdash 10s is still there.</li>
</ol>
`,
    },
    {
      slug: 'guide/frames/',
      updated: '2026-11-29',
      title: 'Frames and Input Judging — the 60Hz Grid and Input Lag',
      description: 'What a frame is in fighting games and how Mishima Dojo judges inputs on a 60Hz grid: why a browser differs from the game, device timing errors and how to reduce them.',
      lead: 'What “one-frame just input” means, and how a browser practice tool measures it.',
      video: {id: '2Om0xSBKogE', title: '철권의 기묘한 판정에 대하여 - 히트박스편'}, videoNote: 'Video in Korean.',
      body: `
<p class="related-video"><strong>Related Short</strong> <a href="https://www.youtube.com/shorts/ZqjmFsCPgxk" target="_blank" rel="noopener">Hit detection and patents in games ↗</a></p>
<h2>What a frame is</h2>
<p>Tekken runs at 60 frames per second. One frame is about 16.67ms, and startup, recovery and frame advantage are all given in frames. A “just” move like the EWGF needs two inputs in the <strong>same frame</strong>. Two inputs close in time can still fail if they straddle a frame boundary, and two a little further apart succeed if they fall in the same frame.</p>

<h2>Mishima Dojo\'s 60Hz grid</h2>
<p>Mishima Dojo places the input times the browser records on a shared 60Hz grid.</p>
<ol>
<li>The keyboard uses the key event time; a gamepad uses the time the pad reports.</li>
<li>Each time is rounded to the nearest 16.67ms cell.</li>
<li>Two inputs with the same cell number are in the same frame.</li>
</ol>
<p>This differs from “success if the gap is under N ms”. A 5ms gap across a cell boundary is two frames; a 12ms gap inside one cell is one frame. The game also reads input per frame, so this is closer to how the game behaves. The grid does not depend on your monitor\'s refresh rate, so a 144Hz screen uses the same standard.</p>

<h2>Why it is not identical to the game</h2>
<p>A browser cannot see the game\'s frame timing, so the site\'s grid and the game\'s grid are offset from each other. An input near a boundary can succeed here and fail in the game, or the other way round. What matters is <strong>your success rate and error distribution over many tries</strong>, not a single result. A high rate with errors clustered near 0 carries over to the game.</p>

<h2>Timing error by device</h2>
<div class="table"><table>
<tr><th>Device</th><th>Character</th><th>Tip</th></tr>
<tr><td>Keyboard / leverless</td><td>Key event times are fairly accurate, and chords are easy.</td><td>A diagonal is two keys: hold down first, then press forward.</td></tr>
<tr><td>Gamepad</td><td>The browser reads the pad periodically, which can add a few ms of error.</td><td>The d-pad has cleaner direction boundaries than an analogue stick.</td></tr>
<tr><td>Stick</td><td>Usually recognised as a gamepad. Passing between directions easily registers stray diagonals.</td><td>Directions and buttons can be remapped in settings.</td></tr>
<tr><td>Phone touch</td><td>On-screen touch buttons.</td><td>Precision is low; use it only to learn the shape of an input.</td></tr>
</table></div>

<h2>Reading the input log</h2>
<p>The input log on the left of the practice screen lists the newest input at the top. Inputs in the same 60Hz cell share one line, so <code>↘+2</code> means d/f and button 2 were in the same frame. A direction line shows how many frames it was held; a button-only line shows the gap from the previous input. If an EWGF came out as a WGF, you will see ↘ and +2 on separate lines.</p>

<h2>Reducing error</h2>
<ul>
<li>Close heavy tabs and programs while practising. A busy browser can handle input events late.</li>
<li>Use a wired connection for wireless pads when you can.</li>
<li>Keep laptops on mains power to avoid power-saving delays.</li>
</ul>
`,
    },
    {
      slug: 'about/',
      updated: '2026-10-16',
      title: 'About Mishima Dojo & Contact',
      description: 'Mishima Dojo is a free browser trainer that judges Tekken Mishima inputs frame by frame. Why it exists, where its judging is limited, how it is run and how to get in touch.',
      lead: 'Mishima Dojo is an unofficial, fan-made practice tool built and run by an individual developer who plays Tekken.',
      body: `
<h2>What is Mishima Dojo?</h2>
<p>Mishima Dojo (미시마 도장, 三島道場) is a free browser tool for practising the core inputs of the Mishima-style characters in Tekken: the EWGF (<code>f,N,d,d/f+2</code>), the wave dash (<code>6N23 6 N …</code>), the Korean backdash (<code>414 N …</code>), the wave-cancel while-standing upper and the d/f+2 → EWGF link. There is nothing to install and no sign-up. It works with a keyboard, a gamepad or a leverless (hitbox) controller, and phones get on-screen touch buttons.</p>
<p>Besides unlimited <strong>Free practice</strong> and the practice modes (wave, wave-cancel upper, d/f+2 link, dummy rush, backdash and more), <strong>Challenge Mode</strong> tests you under fixed conditions:</p>
<ul>
<li><strong>Wave 10s</strong>: how many crouch dashes you chain in ten seconds, and how fast</li>
<li><strong>Wave ×5</strong>: how fast you finish five crouch dashes, in seconds</li>
<li><strong>Dummy Rush 30s</strong>: hit high, mid and low dummies with EWGF, f,f+2 and hell sweep for points</li>
<li><strong>Backdash 10s</strong>: distance covered in ten seconds, and your cancel timing</li>
</ul>
<p>Pick a nickname and your challenge results go on the leaderboards, so you can compare with other players. Every result card can be saved as an image and shared, and the top 10 runs on each leaderboard can be watched as replays with their input log.</p>

<h2>Why it exists</h2>
<p>You cannot play a Mishima without the EWGF and the wave dash, but practising them means booting the game, entering training mode and checking one attempt at a time. When an attempt fails, you are usually left with a vague “too late” feeling: it is hard to tell how many milliseconds late the button was, or which input broke the wave.</p>
<p>So this tool lets you warm up with just a keyboard, without the game, and <strong>names the cause</strong> of every failure. When an EWGF comes out as a plain wind god fist, it shows how many ms late the button was; when a wave breaks, it tells you whether it was a “Missing cancel 6” or a “Missing start 6”. Results over many attempts are collected into a histogram and a speed chart, so you can see which way your mistakes lean.</p>

<h2>How judging works, and its limits</h2>
<p>Every judgment on Mishima Dojo is based only on <strong>when and in what order you pressed things</strong>. The site does not connect to the game or read its screen, and it does not act as a macro or a cheat.</p>
<ul>
<li>Just-frame inputs such as the EWGF are judged by placing each input time on a shared 60Hz grid and checking whether they land in the same cell. The details are in <a href="@guide/frames/">Frames and Input Judging</a>.</li>
<li>A browser cannot see the game's frame timing, so inputs near a boundary can be judged differently from the game. Look at your success rate and error spread over many attempts rather than a single result.</li>
<li>Backdash distance uses community measurements; the frame targets for the wave-cancel upper and the d/f+2 link are values the operator checked in the game. Some values are still assumptions and are labelled as such in the guides; they are corrected when better data comes in.</li>
<li>The walking, dashing and backdash animation is for show only and never changes judging or records.</li>
</ul>

<h2>How the site is run</h2>
<p>Everything is free. The domain, the server and new features are paid for by donations (Ko-fi and KakaoPay), and ads may be shown to help with running costs. There are no paid features and no records you have to pay for.</p>
<p>Login is optional. Guest progress stays in the browser. Signed-in counters, attendance, achievements, unclaimed rewards and outfits are stored in Cloudflare D1 for restoration on other devices. Bindings and recent challenges stay on each device. <a href="@privacy/">Privacy policy</a></p>
<p>The operator may hide or delete manipulated records and inappropriate posts. Updates are listed by date under <strong>Announcements</strong> on the practice screen.</p>

<h2>Trademarks and assets</h2>
<p>Mishima Dojo is an unofficial fan-made tool and is not affiliated with the game's publisher. TEKKEN is a trademark of Bandai Namco Entertainment Inc. The character art in the practice view and the dojo background were made by the operator. The portraits on the character select button and the character and move names come from the official game so each character is easy to recognize; they belong to Bandai Namco Entertainment Inc. Move names and notation in the guides follow what players commonly use.</p>

<h2>The operator</h2>
<p>Mishima Dojo is built and run by master_shin, an individual developer who plays Tekken. It first went public in September 2026 and has since added Mist Step EWGF (f,N,d/f+2), backdash, wave-cancel upper and d/f+2 link practice, as well as English and Japanese screens. Input breakdown videos go up on the <a href="https://www.youtube.com/@master_shin" rel="noopener">operator's YouTube channel</a>.</p>

<h2>Contact</h2>
<p>If judging feels different from the game, a guide has something wrong, you have a feature idea, or you want a record or post deleted, please send an email.</p>
<p><strong>Email</strong>: <a href="mailto:tlstjdgus3@gmail.com">tlstjdgus3@gmail.com</a></p>
<p>Including the following helps a quick answer:</p>
<ul>
<li><strong>Judging issues</strong>: your input device (keyboard, pad, stick, …), browser and practice mode, and if possible a screenshot that shows the input history</li>
<li><strong>Deleting records or posts</strong>: your nickname and the record or post in question. You can also delete your own leaderboard entry with the delete button on your row.</li>
<li><strong>Guide errors</strong>: the page address and what is wrong</li>
</ul>
<p>Quick comments and questions are also welcome in the <strong>Shoutbox</strong> on the practice screen. The site is run by one person, so replies may take a few days.</p>
`,
    },
    {
      slug: 'privacy/',
      updated: '2026-12-06',
      title: 'Privacy Policy',
      description: 'What Mishima Dojo stores, how it uses browser storage, advertising (Google AdSense) cookies, and how to delete your data.',
      lead: 'Login is optional. Guest progress stays in the browser. Signed-in counters, attendance, achievements, unclaimed rewards and outfits are stored in Cloudflare D1 for restoration on other devices. Bindings and recent challenges stay on each device.',
      body: `
<h2>1. Operator</h2>
<p>The site is run by an individual operator, master_shin. Questions about personal data and deletion requests go to <a href="mailto:tlstjdgus3@gmail.com">tlstjdgus3@gmail.com</a>.</p>

<h2>2. Data stored in your browser</h2>
<p>The following is stored in your browser\'s storage (localStorage). Your nickname and ownership token are also sent for server authentication; leaderboard records, posts and votes are sent when you use the server features described below.</p>
<ul>
<li>Settings (language, sound, key and pad bindings, display options)</li>
<li>When you search for a nickname, the dojo server sends the query to Wavu. The dojo viewer uses the Tekken ID to read character play counts and matches from the public Wavu profile. Opening a profile retrieves public Wavu replays to check character ranks and daily Tekken Power. Opening match details also retrieves the replay for that match. To send fewer requests to Wavu, the confirmed character ranks and daily Tekken Power of the 30 most recently opened players are kept in this browser, so reopening a player only checks newer matches. They are never sent to our server, and clearing the site data in your browser removes them. The EWGF comparison link opens EWGF.GG in a new tab.</li>
<li>Practice records, best records per mode, running statistics, achievements, outfits and daily rewards</li>
<li>Which announcements you have read and which posts you liked or disliked</li>
<li>Your nickname and a random token that proves you own it</li>
<li><strong>Page views</strong>: the site stores daily totals to display popular pages over the last seven days. The browser keeps the last counted date per page to prevent repeat counts on the same day. The totals do not contain nicknames or browser identifiers. Referrals are grouped by the previous dojo page or by categories such as search, YouTube and communities. Full external URLs and search terms are not stored.</li>
</ul>
<p>The server stores a per-account salt and password verifier, and hashes 30-day session tokens. There is no email recovery. The browser keeps unconfirmed changes in IndexedDB and uses local storage temporarily if restoration is delayed. It retries those changes under the same account. Logout revokes the session. A signed-in reset clears account progress across devices and recent challenges on this device. Guest reset affects this browser. The registered nickname, public posts and rankings are retained.</p>
<p>Clearing site data removes local records and unconfirmed changes. You can sign back in with a linked nickname and password. An unlinked nickname cannot be transferred if its ownership token is lost.</p>

<h2>3. Data stored on the server</h2>
<p>For the leaderboard, message board and visitor count, the following is stored on Cloudflare (Workers and D1). No names, email addresses or phone numbers are collected.</p>
<div class="table"><table>
<tr><th>Feature</th><th>Stored</th><th>When</th></tr>
<tr><td>Optional account</td><td>Password verifier, salt and cost, session hash and expiry, counters, attendance dates, rewards, outfit, reset generation, random device ID and last saved sequence</td><td>When linking, logging in or saving progress</td></tr>
<tr><td>Nickname</td><td>Nickname, ownership token, time registered</td><td>When you choose a nickname</td></tr>
<tr><td>Leaderboard</td><td>Nickname, mode, score and details, display language, time</td><td>When you finish a timed mode</td></tr>
<tr><td>Message board</td><td>Nickname, post and reply text, time, likes and dislikes</td><td>When you post or vote</td></tr>
<tr><td>Visitor count</td><td>A per-day total</td><td>On your first visit of the day (nothing that identifies you)</td></tr>
</table></div>
<p>Nicknames, leaderboard records and posts are visible to other visitors. Please do not include anything that identifies you.</p>

<h2>4. IP addresses and access logs</h2>
<p>The site\'s server uses your IP address briefly for rate limiting posts, nickname registration and votes, and does not store it in its database. GitHub Pages (GitHub, Inc.), which serves the site, and Cloudflare, Inc., which runs the server, may process access logs such as IP addresses and browser information for security and operation under their own policies.</p>

<h2>5. Advertising and cookies (Google AdSense)</h2>
<p>The site may show Google AdSense ads.</p>
<ul>
<li>Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this site or other websites.</li>
<li>Google\'s use of advertising cookies enables it and its partners to serve ads based on your visits to this site and/or other sites on the Internet.</li>
<li>You can opt out of personalised advertising in <a href="https://adssettings.google.com/" rel="noopener">Google Ads Settings</a>, and opt out of third-party vendors\' cookies for personalised advertising at <a href="https://www.aboutads.info/choices/" rel="noopener">www.aboutads.info</a>.</li>
<li>See <a href="https://policies.google.com/technologies/partner-sites" rel="noopener">how Google uses information from sites that use its services</a>.</li>
</ul>
<p>Apart from advertising, the site itself uses no tracking cookies or analytics tools.</p>

<h2>6. External services</h2>
<ul>
<li><strong>Google Fonts</strong>: loading fonts sends your IP address and similar data to Google.</li>
<li><strong>YouTube</strong>: some guides embed videos from the operator's channel in privacy-enhanced mode (youtube-nocookie.com). YouTube does not store viewing information before you press play; once you play a video, Google's privacy policy applies.</li>
<li><strong>Donation links</strong>: Ko-fi and KakaoPay are external sites; anything you enter there follows their policies. The site receives no donor information.</li>
</ul>

<h2>7. Retention and deletion</h2>
<ul>
<li>You can delete your own leaderboard record with the delete button on your row.</li>
<li>To delete posts, replies or a nickname, email the operator; requests are handled after confirmation.</li>
<li>Other server data is kept while the service runs and deleted when it closes.</li>
<li>The operator may hide or delete fraudulent records and inappropriate posts.</li>
</ul>

<h2>8. Children</h2>
<p>The site does not knowingly collect personal information from children under 14. Please do not put identifying information in nicknames or posts.</p>

<h2>9. Changes</h2>
<p>If this policy changes, the new text and date will be posted on this page.</p>
<p>Effective: October 1, 2026</p>
`,
    },
  ],
};

module.exports.pages.push(...require('./data')('en',module.exports.ui));
require('./pageviews')(module.exports.pages);
