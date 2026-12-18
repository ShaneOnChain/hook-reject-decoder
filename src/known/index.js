// The Hooks this decoder knows. Anything not listed here still decodes, just without a name or notes.

import * as xahaudao from './xahaudao.js';

/** Projects with notes. Each is one file, with the same exports as xahaudao.js. */
const PROJECTS = [xahaudao];

const XAHAU = 'https://github.com/Xahau/xahaud/tree/dev/hook/genesis';
const EVERNODE = 'https://github.com/EvernodeXRPL/evernode-hook';

/**
 * Accounts that keep their job while their Hooks are replaced: the name of the Hook in each slot, and
 * where its code is. Evernode's: https://docs.evernode.org/en/latest/platform/hooks/overview.html
 */
const ACCOUNTS = {
  rHb9CJAWyB4rj91VRWn96DkukG4bwdtyTh: { slots: ['Xahau governance', 'Xahau reward'], repository: XAHAU },
  rBvKgF3jSZWdJcwSsmoJspoXLLDVLDp6jg: { slots: ['Evernode governor'], repository: EVERNODE },
  rmv53yu8Wid6kj6AC6NvmiwSXNxRa8vTH: { slots: ['Evernode registry'], repository: EVERNODE },
  rHktfGUbjqzU4GsYCMc1pDjdHXb5CJamto: { slots: ['Evernode heartbeat'], repository: EVERNODE },
  rsfTBRAbD2bYjVuXhJ2RReQXxR4K5birVW: { slots: ['Evernode reputation'], repository: EVERNODE },
  ...Object.fromEntries(PROJECTS.map(({ host, slots, repository }) => [host, { slots, repository }])),
};

/** By its hash when that build is known, else by the account and slot it sits in. */
export function nameOf({ HookHash, HookAccount, slot }) {
  const { slots = [] } = ACCOUNTS[HookAccount] ?? {};
  const name = PROJECTS.map(({ builds }) => builds[HookHash]).find(Boolean);
  return name ?? (slots.length === 1 ? slots[0] : slots[slot]) ?? null;
}

/** Where to read the code: the exact line when that is known, else the repository. */
export const sourceOf = (execution) =>
  PROJECTS.map((project) => project.sourceOf(execution)).find(Boolean) ??
  ACCOUNTS[execution.HookAccount]?.repository ??
  null;

/** The project this Hook belongs to: by itself, or else by the other Hooks on its account. */
export function projectOf(execution, executions) {
  if (!execution) return null;
  const neighbors = executions.filter(({ HookAccount }) => HookAccount === execution.HookAccount);
  return PROJECTS.find(({ recognizes }) => recognizes(execution)) ??
    PROJECTS.find(({ recognizes }) => neighbors.some(recognizes)) ??
    null;
}
