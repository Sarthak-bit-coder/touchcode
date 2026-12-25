// The title and closing cards: the site's own 3D finger and lights, drawn one video frame at a time.
import { initFinger3d } from '../src/sections/finger3d.ts';
import { makeRng } from '../src/sim/random.ts';
import { scan, WINDOW } from '../src/sim/scan.ts';
import { makeTexture } from '../src/sim/textures.ts';

const WORDS = {
  opening: '<h1>TouchCode</h1><p>Can a bionic hand know what it is touching?</p>',
  closing: '<h1>TouchCode</h1><p>Touch, turned into code.</p><p class="small">touchcode-nine.vercel.app<br>Built with Claude Code</p>',
};
const draw = initFinger3d(), spikes = scan(makeTexture(4, makeRng(1)), 80, 1, 1); // brick, 8 times slower, as on the page
window.setCard = (id) => { document.getElementById('words').innerHTML = WORDS[id]; };
window.drawCard = (t, step) => {
  [...document.getElementById('words').children].forEach((el, i) => { el.style.opacity = Math.min(1, Math.max(0, (t - 0.2 - i * 0.35) / 0.5)); });
  draw(spikes, (t / 8) % WINDOW, undefined, step);
};
