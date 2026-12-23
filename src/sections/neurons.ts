import { $, COLORS } from '../canvas.ts';
import { DT, filterStep, makeNeuron, TYPES, type NeuronType } from '../sim/neurons.ts';

const ABOUT: Record<NeuronType, string> = {
  SA1: 'Notices slow, steady pressing.',
  RA: 'Notices change and flutter, like a slip.',
  PC: 'Notices fast vibration, like a buzz.',
};
const LOW = 2, HIGH = 1000; // Hz

/** Shake one model neuron at a single frequency and measure how much gets through its filter. */
function response(type: NeuronType, hz: number) {
  const n = makeNeuron(type), settle = 0.15 + 1 / hz, end = settle + Math.ceil(hz / 20) / hz; // whole waves only
  let sum = 0;
  for (let i = 0; i * DT < end; i++) {
    const y = filterStep(n, Math.sin(2 * Math.PI * hz * i * DT));
    if (i * DT > settle) sum += y * y;
  }
  return Math.sqrt(sum / (end - settle));
}

/** Three cards. Picking one filters the spikes; picking it again shows all of them. */
export function initNeurons(onPick: (only: NeuronType | undefined) => void) {
  const W = 300, H = 120, x = (hz: number) => (Math.log(hz / LOW) / Math.log(HIGH / LOW)) * W;
  const freqs = Array.from({ length: 50 }, (_, i) => LOW * (HIGH / LOW) ** (i / 49));
  $('cards').innerHTML = TYPES.map((type) => {
    const curve = freqs.map((f) => response(type, f)), top = Math.max(...curve);
    const best = freqs[curve.indexOf(top)];
    const line = curve.map((v, i) => `${x(freqs[i]).toFixed(1)},${(H - (v / top) * (H - 8)).toFixed(1)}`).join(' ');
    const peak = type === 'SA1' ? 'strongest when slowest' : `strongest near ${Math.round(best / 10) * 10} vibrations per second`;
    return `<button type="button" class="card" data-type="${type}" aria-pressed="false">
      <strong style="color:${COLORS[type]}">${type}</strong><span>${ABOUT[type]}</span>
      <svg viewBox="0 -4 ${W} ${H + 28}" role="img" aria-label="${type} response by vibration speed: ${peak}">
        <polygon points="0,${H} ${line} ${W},${H}" fill="${COLORS[type]}" opacity="0.14"/>
        <polyline points="${line}" fill="none" stroke="${COLORS[type]}" stroke-width="2.5"/>
        <line x1="0" x2="${W}" y1="${H}" y2="${H}" stroke="#858c94"/>
        ${[10, 100].map((f) => `<text x="${x(f)}" y="${H + 19}" text-anchor="middle">${f} Hz</text>`).join('')}
      </svg></button>`;
  }).join('');
  let only: NeuronType | undefined;
  const cards = [...$('cards').querySelectorAll<HTMLButtonElement>('button')];
  cards.forEach((card) => {
    card.onclick = () => {
      const type = card.dataset.type as NeuronType;
      only = only === type ? undefined : type;
      cards.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.type === only)));
      $('cardNote').textContent = only ? `Showing only ${only}. Pick it again to see all three.` : 'Showing all three types. Pick a card to see one alone.';
      onPick(only);
    };
  });
}
