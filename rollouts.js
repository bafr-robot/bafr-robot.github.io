'use strict';
const $ = id => document.getElementById(id);
const scenes = {
  bowl: {
    title: 'Bowl selection',
    insight: 'BC still picks the bowl by the plate.',
    rows: [
      { kind: 'AP', variant: 'Object', focus: 'plate', caption: 'Pick the bowl next to the plate and place it on the plate.', frames: [107, 104] },
      { kind: 'AC', variant: 'Task', focus: 'ramekin', caption: 'Pick the bowl next to the ramekin and place it on the plate.', frames: [232, 123] }
    ]
  },
  milk: {
    title: 'Milk swap',
    insight: 'BC reaches for the milk’s old spot and picks up cream cheese.',
    rows: [
      { kind: 'AP', variant: 'Language', focus: 'milk', caption: 'Put the milk in the basket.', frames: [182, 153] },
      { kind: 'AC', variant: 'Swap', focus: 'milk', caption: 'Put the milk in the basket.', frames: [292, 185] }
    ]
  },
  sauce: {
    title: 'BBQ sauce',
    insight: 'BC still picks tomato sauce instead of BBQ sauce.',
    rows: [
      { kind: 'AP', variant: 'Object', focus: 'tomato sauce', caption: 'Place the tomato sauce in the basket.', frames: [183, 164] },
      { kind: 'AC', variant: 'Task', focus: 'BBQ sauce', caption: 'Place the BBQ sauce in the basket.', frames: [292, 186] }
    ]
  },
  pair: {
    title: 'Two items',
    insight: 'BC repeats the original sequence: cream cheese, then butter.',
    rows: [
      { kind: 'AP', variant: 'Language', focus: 'cream cheese', caption: 'Put the cream cheese and butter in the basket.', frames: [269, 267] },
      { kind: 'AC', variant: 'Task', focus: 'alphabet soup', caption: 'Put the alphabet soup and butter in the basket.', frames: [532, 253] }
    ]
  }
};
const kinds = {AP:'Action-preserving', AC:'Action-changing'};
const models = ['bc30','bafr15'];
const examples = document.querySelectorAll('[data-scene]');
const camera = $('camera'), play = $('play');
const slider = $('time'), stamp = $('stamp');
const simulationSpeed = 2.5;
let end = Number(slider.max);
let videos = [], clock, active = false, raf, token = 0;
function renderTime(t) {
  slider.value = t;
  stamp.textContent = t.toFixed(1) + ' / ' + end.toFixed(1) + ' s';
}
function pause() {
  active = false;
  ++token;
  cancelAnimationFrame(raf);
  videos.forEach(v => v.pause());
  play.textContent = Number(slider.value) >= end - .03 ? 'Replay' : 'Play all';
}
function seek(t) {
  for (const v of videos) v.currentTime = Math.min(v.duration || end, t);
  renderTime(t);
}
function update() {
  if (!active) return;
  // Seeking past a short clip may leave it paused at its last frame, not ended.
  if (clock.ended || clock.currentTime >= end - .001) {
    seek(end);
    pause();
    return;
  }
  const t = clock.currentTime;
  renderTime(t);
  for (const v of videos) {
    if (v !== clock && !v.seeking && t < v.duration && Math.abs(v.currentTime-t) > 0.13) v.currentTime = t;
  }
  raf = requestAnimationFrame(update);
}
async function start() {
  if (active) return;
  stopReal();
  const gen = ++token;
  active = true;
  $('status').textContent = '';
  play.textContent = 'Pause';
  if (Number(slider.value) >= end - .03) seek(0);
  const t = Number(slider.value);
  try {
    const ready = videos.filter(v => !v.duration || t < v.duration - .01);
    await Promise.all(ready.map(v => v.play()));
    if (gen === token) update();
  } catch (error) {
    if (gen !== token) return;
    pause();
    $('status').textContent = 'Playback paused. Press Play all to retry.';
  }
}
function toggle() { if (active) pause(); else start(); }
function setCamera() {
  for (const v of videos) v.parentElement.className =
    camera.value === 'both' ? 'screen' : 'screen single ' + camera.value;
}
function loadExamples(task) {
  pause();
  const scene = scenes[task];
  $('examples').replaceChildren();
  $('status').textContent = '';
  for (const b of examples) b.setAttribute('aria-pressed', String(b.dataset.scene === task));
  $('insight').textContent = scene.insight;
  $('movie').href = 'BAFR-' + task + '-comparison.mp4';
  $('movie').textContent = 'Download 2×2 video';
  videos = [];
  let longest = 0;
  for (const {kind, variant, focus, caption, frames} of scene.rows) {
    const name = kinds[kind];
    const row = document.createElement('section');
    row.className = 'example';
    row.innerHTML = '<h3><span class="kind ' + kind.toLowerCase() + '">' + kind + ' · ' + variant + '</span>' + name + '<small></small></h3>';
    const sentence = row.querySelector('small');
    const i = caption.indexOf(focus);
    const target = document.createElement('strong');
    target.textContent = focus;
    sentence.append(caption.slice(0, i), target, caption.slice(i + focus.length));
    for (const [index, key] of models.entries()) {
      const label = index ? 'BAFR (ours)' : 'BC only';
      const steps = key.replace(/\D/g,'') + 'k';
      const ok = kind === 'AP' || key === 'bafr15';
      const fig = document.createElement('figure');
      fig.className = 'clip';
      fig.innerHTML = '<figcaption><div>' + label + ' <span>· ' + steps + '</span></div>' +
        (ok ? '<b>✓ Success</b>' : '<b class="fail">✕ Failure</b>') +
        '</figcaption><div class="screen"><video muted playsinline preload="auto"></video></div>';
      const v = fig.querySelector('video');
      v.muted = true;
      v.defaultPlaybackRate = v.playbackRate = simulationSpeed;
      v.src = 'media/' + task + '-' + kind.toLowerCase() + '-' + key + '.mp4';
      v.setAttribute('aria-label', name + ': ' + label + ' at ' + steps + '. ' + caption);
      v.addEventListener('error', () => {
        if (v.isConnected) { pause(); $('status').textContent = 'Could not load ' + name + ' · ' + label; }
      });
      v.parentElement.onclick = toggle;
      if (frames[index] > longest) { clock = v; longest = frames[index]; }
      videos.push(v);
      row.append(fig);
    }
    $('examples').append(row);
  }
  slider.max = end = longest / 20;
  setCamera();
  renderTime(0);
  play.textContent = 'Play all';
}
play.onclick = toggle;
$('reset').onclick = () => { pause(); seek(0); play.textContent = 'Play all'; };
for (const b of examples) b.onclick = () => loadExamples(b.dataset.scene);
camera.onchange = setCamera;
slider.oninput = () => { pause(); seek(Number(slider.value)); };
const real = [$('bc20'), $('bc5')];
const trial = $('real-trial'), realTime = $('real-time'), realPlay = $('real-play');
let playingReal = false, realFrame, realToken = 0;
// Both hardware clips are encoded at 12x. Use the same clock for the
// approach and slow down together for the final grasp, lift and hold.
function realRateAt(t) {
  return (t < 6 ? 16 : 8) / 12;
}
function syncRealRate(t) {
  const rate = realRateAt(t);
  for (const v of real) {
    if (v.playbackRate !== rate) v.playbackRate = rate;
  }
}
function stopReal() {
  ++realToken;
  playingReal = false;
  cancelAnimationFrame(realFrame);
  real.forEach(v => v.pause());
  realPlay.textContent = Number(realTime.value) >= 8.99 ? 'Replay' : 'Play both';
}
function seekReal(t) {
  stopReal();
  syncRealRate(t);
  real.forEach(v => { v.currentTime = t; });
  realTime.value = t;
  realPlay.textContent = t >= 8.99 ? 'Replay' : 'Play both';
}
function updateReal() {
  if (!playingReal) return;
  const [left, right] = real;
  realTime.value = left.currentTime;
  if (left.ended) { seekReal(9); return; }
  syncRealRate(left.currentTime);
  if (!right.seeking && Math.abs(left.currentTime - right.currentTime) > .1) right.currentTime = left.currentTime;
  realFrame = requestAnimationFrame(updateReal);
}
async function toggleReal() {
  if (playingReal) return stopReal();
  pause();
  if (Number(realTime.value) >= 8.99) seekReal(0);
  const token = ++realToken;
  playingReal = true;
  realPlay.textContent = 'Pause';
  $('real-status').textContent = '';
  try {
    await Promise.all(real.map(v => v.play()));
    if (token === realToken) updateReal();
  } catch (error) {
    if (token !== realToken) return;
    stopReal();
    $('real-status').textContent = 'Could not start both clips. Press Play both to retry.';
  }
}
function loadTrial() {
  stopReal();
  realTime.value = 0;
  realPlay.textContent = 'Play both';
  $('real-status').textContent = '';
  for (const k of [20, 5]) {
    const v = $('bc' + k), result = $('result' + k);
    const ok = k === 5;
    result.classList.toggle('fail', !ok);
    result.textContent = ok ? '✓ Success' : '✕ Failure';
    v.setAttribute('aria-label', 'BC ' + k + 'k, clip ' + trial.value + (ok ? ', success' : ', failure'));
    v.src = 'media/box-' + trial.value + '-bc' + k + '.mp4';
  }
}
trial.onchange = loadTrial;
realPlay.onclick = toggleReal;
$('real-reset').onclick = () => seekReal(0);
realTime.oninput = () => seekReal(Number(realTime.value));
for (const v of real) {
  v.defaultPlaybackRate = v.playbackRate = realRateAt(0);
  v.onclick = toggleReal;
  v.onerror = () => { stopReal(); $('real-status').textContent = 'Video unavailable: ' + v.getAttribute('aria-label'); };
}
if (trial.value !== '5') loadTrial();
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); stopReal(); } });
if (matchMedia('(max-width:680px)').matches) camera.value = 'front';
loadExamples('bowl');
