// XahauDAO: seven Hooks on one account. https://github.com/XahauDAO/xahau-dao
// Names, sizes and behaviour below come from the v0.1 sources and docs in that repository.

import { hexOf } from '../text.js';

export const repository = 'https://github.com/XahauDAO/xahau-dao';
const COMMIT = '07e5dc400798a9f1cc60aec25429014e722df0ca';

/** The live DAO account, and the job of the Hook in each slot. */
export const host = 'rUbLUsCWkqXQ2RzthuFMCYJtGAwwEE9aDU';
export const slots = [
  'dao_router',
  'dao_subscription',
  'dao_propose',
  'dao_vote',
  'dao_payout',
  'dao_refund',
  'dao_autoclaim',
];

/** HookHash to name, for the v0.1 build. */
export const builds = {
  '64DFE475B400164F2C8827BB42DAC360B93C905CD0034C2C69EA72F1549FBB96': 'dao_router',
  B226FA2F1F8DF6D9EAB0D6EED63537B1E10089402AC88D9D74B0C9EFD5CDD180: 'dao_subscription',
  '90B202B896F75E42E90532D923E7A3A494D88CF276A8EAA82272F6EA437FCA27': 'dao_propose',
  '077976031C80A8C913D58CE1B0D620623CF5FA5C7E11E293EE06E93C1EC82E0D': 'dao_vote',
  E6111FCEBE27DBC3ABF75EC32E228D00490B10A43CCF3463A6DE613C75C07FBF: 'dao_payout',
  '99206CD2FE140E8F2DEEC93B810D26750F6BA413411E979590E159DEBF2D0DA9': 'dao_refund',
  CE1CD28DF5DC938245FCB56517C748398645FEB5865F813A9721333305FE4C3A: 'dao_autoclaim',
};

/** Also goes by account and by what the router says, so a build newer than this file still gets its notes. */
export const recognizes = ({ HookHash, HookAccount, message }) =>
  HookHash in builds ||
  HookAccount === host ||
  /^Routed to (Subscription|Propose|Vote|Payout|Refund)$/.test(message ?? '');

/**
 * Every rejection in these Hooks returns the source line it came from, so it can be linked to.
 * Line 179 of dao_subscription.c says "#line 175", so from there on its numbers run 5 behind the file.
 */
export function sourceOf({ HookHash, code }) {
  const name = builds[HookHash];
  if (!name || !(code > 0)) return null;
  const line = name === 'dao_subscription' && code >= 175 ? code + 5 : code;
  return `${repository}/blob/${COMMIT}/hooks/src/${name}.c#L${line}`;
}

const YEAR = 31_536_000;
const TIME = { kind: 'seconds', bytes: 8, is: 'a length of time in seconds' };
const DROPS = { kind: 'drops', bytes: 8, is: 'an amount in drops' };
const PERCENT = { kind: 'percent', bytes: 1, is: 'a whole percentage' };
const NUMBER = { kind: 'number', bytes: 1, is: 'a whole number' };
const SWITCH = { kind: 'number', bytes: 1, range: [0, 1], is: '01 for yes or 00 for no' };
const ONLY_ONE = { kind: 'number', bytes: 1, range: [1, 1], is: '01, or leave it out' };
const ACCOUNT = { kind: 'account', bytes: 20, is: 'an AccountID' };

/** How to read each HookParameter, its size and range where the Hooks fix them, and what it is. */
export const parameters = {
  ACT: { kind: 'text', is: 'the name of the action' },
  TASK: { kind: 'text', is: 'the task, as text or a link, in 1 to 256 bytes' },
  PROOF: { kind: 'text', is: 'the proof, as text or a link, in 1 to 256 bytes' },
  URI: { kind: 'text', is: 'plain ASCII text of 1 to 233 characters without spaces, such as a web address, or 00 to clear it' },
  ID: { kind: 'number', bytes: 8, is: 'the proposal ID' },
  EHASH: { kind: 'hash', bytes: 32, is: 'the hash of the payment the DAO sent' },
  ACCS: { kind: 'list', is: '1 to 12 AccountIDs of 20 bytes each, one after another' },
  KEYS: { kind: 'list', is: '1 to 8 state keys of 32 bytes each, one after another' },
  ACC: ACCOUNT,
  DEST: ACCOUNT,
  TARGET: ACCOUNT,
  CANCEL: SWITCH,
  OPEN: SWITCH,
  RWD_HOLD: SWITCH,
  CHG: ONLY_ONE,
  NOURI: ONLY_ONE,
  YEAR: ONLY_ONE,
  DUR: { ...TIME, range: [1, YEAR] },
  CLAIM_WIN: { ...TIME, range: [1, YEAR] },
  MIN_DUR: { ...TIME, range: [10, YEAR] },
  MIN_CLW: { ...TIME, range: [10, YEAR] },
  GRACE: { ...TIME, range: [86_400, YEAR] },
  RWD_GAP: { ...TIME, range: [0, 3_600] },
  RWD_BUFFER: { ...TIME, range: [3_600, 604_800] },
  RWD_HOLDMAX: { ...TIME, range: [86_400, YEAR] },
  RWD_MINAGE: { ...TIME, range: [0, 2_592_000] },
  AMOUNT: DROPS,
  PRICE: DROPS,
  MIN_STAKE: { ...DROPS, range: [100_000, Infinity] },
  RWD_MIN: { ...DROPS, range: [1_000, 1_000_000_000] },
  THRESH: { ...PERCENT, range: [10, 100] },
  RWD_KEEP: { ...PERCENT, range: [5, 50] },
  RWD_BATCH: { ...NUMBER, range: [10, 50] },
  SLOT: { ...NUMBER, range: [0, 63] },
  MAX_SLOTS: { ...NUMBER, range: [1, 64] },
  MAX_PER_CREATOR: { ...NUMBER, range: [1, 64] },
};

const ACTIONS = [
  'CHECK', 'SUBMIT', 'VOTE', 'CANCEL', 'STRIKE', 'CLAIM', 'REFUND', 'REFALL', 'ESCROW', 'OWED', 'RECOVER',
  'PRUNE', 'UNLIST', 'KICK', 'URICLAIM', 'SET_SUB', 'SET_CFG', 'ISSUE', 'REVOKE', 'PAUSE', 'UNPAUSE',
  'WITHDRAW', 'ADMREF', 'SLOTFIX',
];

/** The action someone probably meant when ACT is nearly right: lower case, or with zero bytes after it. */
const nearestAction = ({ value }) => ACTIONS.find((name) => name === value('ACT').trim().toUpperCase());

const NOTHING = 'There is nothing to change in the transaction.';
const REPORT_IT = 'Nothing in the transaction caused this. Send its hash to the DAO admin.';
const PLAIN_XAH =
  'Send plain XAH: set Amount to a string of drops, such as "3600000" for 3.6 XAH, and leave out SendMax, DeliverMin and the tfPartialPayment flag.';

/** What each rejection means and what to change: [message, why, fix]. */
export const rejections = [
  // Getting in
  ['Active DAO subscription required',
    'Creating a proposal, funding one and submitting a claim all need an active subscription. This account has none, or it has run out.',
    'Pay the subscription price to the DAO account, then send this again. Voting, refunds and collecting a payout work without one.'],
  ['Unknown DAO action',
    (context) => {
      if (!context.sent('ACT')) return 'An Invoke needs an ACT parameter that names the action. This one has none.';
      return nearestAction(context)
        ? `ACT was sent as ${context.sent('ACT').value}. The name has to match exactly, in capitals and with no zero byte after it.`
        : `The DAO has no action called ${context.value('ACT')}.`;
    },
    (context) => {
      const meant = nearestAction(context);
      return meant
        ? `Send ACT as ${hexOf(new TextEncoder().encode(meant))}, which is ${meant}.`
        : 'Set ACT to the name of an action. The ones members use are SUBMIT, VOTE, CANCEL, STRIKE, CLAIM, REFUND and OWED.';
    }],
  ['Pass TOPUP alone, without TASK or ID',
    'TOPUP gives XAH to the DAO itself. TASK creates a proposal and ID funds one. One Payment can only do one of these.',
    'Keep the parameter for what you want to do and remove the others.'],
  ['Unsupported tx type',
    ({ report }) => `The DAO takes Payments and Invokes. This is a ${report.type}.`,
    'Send a Payment to subscribe, create, fund or top up. Send an Invoke for everything else.'],
  ['Payment is not addressed to the DAO',
    'The DAO account is not the destination of this Payment, so it can\'t count as a subscription, a stake or a top-up.',
    'Send the Payment straight to the DAO account.'],

  // The payment itself
  ['Native XAH only',
    ({ amount }) => `The Payment sent ${amount}, which is an issued token. The DAO takes plain XAH.`,
    PLAIN_XAH],
  ['Partial payments not accepted',
    'The Payment has the tfPartialPayment flag, so it could deliver less than its Amount. The DAO refuses all of these.',
    PLAIN_XAH],
  ['SendMax not accepted. Send plain XAH',
    'The Payment has a SendMax field, which only payments that involve a token can have. The DAO takes plain XAH.',
    PLAIN_XAH],
  ['DeliverMin not accepted',
    'The Payment has a DeliverMin field, which is only for partial payments. The DAO takes plain XAH.',
    PLAIN_XAH],
  ['Amount must be above zero',
    'The Payment sent no XAH.',
    'Send an amount above zero.'],
  ['Payment must match subscription price',
    ({ amount, find }) => {
      const empty = ['TASK', 'ID', 'TOPUP'].find((name) => find(name)?.bytes === 0);
      const missing = empty ? ` ${empty} was sent empty, which counts as not sending it.` : '';
      return `A Payment without TASK, ID or TOPUP buys a subscription.${missing} This one sent ${amount}, which is not the price.`;
    },
    'To subscribe, send exactly the current price, or exactly 10 times the price for a year. To create or fund a proposal, or to top up the DAO, add the parameter for it.'],
  ['Amount below DAO minimum stake',
    ({ amount }) => `The Payment sent ${amount}, which is less than the smallest stake. That is 1 XAH unless the admin has changed it.`,
    'Send more. With the default settings, creating a proposal takes at least 3.6 XAH and a first pledge at least 1.2 XAH. Part of that is a deposit for storage.'],
  ['Create needs DAO minimum stake plus a state deposit of 13 state entries',
    ({ amount }) => `The Payment sent ${amount}. A new proposal needs the smallest stake plus a deposit for the 13 records the DAO stores.`,
    'Send at least 3.6 XAH with the default settings: a 1 XAH stake and 13 deposits of 0.2 XAH. The deposit is not refunded.'],
  ['First stake needs DAO minimum stake plus a state deposit of 1 state entry',
    ({ amount }) => `The Payment sent ${amount}. A first pledge needs the smallest stake plus a deposit for the record the DAO stores.`,
    'Send at least 1.2 XAH with the default settings: a 1 XAH stake and a 0.2 XAH deposit. The deposit is not refunded.'],
  ['First stake needs DAO minimum stake plus a state deposit of 2 state entries',
    ({ amount }) => `The Payment sent ${amount}. The 13th and 25th funder open a new page of the funder list, so their first pledge pays for two records.`,
    'Send at least 1.4 XAH with the default settings: a 1 XAH stake and two deposits of 0.2 XAH. The deposits are not refunded.'],
  ['Amount overflow',
    'The amount is larger than the DAO can count.',
    'Send a smaller amount.'],

  // Creating a proposal
  ['Pass TASK or ID, not both',
    'TASK creates a new proposal and ID funds an existing one.',
    'Keep one of them and remove the other.'],
  ['New proposals are paused by the admin',
    'The admin has paused new proposals. Funding, voting, claims and refunds still work.',
    'Wait until the pause is lifted, then send this again.'],
  [/^You already have the maximum number of live proposals/,
    'Each creator can have 3 live proposals at once, unless the admin has changed that, and this account is at the limit. A finished proposal still counts until its refunds are paid and it is cleared away.',
    'Wait for one to finish. If one has, send REFALL with its ID, which pays back its funders and normally clears it away. If it still counts a minute later, send PRUNE with its ID.'],
  [/^All proposal slots are in use/,
    'The DAO holds 50 proposals at once, unless the admin has changed that, and every place is taken.',
    'Free the place of a finished proposal. If its funders are not paid back yet, send REFALL with its ID and wait a minute. Then send PRUNE with the ID and ACCS listing the accounts that claimed on it.'],
  [/^DUR is below the DAO minimum duration/,
    ({ value }) => `DUR asks for ${value('DUR')}, which is shorter than the DAO allows. The minimum is 1 hour unless the admin has changed it.`,
    'Send a longer DUR.'],
  [/^Claim window is below the DAO minimum/,
    ({ sent, value }) =>
      `${sent('CLAIM_WIN') ? `CLAIM_WIN gives the winner ${value('CLAIM_WIN')} to collect, which` : 'The default time to collect a payout'} is shorter than the DAO allows. The minimum is 1 day unless the admin has changed it.`,
    'Send a longer CLAIM_WIN, or leave it out to use the default.'],

  // Finding a proposal
  [/^Proposal not found$|^Proposal ID does not match the slot$/,
    ({ value }) => {
      const missing = `The DAO has no proposal with ID ${value('ID')}.`;
      return value('ACT') === 'REFUND'
        ? `${missing} It pays funders back by itself when a proposal ends and then clears the proposal away, so this stake has probably been settled already.`
        : `${missing} It may have finished and been cleared away.`;
    },
    ({ value }) =>
      value('ACT') === 'REFUND'
        ? 'Look for a payment from the DAO account in this account\'s history. If there is none, send an Invoke with ACT set to OWED, which collects XAH the DAO could not deliver. If that finds nothing either, check ID.'
        : 'Check ID. They don\'t count 1, 2, 3: the first four are 64, 129, 194 and 259. The number is in the proposal\'s link on xahaudao.com.'],
  ['Proposal is not open',
    'This proposal has already been won, cancelled or frozen for refunds, so it takes no more pledges, claims or votes.',
    'If your claim won, send CLAIM. If you funded it and didn\'t vote for the winner, your stake comes back by itself, or send REFUND.'],
  ['Proposal deadline has passed',
    'Pledges, claims and votes stop at the deadline.',
    `${NOTHING} If no claim won, every funder gets their stake back.`],

  // Funding
  ['Proposal is closed to outside funding',
    'The creator turned outside funding off (OPEN was 00), so only they can add XAH.',
    'Fund a different proposal.'],
  ['Funding closed once votes reach 10 percent of the proposal funding',
    'Voting has started. Once votes reach 10 percent of the pot nobody can add XAH, so the weights stay fixed while people vote.',
    `${NOTHING} Pledges have to come in before voting gets going.`],
  ['Claimants cannot fund this proposal',
    'This account has submitted a claim on this proposal, and an account can\'t both claim a pot and fund it.',
    `${NOTHING} An account does one or the other on each proposal.`],
  ['Voters cannot add stake after voting',
    'This account has voted with its full stake. Adding more would leave part of the stake outside the vote.',
    `${NOTHING} The earlier stake and vote still count.`],
  [/^This proposal already has 30 funders/,
    '30 funders is the most a proposal can have.',
    'Fund a different proposal. Only accounts that already fund this one can add more.'],

  // Claims
  ['Contributors cannot claim this proposal',
    'This account has a stake in this proposal, and funders can\'t claim their own pot. The creator always has a stake.',
    'The claim has to come from an account that has not funded this proposal.'],
  ['Cannot edit claim after votes exist',
    'This claim already has votes, so its proof is locked. Voters should get what they voted for.',
    `${NOTHING} The claim stands as it was.`],
  [/^Claim limit reached for this proposal/,
    'A proposal holds at most 32 claims.',
    'Ask the creator to remove a claim that has no votes (STRIKE), then send yours.'],
  ['Only the proposal creator can strike a claim',
    'STRIKE removes a claim that has no votes, and this account did not create the proposal.',
    'Send it from the account that created the proposal.'],
  ['Claim not found',
    ({ value }) => `${value('TARGET')} has no claim on this proposal.`,
    'Check TARGET and ID.'],
  ['Cannot strike a claim that already has votes',
    'Funders have voted for this claim, so it is up to the vote now.',
    NOTHING],

  // Votes
  ['Cannot vote for your own claim',
    'DEST is the account that sent the vote.',
    'Set DEST to the AccountID of another claimant.'],
  ['No claim found for candidate',
    ({ value }) => `${value('DEST')} has no claim on this proposal.`,
    'Set DEST to the AccountID of an account that has one, and check ID.'],
  ['No XAH stake on this proposal',
    'Only funders vote, and this account has no stake in this proposal.',
    'Fund the proposal first, if it still takes pledges.'],
  ['No earlier vote to change. Vote first',
    'CHG moves an earlier vote, and this account has not voted on this proposal.',
    'Leave CHG out to cast a first vote.'],
  ['You have already changed your vote on this proposal',
    'A vote can be moved once, and this account has done that.',
    `${NOTHING} The last vote stands.`],
  ['Already voting for this claimant',
    'The vote is already with this claimant.',
    'To move it, set DEST to a different claimant.'],
  ['Already voted for another claimant',
    'This account has already voted, for someone else.',
    'To move the vote, send this again with CHG set to 01. That works once per proposal.'],
  ['Already voted with full stake',
    'This account has already voted for this claimant with its whole stake.',
    `${NOTHING} The vote is counted.`],

  // Cancelling
  ['Proposal is not cancellable',
    'The proposal was created without the option to cancel (CANCEL was 00 or left out).',
    `${NOTHING} The proposal runs to its deadline, and funders are refunded if no claim wins.`],
  ['Only the proposal creator can cancel',
    'This account did not create the proposal.',
    'Send it from the account that created the proposal.'],
  ['Cannot cancel once votes reach 10 percent of the proposal funding',
    'Voting has started. Once votes reach 10 percent of the pot, the proposal can\'t be cancelled.',
    `${NOTHING} The vote decides it now.`],

  // Collecting a payout
  ['Proposal is not approved for payout',
    'CLAIM works after a claim has won and before it is paid. This proposal is still open, already paid, or ended without a payout.',
    'If voting is still open, wait until a claim reaches the threshold.'],
  ['Only the approved winner can claim',
    'Another account won this proposal.',
    'CLAIM has to come from the account whose claim won.'],
  ['Claim window expired. Proposal is refundable',
    'The winner had a limited time to collect, and it is over. Three payments refused by the winner\'s account also end it.',
    'The payout can\'t be collected any more. Funders get their stakes back by themselves, or with REFUND.'],
  ['Nothing left to claim',
    'No XAH is left in this proposal for the winner.',
    NOTHING],
  ['Account has DepositAuth set. Payout would fail',
    'The DAO pays with an ordinary Payment. The account to be paid has Deposit Authorization on, so it would refuse one.',
    'On that account, send an AccountSet with ClearFlag 9 (asfDepositAuth). Then send this again.'],
  ['Account has RequireDestTag set. Payout would fail',
    'The account to be paid only takes payments with a destination tag, and the DAO\'s payment has none.',
    'On that account, send an AccountSet with ClearFlag 1 (asfRequireDest). Then send this again.'],
  ['Account has hooks installed. Payout could fail',
    'The account to be paid has Hooks of its own, and one of them could refuse the DAO\'s payment.',
    ({ value }) =>
      value('ACT') === 'SUBMIT'
        ? 'Submit the claim from an account without Hooks, or remove the Hooks from this one first.'
        : 'Remove the Hooks from that account, then send this again.'],
  ['Could not load account',
    'The account to be paid does not exist on this ledger.',
    'Check the AccountID. A new account has to receive XAH before the DAO can pay it.'],
  ['Amount too small to cover emit fee',
    'The network fee for the DAO\'s payment would be more than the payment.',
    `${NOTHING} The amount is too small to send on its own.`],

  // Refunds and owed balances
  ['No refundable stake found',
    'This account has no stake in this proposal.',
    'Check ID, and check that this is the account that funded it.'],
  ['Your stake was already refunded',
    'The DAO has already paid this stake back. It refunds funders by itself when a proposal ends.',
    'Look for a payment from the DAO account in this account\'s history.'],
  ['Your stake was already settled when the proposal was claimed',
    'The winner has been paid. If this account voted for the winner, its stake was part of that. If not, the DAO has already sent it back.',
    NOTHING],
  ['Your stake was moved to the owed balance. Use OWED to withdraw it',
    'The DAO holds XAH for this account. It could not pay a stake back directly, or nobody collected it in time, so it set the XAH aside.',
    'Send an Invoke with ACT set to OWED and no other parameters.'],
  ['Your stake went to the winning claim',
    'This account voted for the winner, so its stake was part of the payout.',
    NOTHING],
  ['Your stake backs the approved claim',
    'This account voted for the winning claim, so its stake is held for the winner.',
    'If the winner doesn\'t collect before the claim window ends, the stake can be refunded then.'],
  ['Proposal is not refundable yet',
    'The proposal is still open, so stakes stay in the pot.',
    'Wait for the deadline. If no claim wins, or if you didn\'t vote for the winner, the stake comes back.'],
  ['This proposal is not finished or has no funder list. Nothing to refund',
    'REFALL pays back the funders of one finished proposal. This one is still running, already settled, or not there.',
    'Check ID. If the proposal is still open, wait until it ends.'],
  ['Nothing is owed to this account',
    'OWED collects XAH that the DAO has set aside for an account, and it holds none for this one.',
    'To get a stake back, send REFUND with the proposal\'s ID instead.'],
  ['Owed amount is below the emit fee',
    'The network fee for the payment would be more than the amount owed.',
    `${NOTHING} The amount stays on record for this account.`],
  ['Proposal is not finished yet',
    'ESCROW sets aside stakes that nobody collected, and this proposal is still running.',
    'Wait until it ends. After that, funders first have 30 days to collect, unless the admin has changed that.'],
  ['The grace period for this proposal has not ended',
    'Funders have 30 days to collect before anyone can move their stakes, unless the admin has changed that. On a paid proposal the days count from its deadline.',
    'Wait until the grace period ends. A funder can send REFUND at any time.'],
  ['This stake was already refunded',
    'That account has no stake left in the proposal. It was refunded, set aside for the account to collect with OWED, or paid to the winner it voted for.',
    NOTHING],
  ['None of the listed accounts hold a stake in this proposal',
    ({ value }) => `${value('ACC')} has no stake, claim or vote on this proposal.`,
    'Check ACC and ID.'],
  ['A payout is still in flight. Wait for it to settle or run RECOVER',
    'The DAO has sent a payment for this proposal and is waiting to learn whether it arrived.',
    'Try again in a minute. If it never settles, send RECOVER with EHASH set to that payment\'s hash.'],
  ['Pending emit not found',
    'The DAO is not waiting on a payment with this hash. It has probably settled.',
    'Check EHASH. It is the hash of the payment the DAO sent, not the hash of your own transaction.'],
  [/^Emit not expired yet$|^Emitted payment still in ledger$/,
    'The payment can still arrive. RECOVER only works once the ledger has dropped it.',
    'Try again in a minute.'],

  // The DAO's own money
  [/^DAO reserve too low|^DAO balance too low/,
    'The DAO account\'s spare XAH no longer covers this. Each record it stores locks up reserve, and pledged XAH is never used for that.',
    'Anyone can send the DAO account a Payment with the parameter TOPUP set to 01. Then send this again.'],

  // Subscriptions and their tokens
  ['Subscription sales are not set up',
    'The DAO has no subscription price or length yet.',
    'The DAO admin has to set them first, with SET_SUB.'],
  ['Subscription would go past the 2 year cap',
    'A subscription can run at most 2 years from today, and this one would go further.',
    'Renew later, or for a shorter time.'],
  ['Subscription price does not cover the URIToken cost. Contact the DAO admin',
    'A subscription comes with a token, and the price no longer covers the cost of sending it.',
    'Add the parameter NOURI set to 01 to subscribe without the token. Only the DAO admin can change the price.'],
  [/^This account is not eligible for a URIToken/,
    'A subscription comes with a token, delivered by Remit. This account refuses those: it has Deposit Authorization, a required destination tag, or incoming Remits turned off.',
    ({ message }) =>
      message.includes('NOURI')
        ? 'Add the parameter NOURI set to 01 to subscribe without the token. Or clear the flag with an AccountSet: ClearFlag 9 (asfDepositAuth), 1 (asfRequireDest) or 16 (asfDisallowIncomingRemit).'
        : 'Clear the flag with an AccountSet, then claim again: ClearFlag 9 (asfDepositAuth), 1 (asfRequireDest) or 16 (asfDisallowIncomingRemit).'],
  [/^A URIToken is due for this account/,
    'A token from an earlier purchase is still waiting to be delivered to this account.',
    'Send an Invoke with ACT set to URICLAIM first. Or add the parameter NOURI set to 01 to subscribe without a token.'],
  [/^URIToken fee for this account is above the limit/,
    'Delivering the subscription token to this account would cost more than the DAO pays. Hooks on the receiving account raise that cost.',
    ({ message }) =>
      message.includes('Payment')
        ? 'Add the parameter NOURI set to 01 to subscribe without the token, or subscribe from an account without Hooks.'
        : 'Remove the Hooks from this account, then claim again.'],
  ['No URIToken is due for this account',
    'URICLAIM delivers a subscription token that failed to arrive. None is waiting for this account.',
    `${NOTHING} If the token arrived, it is already in the account.`],
  ['Wait a little before claiming again',
    'The last delivery failed, so the next one has to wait: 100 ledgers at first, about 5 minutes, and twice as long after each failed try, up to 6,400 ledgers.',
    'Fix what stopped the delivery, usually an account flag or a Hook, and try again later.'],
  ['No URIToken base is set. Contact the DAO admin',
    'The DAO no longer has a web address for its subscription tokens, so it can\'t make this one.',
    'Only the DAO admin can set it, with SET_SUB and URI.'],

  // Looking after the DAO
  ['Account is not on the subscriber list',
    ({ value }) => `${value('ACC')} has no subscription record.`,
    'Check ACC. If it is right, there is nothing to remove.'],
  ['Subscription still active',
    'UNLIST removes subscribers whose time has run out. This subscription is still running.',
    NOTHING],
  ['Subscription is in its renewal grace period',
    'A subscriber has 3 days after the end to renew and keep their place, and that time is not over.',
    'Try again 3 days after the subscription ended.'],
  ['A rewards round is in progress. Try again when it ends',
    'Nobody can be taken off the subscriber list while rewards are being paid out.',
    'Try again when the round is over.'],
  ['Rewards schedule is running. Nothing to restart',
    'KICK restarts a rewards schedule that has stopped. This one is running.',
    NOTHING],
  ['Rewards schedule was restarted recently. Try again later',
    'KICK works at most once an hour.',
    'Wait an hour, then check whether the schedule still needs it.'],
  ['Pass ACC, ACCS or ID',
    'PRUNE needs to know what to clean up.',
    'Add ID for a finished proposal. Add ACC or ACCS as well to clean up single accounts on it.'],
  ['Pass ACC or ACCS, not both',
    'ACC names one account and ACCS names up to 12.',
    'Keep one of them and remove the other.'],
  ['Use UNLIST to remove an expired subscription',
    'PRUNE cleans up proposals. Without an ID it has nothing to work on.',
    'To remove an expired subscriber, set ACT to UNLIST and keep ACC.'],
  ['Proposal is still active',
    ({ sent }) =>
      `PRUNE only cleans up finished proposals. This one is still running, still holds XAH, or has a payment on its way.${sent('KEYS') ? ' With KEYS, it also has to be cleaned up with PRUNE and its ID first.' : ''}`,
    'If it has ended, send REFALL with its ID to pay back its funders, and try again a minute later. If not, wait until it ends.'],
  ['Nothing to prune',
    'Nothing is stored under what this PRUNE names.',
    'Check ACC, ACCS or KEYS. If they are right, there is nothing left to remove.'],
  ['This proposal slot still holds old keys. Prune the listed accounts first',
    'The proposal is closed, but records of some accounts are still stored with it.',
    'Send PRUNE with the ID and ACCS listing the accounts that funded, claimed or voted. Then send PRUNE with only the ID.'],

  // Admin actions
  ['Only the DAO admin can do this',
    ({ value }) => `${value('ACT')} is an admin action, and this account is not the DAO's admin.`,
    'Send it from the admin account.'],
  ['Only the DAO admin can delete raw keys',
    'PRUNE with KEYS is an admin action, and this account is not the DAO\'s admin.',
    'Leave KEYS out, or send it from the admin account.'],
  ['No admin account is set. Admin actions are disabled',
    'These Hooks were installed without an admin, so nobody can run admin actions.',
    `${NOTHING} An admin can only be set by the owner of the DAO account, by installing the Hooks again.`],
  ['DAO is already paused', 'New proposals are already blocked.', NOTHING],
  ['DAO is not paused', 'New proposals are already allowed.', NOTHING],
  ['An open proposal can only be refunded early while the DAO is paused',
    'ADMREF can end a proposal early, but only while the DAO is paused.',
    'Send PAUSE first, or wait for the proposal\'s deadline.'],
  ['Proposal is approved. The winner can claim until the claim window ends',
    'ADMREF can\'t take back a proposal that a claim has won while the winner can still collect.',
    'Wait until the claim window ends.'],
  ['No withdrawable surplus',
    'The DAO keeps back pledges, payments on their way, its own share of the rewards, its reserve, and a safety margin of twice that reserve. Nothing is left above that.',
    NOTHING],
  ['Only one withdraw is allowed every 30 days',
    'The last WITHDRAW was less than 30 days ago.',
    'Try again 30 days after it.'],
  ['Requested amount exceeds surplus',
    ({ value }) => `AMOUNT asks for ${value('AMOUNT')}, more than the DAO has to spare.`,
    'Send a smaller AMOUNT, or leave it out to take as much as the rules allow.'],
  ['Withdraw is limited to 20 percent of the free balance',
    ({ value }) => `AMOUNT asks for ${value('AMOUNT')}, more than 20 percent of the DAO's free balance. The share of the rewards that the DAO keeps does not count towards that balance.`,
    'Send a smaller AMOUNT, or leave it out to take as much as the rules allow.'],
  ['Surplus too small for emit fee',
    'The network fee for the payment would be more than the amount taken out.',
    ({ sent }) => (sent('AMOUNT') ? 'Send a larger AMOUNT, or leave it out to take as much as the rules allow.' : NOTHING)],
  ['Subscription duration not set',
    'ISSUE gives an account a subscription, and the DAO has not set how long one lasts.',
    'Send SET_SUB with DUR first.'],
  ['Pass PRICE, DUR or URI',
    'SET_SUB changes the subscription price, length or token address. None of them was sent.',
    'Add at least one of PRICE, DUR and URI.'],
  [/^Pass THRESH, CLAIM_WIN/,
    'SET_CFG changes the DAO\'s settings, and no setting was sent.',
    'Add at least one setting.'],
  ['PRICE must cover the account reserve, URIToken reserve and fee',
    'Each subscription sends a token, and the price has to pay for it: twice the account and object reserve, plus 0.01 XAH.',
    'Set PRICE to at least 2.41 XAH with today\'s reserves, or clear URI first to stop sending tokens.'],
  ['PRICE is too large for the annual price',
    'A year costs 10 times PRICE, and that no longer fits in the number the DAO uses.',
    'Send a smaller PRICE.'],
  ['Base URI must not end with a slash',
    ({ value }) => `URI is ${value('URI')}. The DAO adds the slash itself.`,
    'Remove the slash at the end.'],
  ['Default claim window cannot be below minimum claim window',
    'The default time to collect a payout (CLAIM_WIN) has to be at least the minimum (MIN_CLW).',
    'Raise CLAIM_WIN, lower MIN_CLW, or send both together.'],
  ['No subscription to revoke',
    ({ value }) => `${value('ACC')} has no subscription record.`,
    'Check ACC.'],
  ['SLOT does not match the proposal ID',
    ({ value }) => `SLOT says ${value('SLOT')}. The slot of a proposal is the remainder of its ID divided by 64, and ID says ${value('ID')}.`,
    'Set SLOT to match ID, or check ID.'],
  ['Slot is not in use', 'This slot is already free.', NOTHING],
  ['Slot namespace is not empty. Run PRUNE first',
    'SLOTFIX frees a slot that is empty but still marked as used. This one still holds records.',
    'Clean it up with PRUNE first.'],
  ['Slot is in use. Pass the proposal ID instead',
    'A proposal holds this slot, so its keys have to be named through the proposal.',
    'Send ID instead of SLOT.'],
  ['Pass ID or SLOT with KEYS',
    'KEYS lists raw records to delete, and the DAO needs to know which proposal or slot they belong to.',
    'Add ID, or SLOT for a slot that is free.'],
  ['Every key must start with the proposal ID',
    'At least one key in KEYS belongs to another proposal. The first 8 bytes of each key are the proposal ID.',
    'Check KEYS against ID.'],

  // Not the sender's doing
  [/install param|^Router misconfigured/,
    'The DAO\'s Hooks were installed with a wrong setting. Nothing in this transaction caused it.',
    'Only the owner of the DAO account can fix it, by installing the Hooks again with the right parameters.'],
  [/^Subscriber list|^Vote receipt|^Vote totals|record is incomplete$|is malformed/,
    'The DAO\'s own records don\'t agree with each other, so the Hook stopped instead of guessing.',
    REPORT_IT],
  ['Payout emit failed',
    'The ledger did not accept the payment the Hook tried to send.',
    `Send it again in a later ledger. If it keeps failing: ${REPORT_IT}`],
  [/^Could not |^AutoClaim: /,
    'The Hook could not read, save or send something it needs to, so it stopped and undid its work.',
    `Send it again in a later ledger. If it keeps failing: ${REPORT_IT}`],
];

/** Accepted results that need a word of explanation: [message, meaning]. */
export const results = [
  [/^Proposal created/, ({ code }) => `The new proposal has ID ${code}. Funding, voting and claiming all use that number.`],
  [/ emitted$|^Surplus withdrawn$/, 'The DAO sends the XAH in a separate payment, which lands a ledger or two later.'],
  [/^Vote (passed|changed)\. Winner can now claim$/, 'This vote took the claim over the line. The winner can now send CLAIM to collect.'],
  [/^Stake moved to the owed balance/, 'The DAO set this stake aside, because it could not pay it back directly or nobody collected it in time. The funder can collect it with OWED.'],
  [/^Payout failed 3 times/, 'The winner\'s account has refused the payment three times, so the claim is closed and the funders get their XAH back.'],
  [/^Payout failed/, 'The payment to the winner did not arrive: their account refused it, or it expired on the way. The claim is open again, so they can send CLAIM once more.'],
  [/^Refund failed/, 'The payment to the funder did not arrive: their account refused it, or it expired on the way. The stake is back in the proposal, less the network fee if it was refused.'],
];
