import { readFileSync } from 'node:fs';
import { buildReport } from '../src/report.js';

export const example = (name) => JSON.parse(readFileSync(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));

export const hex = (text) => Buffer.from(text).toString('hex').toUpperCase();

export const ACCOUNT = 'rDL5cHB5Uo7o3VVfvAk5rJS3QucESwqXFK';

/** A made-up transaction, for the rare cases that are hard to find on a ledger. */
export function transaction({ result = 'tecHOOK_REJECTED', runs = [], parameters = {}, emissions = [], ...fields }) {
  return {
    hash: '0'.repeat(64),
    ledger_index: 100,
    date: 0,
    validated: true,
    TransactionType: 'Invoke',
    Account: ACCOUNT,
    HookParameters: Object.entries(parameters).map(([name, value]) => ({
      HookParameter: { HookParameterName: hex(name), HookParameterValue: value },
    })),
    ...fields,
    meta: {
      TransactionResult: result,
      HookExecutions: runs.map(({ message = '', ...run }, index) => ({
        HookExecution: {
          Flags: 1,
          HookAccount: ACCOUNT,
          HookEmitCount: 0,
          HookExecutionIndex: index,
          HookHash: 'A'.repeat(64),
          HookResult: 3,
          HookReturnCode: '1',
          HookReturnString: hex(message),
          ...run,
        },
      })),
      HookEmissions: emissions.map((EmittedTxnID) => ({ HookEmission: { EmittedTxnID } })),
    },
  };
}

export const report = (fields, chains) => buildReport({ network: 'testnet', tx: transaction(fields), chains });
