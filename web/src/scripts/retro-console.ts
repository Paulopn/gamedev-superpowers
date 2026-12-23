import { cartridges, type Cartridge } from './arcade-cartridges';
import { createLessonPlayer } from './lesson-demo';
import { drawSetup, GREETING_MS, POWER_ON_MS, SETUP } from './power-on';

const FRAME_MS = 1000 / 60;
const TIMER_SLACK = 2;
/** The arcade plays by itself again this long after the last touch. */
const IDLE_S = 7;
const TAP_MS = 140;
const BURST_S = 0.7;
/** Left alone, every demo shows its trick, then what happens without it, then the trick again. */
const TOUR: [seconds: number, on: boolean][] = [[6, true], [10.5, false], [15, true]];
const SECRET = cartridges.length - 1;
const SPILL_MS = 60;
/** A game that loads faster than this needs no loading screen. */
const PATIENCE_MS = 120;

async function insert(cartridge: Cartridge, scripts: string) {
  const buffer = document.createElement('canvas');
  const player = await createLessonPlayer(buffer, cartridge.slug, scripts, 1);
  const { input, params, state } = player;
  let burst = 0;
  let idle = IDLE_S;
  let trick = true;

  const stick = () => Number(input.keys.has('ArrowRight')) - Number(input.keys.has('ArrowLeft'));
  const touch = () => {
    idle = 0;
    input.auto = false;
  };
  const set = (on: boolean) => {
    trick = on;
    cartridge.apply?.(player, on);
  };
  set(true);

  return {
    buffer,
    params,
    set,
    frame: () => cartridge.frame(state),
    steer(direction: number) {
      input.keys.delete('ArrowLeft');
      input.keys.delete('ArrowRight');
      if (direction) input.keys.add(direction < 0 ? 'ArrowLeft' : 'ArrowRight');
      if (direction) touch();
    },
    press() {
      touch();
      burst = 1;
      input.keys.add('Space');
      input.pressed.add('Space');
      cartridge.fire?.(player);
    },
    release: () => input.keys.delete('Space'),
    point(x: number, y: number, down: boolean) {
      if (cartridge.plays || cartridge.step === undefined) return;
      Object.assign(input.mouse, { x, y, down, inside: true });
      idle = 0;
    },
    update(dt: number) {
      const playing = stick() !== 0 || input.keys.has('Space');
      idle = playing ? 0 : idle + dt;
      if (idle > IDLE_S) {
        input.auto = true;
        input.mouse.inside = input.mouse.down = false;
      }
      cartridge.step?.(player, { dt, on: trick, burst, stick: stick() });
      burst = Math.max(0, burst - dt / BURST_S);
      player.advance(dt);
    },
  };
}

export function mountConsole(root: HTMLElement) {
  const scripts: Record<string, string> = JSON.parse(root.dataset.cartridges!);
  const lessons = root.dataset.lessons!;
  const find = <T extends HTMLElement = HTMLElement>(selector: string) => root.querySelector<T>(selector)!;
  const machine = find('.machine');
  const stick = find<HTMLButtonElement>('.stick');
  const fire = find<HTMLButtonElement>('.fire');
  const lamp = find<HTMLButtonElement>('.lamp');
  const screen = find<HTMLButtonElement>('.screen');
  const playback = find<HTMLButtonElement>('.playback');
  const trick = find<HTMLInputElement>('.trick input');
  const hint = find('.hint');
  const spill = find<HTMLCanvasElement>('.spill').getContext('2d')!;
  const tube = find<HTMLCanvasElement>('.tube').getContext('2d')!;
  const sharpness = tube.canvas.width / 960;
  tube.scale(sharpness, sharpness);
  // The glass corners come from the projection in media/retro/workstation.py.
  tube.beginPath();
  tube.moveTo(329,109);
  tube.lineTo(641,109);
  tube.quadraticCurveTo(687,109,683,155);
  tube.lineTo(668,366);
  tube.quadraticCurveTo(665,416,620,412);
  tube.lineTo(319,383);
  tube.quadraticCurveTo(278,380,281,340);
  tube.lineTo(290,148);
  tube.quadraticCurveTo(293,109,329,109);
  tube.clip();
  tube.transform(1,0,-.045,1,0,0);

  // Use the same projection for the picture and the pointer on the tilted glass.
  const glassLeft = 294;
  const glassTop = 108;
  const glassWidth = 398;
  const glassHeight = (u: number) => 276 + 32 * u;

  let index = 0;
  let current: Awaited<ReturnType<typeof insert>> | undefined;
  let request = 0;
  let animation = 0;
  let waiting = 0;
  let previous = 0;
  let spilled = 0;
  let elapsed = 0;
  let visible = false;
  let paused = false;
  let touring = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  function project(picture: HTMLCanvasElement, x0: number, y0: number, width: number, height: number) {
    // Project narrow strips to follow the perspective of the glass.
    const strips = 40;
    for (let i = 0; i < strips; i++) {
      const u = i / strips;
      tube.drawImage(picture, x0 + width * u, y0, width / strips, height,
        glassLeft + glassWidth * u, glassTop, glassWidth / strips + 1, glassHeight(u));
    }
    // The light of the screen falls on the wall behind the PC.
    if (previous - spilled < SPILL_MS) return;
    spilled = previous;
    spill.globalAlpha = 0.18;
    spill.drawImage(picture, x0, y0, width, height, 0, 0, spill.canvas.width, spill.canvas.height);
  }

  const setup = document.createElement('canvas');
  Object.assign(setup, SETUP);
  const setupContext = setup.getContext('2d')!;
  let asked = 0;
  let cold = true;

  /** Until the game is there, the PC switches on and says what it is loading. */
  function wait(now: number) {
    if (current || !root.isConnected) return;
    waiting = requestAnimationFrame(wait);
    if (!cold && now - asked < PATIENCE_MS) return;
    previous = now;
    drawSetup(setupContext, Math.max(0, now - asked) / 1000, cartridges[index].name, cold);
    project(setup, 0, 0, setup.width, setup.height);
  }

  function paint() {
    const { buffer, frame } = current!;
    project(buffer, ...frame());
    const { trick: name } = cartridges[index];
    tube.font = '13px "Departure Mono", ui-monospace, monospace';
    const words = `${name} ${trick.checked ? 'ON' : 'OFF'}`.toUpperCase();
    tube.fillStyle = '#05070bb8';
    tube.fillRect(glassLeft + 21, glassTop + 19, tube.measureText(words).width + 16, 22);
    tube.fillStyle = trick.checked ? '#b9f2cf' : '#ff9d92';
    tube.fillText(words, glassLeft + 29, glassTop + 35);
  }

  function tick(now: number) {
    if (!current || !root.isConnected) return;
    animation = requestAnimationFrame(tick);
    if (now - previous < FRAME_MS - TIMER_SLACK || document.documentElement.hasAttribute('data-zoom')) return;
    const dt = Math.min((now - previous) / 1000, .1);
    previous = now;
    current.update(dt);
    paint();
    if (!touring || root.matches(':has(.controls:hover, .machine button:hover, :focus-visible)')) return;
    elapsed += dt;
    const act = TOUR.find(([until]) => elapsed < until);
    if (!act) load((index + 1) % SECRET);
    else if (act[1] !== trick.checked) setTrick(act[1]);
  }

  function sync() {
    cancelAnimationFrame(animation);
    playback.toggleAttribute('data-paused', paused);
    playback.title = paused ? 'Resume demo' : 'Pause demo';
    playback.setAttribute('aria-label', playback.title);
    if (!visible || document.hidden || paused || !current) return;
    previous = performance.now();
    animation = requestAnimationFrame(tick);
  }

  /** Someone took over: the demo stays, and a paused one wakes up. */
  function take() {
    touring = false;
    if (!paused) return;
    paused = false;
    sync();
  }

  function setTrick(on: boolean) {
    trick.checked = on;
    machine.toggleAttribute('data-off', !on);
    lamp.setAttribute('aria-pressed', String(on));
    find('.lesson-words').textContent = cartridges[index][on ? 'on' : 'off'];
    current?.set(on);
  }

  function turnOn() {
    cancelAnimationFrame(waiting);
    if (!cold || !asked) asked = performance.now();
    waiting = requestAnimationFrame(wait);
  }

  async function load(slot: number) {
    const id = ++request;
    cancelAnimationFrame(animation);
    current = undefined;
    index = slot;
    turnOn();
    elapsed = 0;
    const cartridge = cartridges[index];
    const { slug, name, action, steer, trick: technique } = cartridge;
    find('.info strong').textContent = name;
    find('.keys-steer').textContent = steer;
    find('.keys-fire').textContent = action.toLowerCase();
    find('.trick-name').textContent = technique;
    trick.setAttribute('aria-label', technique);
    find<HTMLAnchorElement>('.play').href = `${lessons}${slug}/`;
    lamp.title = `${technique}: on or off`;
    lamp.setAttribute('aria-label', technique);
    stick.title = `Drag to ${steer}`;
    stick.setAttribute('aria-label', stick.title);
    for (const button of [fire, screen]) {
      button.title = action;
      button.setAttribute('aria-label', action);
    }
    setTrick(true);
    try {
      const player = await insert(cartridge, scripts[slug]);
      if (cold) await new Promise((done) => setTimeout(done, asked + POWER_ON_MS - performance.now()));
      if (id !== request) return;
      cancelAnimationFrame(waiting);
      cold = false;
      current = player;
      paint();
      tube.canvas.dataset.ready = '';
      sync();
    } catch (error) {
      if (id !== request) return;
      cancelAnimationFrame(waiting);
      tube.clearRect(0, 0, 960, 720);
      find('.lesson-words').textContent = 'This preview could not load.';
      console.error(error);
    }
  }

  const step = (direction: number) => {
    take();
    load(index === SECRET ? 0 : (index + direction + SECRET) % SECRET);
  };

  // ---- hands on the machine ----
  const pose = (name = '') => {
    if (name) machine.dataset.input = name;
    else delete machine.dataset.input;
  };
  const steer = (direction: number) => {
    if (direction) take();
    pose(direction < 0 ? 'left' : direction > 0 ? 'right' : '');
    current?.steer(direction);
  };
  let tapping = 0;
  const press = () => {
    clearTimeout(tapping);
    take();
    pose('fire');
    current?.press();
  };
  const release = () => {
    if (machine.dataset.input === 'fire') pose();
    current?.release();
  };

  playback.onclick = () => {
    paused = !paused;
    sync();
  };
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(screen);

  for (const button of [fire, screen]) {
    button.addEventListener('pointerdown', (event) => {
      if (event.button) return;
      button.setPointerCapture(event.pointerId);
      point(event);
      press();
    });
    button.addEventListener('lostpointercapture', (event) => {
      point(event);
      release();
    });
    // Keyboard and assistive activation have no pointer sequence.
    button.addEventListener('click', (event) => {
      if (event.detail) return;
      press();
      tapping = window.setTimeout(release, TAP_MS);
    });
  }

  function point(event: PointerEvent) {
    if (paused || !current || event.currentTarget !== screen) return;
    const bounds = tube.canvas.getBoundingClientRect();
    const y = (event.clientY - bounds.top) * 720 / bounds.height;
    const x = (event.clientX - bounds.left) * 960 / bounds.width;
    const u = (x + .045 * y - glassLeft) / glassWidth;
    const v = (y - glassTop) / glassHeight(u);
    const [x0, y0, width, height] = current.frame();
    current.point(x0 + u * width, y0 + v * height, event.buttons === 1);
  }
  screen.addEventListener('pointermove', point);

  trick.addEventListener('change', () => {
    take();
    setTrick(trick.checked);
  });
  lamp.onclick = () => {
    take();
    setTrick(!trick.checked);
  };
  find('.next').onclick = () => {
    pose('next');
    setTimeout(() => machine.dataset.input === 'next' && pose(), TAP_MS);
    step(1);
  };
  for (const button of root.querySelectorAll<HTMLButtonElement>('[data-step]')) {
    button.onclick = () => step(Number(button.dataset.step));
  }
  for (const key of machine.querySelectorAll('button')) {
    const describe = () => { hint.textContent = key.title; };
    key.addEventListener('pointerenter', describe);
    key.addEventListener('focus', describe);
  }

  let grip: { id: number; x: number } | undefined;
  stick.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    stick.setPointerCapture(e.pointerId);
    grip = { id: e.pointerId, x: e.clientX };
  };
  stick.onpointermove = e => {
    if (grip?.id !== e.pointerId) return;
    const pull = e.clientX - grip.x;
    steer(Math.abs(pull) < 7 ? 0 : Math.sign(pull));
  };
  stick.onlostpointercapture = () => {
    grip = undefined;
    steer(0);
  };

  const code = '↑↑↓↓←→←→ba';
  const arrows: Record<string, string> = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓' };
  const held = new Set<string>();
  const steerByKeys = () => steer(Number(held.has('ArrowRight')) - Number(held.has('ArrowLeft')));
  let history = '';
  document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return;
    const node = e.target;
    if (!(node instanceof HTMLElement) || (node !== document.body && !machine.contains(node))) return;
    const bounds = machine.getBoundingClientRect();
    if (bounds.bottom < innerHeight * .35 || bounds.top > innerHeight) return;
    const sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    if (e.code === 'Space' && (node === document.body || node.matches('.screen, .fire, .stick'))) {
      e.preventDefault();
      if (!e.repeat) press();
      return;
    }
    if (sideways || (arrows[e.key] && history.startsWith('↑'))) e.preventDefault();
    if (e.repeat) return;
    const typed = arrows[e.key] ?? e.key.toLowerCase();
    history = code.startsWith(history + typed) ? history + typed : typed === '↑' ? typed : '';
    if (history === code) {
      history = '';
      take();
      load(index === SECRET ? 0 : SECRET);
    } else if (sideways) {
      held.add(e.key);
      steerByKeys();
    }
  });
  document.addEventListener('keyup', e => {
    if (e.code === 'Space') release();
    if (held.delete(e.key)) steerByKeys();
  });
  window.addEventListener('blur', () => {
    held.clear();
    steer(0);
    release();
  });
  // The PC switches on once its picture is there: before that, a screen would hang in the air.
  const picture = find<HTMLImageElement>('.machine img');
  const greeted = picture.decode().catch(() => {}).then(turnOn);
  // Opening the graphics card can hold up a cold browser, so the page appears first and the game loads after it.
  const boot = async () => {
    await greeted;
    setTimeout(() => request || load(0), Math.max(0, asked + GREETING_MS - performance.now()));
  };
  if (document.readyState === 'complete') boot();
  else window.addEventListener('load', boot, { once: true });

  // Animate a single composite of the PC. Scaling the whole page can stall the
  // compositor on large viewports, especially with backdrop filters.
  const start = find<HTMLAnchorElement>('.start');
  let zoom: HTMLCanvasElement | undefined;
  let timer = 0;
  let frame = 0;
  function resetZoom() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    zoom?.remove();
    zoom = undefined;
    delete document.documentElement.dataset.zoom;
  }
  start.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (zoom) return;
    const glass = screen.getBoundingClientRect();
    const pc = machine.getBoundingClientRect();
    const cx = glass.left + glass.width / 2;
    const cy = glass.top + glass.height / 2;
    const scale = Math.max(innerWidth / glass.width, innerHeight / glass.height) * 1.2;
    const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 520 : 940;
    const overlay = document.createElement('canvas');
    overlay.width = innerWidth;
    overlay.height = innerHeight;
    overlay.className = 'crt-flight';
    overlay.setAttribute('aria-hidden', 'true');
    const ctx = overlay.getContext('2d')!;
    const backdrop = getComputedStyle(document.body).backgroundColor;
    const display = document.createElement('canvas');
    display.width = tube.canvas.width;
    display.height = tube.canvas.height;
    const still = display.getContext('2d')!;
    still.drawImage(tube.canvas, 0, 0);
    document.body.append(overlay);
    zoom = overlay;
    document.documentElement.dataset.zoom = '';
    const enter = () => {
      clearTimeout(timer);
      cancelAnimationFrame(frame);
      try { sessionStorage.setItem('gds.enter', String(Date.now())); } catch { /* Storage is optional. */ }
      location.assign(start.href);
      timer = window.setTimeout(resetZoom, 2500);
    };
    const begin = performance.now();
    function draw(now: number) {
      const t = Math.min(1, (now - begin) / duration);
      const progress = .5 - .5 * Math.cos(Math.min(1, t / .87) * Math.PI);
      const k = scale ** progress;
      const x = cx + (innerWidth / 2 - cx) * progress + (pc.left - cx) * k;
      const y = cy + (innerHeight / 2 - cy) * progress + (pc.top - cy) * k;
      ctx.clearRect(0, 0, overlay.width, overlay.height);
      ctx.fillStyle = backdrop;
      ctx.globalAlpha = Math.min(1, progress * 6);
      ctx.fillRect(0, 0, overlay.width, overlay.height);
      ctx.globalAlpha = Math.min(1, (1 - t) / .16);
      if (picture.naturalWidth) ctx.drawImage(picture, x, y, pc.width * k, pc.height * k);
      ctx.drawImage(display, x, y, pc.width * k, pc.height * k);
      if (t >= 1) enter();
      else frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    timer = window.setTimeout(enter, duration + 500);
  });
  window.addEventListener('pagehide', resetZoom);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && zoom) resetZoom();
  });
}
