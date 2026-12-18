'use strict';
const $ = id => document.getElementById(id);
const scenes = {
  bowl: {
    title: 'Bowl selection',
    insight: 'BC still picks the bowl by the plate.',
    rows: [
      { kind: 'AP', variant: 'Object', focus: 'plate', caption: 'Pick the bowl next to the plate and place it on the plate.', frames: [107, 104] },
      { kind: 'AC', variant: 'Task', focus: 'ramekin', caption: 'Pick the bowl next to the ramekin and place it on the plate.', frames: [164, 123] }
    ]
  },
  milk: {
    title: 'Milk swap',
    insight: 'BC reaches for the milk’s old spot and picks up cream cheese.',
    rows: [
      { kind: 'AP', variant: 'Language', focus: 'milk', caption: 'Put the milk in the basket.', frames: [182, 153] },
      { kind: 'AC', variant: 'Swap', focus: 'milk', caption: 'Put the milk in the basket.', frames: [200, 185] }
    ]
  },
  sauce: {
    title: 'BBQ sauce',
    insight: 'BC still picks tomato sauce instead of BBQ sauce.',
    rows: [
      { kind: 'AP', variant: 'Object', focus: 'tomato sauce', caption: 'Place the tomato sauce in the basket.', frames: [183, 164] },
      { kind: 'AC', variant: 'Task', focus: 'BBQ sauce', caption: 'Place the BBQ sauce in the basket.', frames: [200, 186] }
    ]
  },
  pair: {
    title: 'Two items',
    insight: 'BC repeats the original sequence: cream cheese, then butter.',
    rows: [
      { kind: 'AP', variant: 'Language', focus: 'cream cheese', caption: 'Put the cream cheese and butter in the basket.', frames: [269, 267] },
      { kind: 'AC', variant: 'Task', focus: 'alphabet soup', caption: 'Put the alphabet soup and butter in the basket.', frames: [300, 253] }
    ]
  }
};
const kinds = {AP:'Action-preserving', AC:'Action-changing'};
const models = ['bc30','bafr15'];
const examples = document.querySelectorAll('[data-scene]');
const camera = $('camera');
const mediaVersion = '?v=20261218-1';
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

// Drive each comparison from one clock. Shorter successes hold their final
// frame until the entire group restarts; individual videos never loop alone.
function comparison(root, button, reset, slider, status, rateAt, stamp) {
  const label = button.textContent;
  let clips = [], clock, frame, generation = 0;
  let visible = false, running = false, wantsPlay = !reducedMotion.matches;

  function display(t) {
    slider.value = t;
    if (stamp) stamp.textContent = t.toFixed(1) + ' / ' + Number(slider.max).toFixed(1) + ' s';
  }
  function setRate(t) {
    const rate = rateAt(t);
    for (const v of clips) if (v.playbackRate !== rate) v.playbackRate = rate;
  }
  function seek(t) {
    setRate(t);
    for (const v of clips) v.currentTime = Math.min(t, v.duration || Number(slider.max));
    display(t);
  }
  function pause() {
    ++generation;
    running = false;
    cancelAnimationFrame(frame);
    for (const v of clips) v.pause();
    button.textContent = Number(slider.value) >= Number(slider.max) - .01 ? 'Replay' : label;
  }
  function fail() {
    wantsPlay = false;
    pause();
    status.textContent = 'Playback paused. Press ' + label + ' to retry.';
  }
  function update() {
    const t = clock.currentTime;
    if (clock.ended || t >= Number(slider.max)) {
      display(Number(slider.max));
      if (reducedMotion.matches) wantsPlay = false;
      pause();
      if (wantsPlay) start();
      return;
    }
    display(t);
    setRate(t);
    for (const v of clips) {
      if (v !== clock && !v.seeking && !v.ended && t < v.duration && Math.abs(v.currentTime - t) > .1) {
        v.currentTime = t;
      }
    }
    frame = requestAnimationFrame(update);
  }
  async function start() {
    if (running || !clock || document.hidden) return;
    const token = ++generation;
    running = true;
    button.textContent = 'Pause';
    status.textContent = '';
    if (Number(slider.value) >= Number(slider.max) - .01) seek(0);
    const t = Number(slider.value);
    setRate(t);
    try {
      const ready = clips.filter(v => !v.duration || t < v.duration - .01);
      await Promise.all(ready.map(v => v.play()));
      if (token === generation) update();
    } catch {
      if (token === generation) fail();
    }
  }
  function refresh() {
    if (visible && wantsPlay && !document.hidden) start();
    else pause();
  }
  function toggle() {
    wantsPlay = !running;
    if (wantsPlay) start();
    else pause();
  }
  function scrub(t) {
    wantsPlay = false;
    seek(t);
    pause();
  }
  button.onclick = toggle;
  reset.onclick = () => scrub(0);
  slider.oninput = () => scrub(Number(slider.value));
  document.addEventListener('visibilitychange', refresh);
  // Four stacked clips can be much taller than a phone in landscape.
  const threshold = root.id === 'examples' ? .06 : .15;
  const observer = new IntersectionObserver(entries => {
    visible = entries[entries.length - 1].intersectionRatio >= threshold;
    refresh();
  }, {threshold});
  observer.observe(root);

  function load(group, master, duration) {
    pause();
    clips = group;
    clock = master;
    slider.max = duration;
    display(0);
    button.textContent = label;
    status.textContent = '';
    for (const v of clips) {
      v.muted = true;
      v.defaultPlaybackRate = v.playbackRate = rateAt(0);
      v.onerror = () => { if (v.isConnected) fail(); };
    }
    refresh();
  }
  return {load, toggle};
}

const simulation = comparison($('examples'), $('play'), $('reset'), $('time'), $('status'), () => 2.5, $('stamp'));
let videos = [];
function setCamera() {
  for (const v of videos) v.parentElement.className =
    camera.value === 'both' ? 'screen' : 'screen single ' + camera.value;
}
function loadExamples(task) {
  const scene = scenes[task];
  $('examples').replaceChildren();
  for (const b of examples) b.setAttribute('aria-pressed', String(b.dataset.scene === task));
  $('insight').textContent = scene.insight;
  $('movie').href = 'BAFR-' + task + '-comparison.mp4' + mediaVersion;
  $('movie').textContent = 'Download 2×2 video';
  videos = [];
  let longest = 0, clock;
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
      v.src = 'media/' + task + '-' + kind.toLowerCase() + '-' + key + '.mp4' + mediaVersion;
      v.setAttribute('aria-label', name + ': ' + label + ' at ' + steps + '. ' + caption);
      v.parentElement.onclick = simulation.toggle;
      if (frames[index] > longest) { clock = v; longest = frames[index]; }
      videos.push(v);
      row.append(fig);
    }
    $('examples').append(row);
  }
  setCamera();
  simulation.load(videos, clock, longest / 20);
}
for (const b of examples) b.onclick = () => {
  loadExamples(b.dataset.scene);
  showFirstClip($('examples'));
};
camera.onchange = () => {
  setCamera();
  showFirstClip($('examples'));
};

// The real clips are encoded at 12×. Keep both views at 16× for the
// approach and 8× for the grasp, lift and final ~0.7 s hold.
const real = [$('bc20'), $('bc5')];
const trial = $('real-trial');
const hardware = comparison(document.querySelector('.real-pair'), $('real-play'), $('real-reset'),
  $('real-time'), $('real-status'), t => (t < 6 ? 16 : 8) / 12);

function loadTrial() {
  for (const k of [20, 5]) {
    const v = $('bc' + k);
    const src = 'media/box-' + trial.value + '-bc' + k + '.mp4' + mediaVersion;
    if (v.getAttribute('src') !== src) v.src = src;
    v.setAttribute('aria-label', 'BC ' + k + 'k, clip ' + trial.value + (k === 5 ? ', success' : ', failure'));
    v.onclick = hardware.toggle;
  }
  hardware.load(real, real[0], 203 / 24);
}
trial.onchange = () => {
  loadTrial();
  showFirstClip($('robot-pair'));
};
loadTrial();
// Reflow the existing players without reloading clips or resetting the shared clock.
const narrow = matchMedia('(max-width:680px)');
function showFirstClip(group) {
  if (!narrow.matches) return;
  const first = group.querySelector('.clip').getBoundingClientRect();
  const bar = group.closest('.comparison').querySelector('.toolbar');
  const overflow = first.bottom + bar.offsetHeight + 8 - window.innerHeight;
  if (overflow > 0 && first.top > 8) window.scrollBy(0, Math.min(overflow, first.top - 8));
}
const trialToolbar = trial.parentElement;
function placeTrialMenu() {
  if (narrow.matches) document.querySelector('.real-options').prepend(trial);
  else trialToolbar.append(trial);
}
placeTrialMenu();
narrow.addEventListener('change', placeTrialMenu);
for (const toggle of document.querySelectorAll('.view-toggle')) {
  toggle.onclick = () => {
    const group = $(toggle.getAttribute('aria-controls'));
    const large = group.classList.toggle('large-view');
    toggle.querySelector('span').textContent = large ? 'Side by side' : 'Enlarge';
    toggle.querySelector('i').className = large ? 'fas fa-columns' : 'fas fa-expand-alt';
    showFirstClip(group);
  };
}
if (narrow.matches) camera.value = 'front';
loadExamples('bowl');
