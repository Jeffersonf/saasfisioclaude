// Estado da aplicação: perfil ativo + banco simulado, persistido no navegador.
// Os dados são recriados quando muda o dia (tudo é relativo a "hoje").

import { seed, VERSION } from '../api/seed.js';
import { TODAY } from './format.js';

const KEY = 'arco.prototipo';
let state = { role: 'gestor', db: null, ui: {} };
const listeners = new Set();

export function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved?.role) state.role = saved.role;
    if (saved?.ui) state.ui = saved.ui;
    if (saved?.db?.meta?.seedDay === TODAY && saved.db.meta.version === VERSION) state.db = saved.db;
  } catch { /* armazenamento indisponível: segue em memória */ }
  if (!state.db) { state.db = seed(); save(); }
}

export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* sem persistência */ }
}

export const db = () => state.db;
export const role = () => state.role;
export const ui = () => state.ui;

export function setRole(r) { state.role = r; save(); emit('role'); }
export function setUi(patch, rerender = true) { Object.assign(state.ui, patch); save(); if (rerender) emit('ui'); }
export function commit() { save(); emit('data'); }
/** Grava sem redesenhar a tela (rascunhos salvos enquanto a pessoa digita). */
export function commitQuiet() { save(); }
export function reset() { state.db = seed(); state.ui = {}; save(); emit('data'); }

export function on(fn) { listeners.add(fn); return () => listeners.delete(fn); }
function emit(kind) { for (const fn of listeners) fn(kind); }
