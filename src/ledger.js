// The only network code: two read-only questions to a public Xahau node.

export const NETWORKS = {
  mainnet: {
    label: 'Mainnet',
    node: 'https://xahau.network',
    explorer: 'https://xahauexplorer.com/en/tx/',
  },
  testnet: {
    label: 'Testnet',
    node: 'https://xahau-test.net',
    explorer: 'https://test.xahauexplorer.com/en/tx/',
  },
};

/** An error worth showing as it is. `code` is bad-hash, not-found, pending or unreachable. */
export class DecodeError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'DecodeError';
    this.code = code;
  }
}

async function ask(node, method, params) {
  // No content type on purpose. The Testnet node answers a plain POST from a browser, but refuses
  // the preflight request that application/json would add.
  const response = await fetch(node, {
    method: 'POST',
    body: JSON.stringify({ method, params: [{ ...params, api_version: 1 }] }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()).result;
}

/** Asks every network at once and takes the first that has the transaction. */
export async function findTransaction(hash, networks) {
  const missing = new Set();
  const attempts = Object.entries(networks).map(async ([name, { node }]) => {
    const tx = await ask(node, 'tx', { transaction: hash });
    if (tx.error === 'txnNotFound') missing.add(name);
    if (tx.error) throw new Error(tx.error);
    return { network: name, tx };
  });
  try {
    return await Promise.any(attempts);
  } catch {
    const labels = (names) => names.map((name) => networks[name].label).join(' and ');
    const without = Object.keys(networks).filter((name) => missing.has(name));
    const silent = Object.keys(networks).filter((name) => !missing.has(name));
    throw new DecodeError(without.length ? 'not-found' : 'unreachable', [
      without.length && `${labels(without)} ${without.length > 1 ? 'have' : 'has'} no transaction with this hash.`,
      silent.length && `${labels(silent)} did not answer. Check the connection, or try again in a moment.`,
    ].filter(Boolean).join(' '));
  }
}

/**
 * The Hooks installed on an account at a past ledger, in slot order, with null for an empty slot.
 * Returns null when the node can't say: the account has no Hooks, or that ledger is no longer kept.
 */
export async function findChain(network, account, ledger) {
  try {
    const { node: entry } = await ask(network.node, 'ledger_entry', { hook: { account }, ledger_index: ledger });
    return entry?.Hooks?.map(({ Hook }) => Hook.HookHash ?? null) ?? null;
  } catch {
    return null; // Slots are a courtesy. The rest of the report does not depend on them.
  }
}
