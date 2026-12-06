// Det igangværende parti (i hukommelsen), så man kan gå til andre sider og tilbage.
// Lokale partier og botpartier gemmes desuden i localStorage (overlever genindlæsning).

import { session } from '../storage.js';
import { GameController } from './game-session.js';

let active = null; // { ctrl, net }

export function getActive() {
  if (active) return active;
  const data = session.get();
  const ctrl = data ? GameController.fromSession(data) : null;
  if (ctrl && !ctrl.over) active = { ctrl, net: null, restored: true };
  return active;
}

export function setActive(ctrl, net = null) {
  if (active && active.ctrl !== ctrl) {
    active.ctrl.destroy();
    if (active.net && active.net !== net) active.net.leave?.();
  }
  active = { ctrl, net };
  return active;
}

export function clearActive() {
  if (active) {
    active.ctrl.destroy();
    active.net?.leave?.();
  }
  active = null;
  session.clear();
}

/** Er der et parti i gang (til forsidens "Fortsæt parti")? */
export function hasRunningGame() {
  const a = getActive();
  return !!(a && !a.ctrl.over);
}
