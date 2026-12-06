// Open source-licenser: Stockfish (GPL-3.0), PeerJS (MIT) og GrejsChess' egne dele.

import { h, mount } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { PEERJS_URL } from '../multiplayer/peer.js';

export default {
  title: 'Licenser',
  async render(root) {
    const gplBox = h('pre', { class: 'license-text', tabindex: 0, 'aria-label': 'GNU General Public License version 3' }, 'Indlæser licensteksten …');
    mount(root,
      h('div', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Licenser og open source'), h('p', {}, 'GrejsChess bygger på fri software. Her er licenserne og kildekoden.'))),

      h('section', { class: 'card section stack' },
        h('div', { class: 'row between wrap' }, h('h2', {}, 'Stockfish 10 (stockfish.js 10.0.2)'), h('span', { class: 'chip' }, 'GPL-3.0')),
        h('p', {}, 'Den stærke skakmotor bag analyse og de stærkeste GrejsBots. Stockfish er fri software udgivet under GNU General Public License version 3. Motoren kører uændret i din browser som en Web Worker og leveres fra GrejsChess\' egen mappe – ikke fra en ekstern CDN.'),
        h('ul', { class: 'small' },
          h('li', {}, 'Ophavsret: © 2004–2018 Tord Romstad, Marco Costalba, Joona Kiiski, Gary Linscott og Stockfish-bidragyderne.'),
          h('li', {}, 'JavaScript/WebAssembly-udgave: niklasf/stockfish.js 10.0.2 (Emscripten-build af Stockfish 10).'),
          h('li', {}, 'Filer: assets/engine/stockfish.js, stockfish.wasm, stockfish.wasm.js.')),
        h('div', { class: 'row wrap' },
          h('a', { class: 'btn btn-sm', href: 'https://github.com/official-stockfish/Stockfish/tree/sf_10', target: '_blank', rel: 'noopener noreferrer' }, icon('external', { size: 16 }), 'Kildekode: Stockfish 10'),
          h('a', { class: 'btn btn-sm', href: 'https://github.com/niklasf/stockfish.js/tree/v10.0.2', target: '_blank', rel: 'noopener noreferrer' }, icon('external', { size: 16 }), 'Kildekode: stockfish.js 10.0.2'),
          h('a', { class: 'btn btn-sm', href: 'assets/engine/README-stockfish.js.md', target: '_blank', rel: 'noopener' }, icon('book', { size: 16 }), 'README'),
          h('a', { class: 'btn btn-sm', href: 'assets/engine/COPYING-GPL3.txt', target: '_blank', rel: 'noopener' }, icon('download', { size: 16 }), 'Licenstekst (txt)')),
        h('p', { class: 'small muted' }, 'Du må frit bruge, studere, dele og ændre Stockfish under betingelserne i GPL-3.0. Hvis du videredistribuerer motoren, skal du også give modtagerne adgang til kildekoden og licensen. Fungerer Stockfish ikke i din browser, bruger GrejsChess automatisk sin egen enklere motor (GrejsEngine).'),
        h('details', { class: 'more' }, h('summary', {}, 'Vis hele GNU General Public License v3'), gplBox)),

      h('section', { class: 'card section stack' },
        h('div', { class: 'row between wrap' }, h('h2', {}, 'PeerJS 1.5.5'), h('span', { class: 'chip' }, 'MIT')),
        h('p', {}, 'Bruges kun til "Spil mod en ven" til at oprette en direkte WebRTC-forbindelse mellem to browsere. Biblioteket hentes først, når du åbner et rum, fra jsDelivr med en fast version og integritetstjek (Subresource Integrity).'),
        h('p', { class: 'small mono faint' }, PEERJS_URL),
        h('p', { class: 'small' }, 'Copyright © 2015 Michelle Bu and Eric Zhang, http://peerjs.com. Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.'),
        h('a', { class: 'btn btn-sm', href: 'https://github.com/peers/peerjs', target: '_blank', rel: 'noopener noreferrer' }, icon('external', { size: 16 }), 'Kildekode: PeerJS')),

      h('section', { class: 'card section stack' },
        h('h2', {}, 'GrejsChess'),
        h('ul', { class: 'small' },
          h('li', {}, 'Regelmotor, GrejsEngine, brikker, bot-avatarer, lektioner og grafik er lavet til GrejsChess.'),
          h('li', {}, 'Opgaverne er genereret af GrejsChess\' eget værktøj ud fra partier, motoren har spillet mod sig selv – de er ikke kopieret fra andre sider.'),
          h('li', {}, 'Klassiske partier (fx Morphys "Operaparti" fra 1858) er historiske partier i det fri.'),
          h('li', {}, 'Åbningsnavne og ECO-koder er almindelig skakviden.')),
        h('p', { class: 'small faint' }, 'GrejsChess er et hobbyprojekt og har ingen tilknytning til andre skakplatforme.')));

    try {
      const res = await fetch('assets/engine/COPYING-GPL3.txt');
      if (!res.ok) throw new Error(String(res.status));
      gplBox.textContent = await res.text();
    } catch {
      gplBox.textContent = 'Licensteksten kunne ikke indlæses. Læs den på https://www.gnu.org/licenses/gpl-3.0.txt';
    }
    return null;
  },
};
