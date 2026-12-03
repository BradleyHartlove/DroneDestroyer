import type { Upgrade } from './upgrades';

/** HTML menu overlays (title, upgrade choice, pause, game over). */
export class UI {
  private el: HTMLElement;

  constructor() {
    this.el = document.getElementById('overlay')!;
  }

  hide(): void {
    this.el.classList.add('hidden');
    this.el.innerHTML = '';
  }

  private show(html: string): void {
    this.el.innerHTML = html;
    this.el.classList.remove('hidden');
  }

  private on(selector: string, fn: () => void): void {
    this.el.querySelector(selector)?.addEventListener('click', (e) => {
      e.stopPropagation();
      fn();
    });
  }

  showTitle(onStart: () => void): void {
    this.show(`
      <div class="panel">
        <h1>DRONE DESTROYER</h1>
        <p class="subtitle">Survive endless waves of hostile drones</p>
        <div class="controls">
          <div><b>WASD</b> move</div>
          <div><b>Mouse</b> aim</div>
          <div><b>Click</b> (hold) fire</div>
          <div><b>Space</b> dash</div>
          <div><b>Esc</b> pause</div>
          <div><b>M</b> mute</div>
        </div>
        <div class="bestiary">
          <div><b style="color:#4aa8ff">Shield</b> blocks shots from the front — flank it</div>
          <div><b style="color:#ff9a2e">Nail Gun</b> laser-sights, then fires nail bursts</div>
          <div><b style="color:#8cff3a">Walker</b> explodes up close, releasing crawlers</div>
          <div><b style="color:#5dff5d">Crawler</b> pops into goo that slows you</div>
          <div><b style="color:#ff3cc8">Plasma Sword</b> winds up, then lunges</div>
          <div><b style="color:#ffe14a">Bomber</b> lobs bombs where you're heading</div>
        </div>
        <button id="start">START</button>
        <div class="hint">Press Enter to start</div>
      </div>`);
    this.on('#start', onStart);
  }

  showUpgrades(wave: number, choices: Upgrade[], levels: Map<string, number>, onPick: (i: number) => void): void {
    const cards = choices
      .map((u, i) => {
        const lvl = levels.get(u.id) ?? 0;
        return `
        <div class="card" data-i="${i}">
          <span class="key">${i + 1}</span>
          ${lvl > 0 ? `<span class="level">Lv ${lvl} → ${lvl + 1}</span>` : ''}
          <div class="icon">${u.icon}</div>
          <div class="name">${u.name}</div>
          <div class="desc">${u.desc}</div>
        </div>`;
      })
      .join('');
    this.show(`
      <div class="panel">
        <h2>WAVE ${wave} CLEARED</h2>
        <p class="subtitle">Choose an upgrade</p>
        <div class="cards">${cards}</div>
        <div class="hint">Click a card or press 1–${choices.length}</div>
      </div>`);
    this.el.querySelectorAll<HTMLElement>('.card').forEach((card) => {
      card.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(Number(card.dataset.i));
      });
    });
  }

  showPause(onResume: () => void, onQuit: () => void): void {
    this.show(`
      <div class="panel" style="max-width:420px">
        <h2>PAUSED</h2>
        <button id="resume">RESUME</button><button id="quit" class="secondary">QUIT</button>
        <div class="hint">Esc to resume</div>
      </div>`);
    this.on('#resume', onResume);
    this.on('#quit', onQuit);
  }

  showGameOver(wave: number, score: number, kills: number, onRestart: () => void): void {
    this.show(`
      <div class="panel" style="max-width:560px">
        <h1 style="font-size:52px">DESTROYED</h1>
        <p class="subtitle">The drones got you</p>
        <div class="stats">
          <div><b>${wave}</b>wave</div>
          <div><b>${score.toLocaleString()}</b>score</div>
          <div><b>${kills}</b>drones</div>
        </div>
        <button id="restart">PLAY AGAIN</button>
        <div class="hint">Press Enter to restart</div>
      </div>`);
    this.on('#restart', onRestart);
  }
}
