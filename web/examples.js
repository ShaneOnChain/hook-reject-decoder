// Real transactions, saved with their Hook chains. Ledger data never changes, so a saved copy is as
// good as a fresh one, and it keeps working after the Testnet node has dropped the original.

export const EXAMPLES = [
  {
    hash: '260A1AE353272355FD18EFE159AE2C67584DF9182EC4369DBA6AEF66F113F898',
    file: 'wrong-size',
    label: 'A parameter of the wrong size',
    where: 'XahauDAO, Testnet',
  },
  {
    hash: '7E8ED66927CB8C3B046286937FFDD0275BF3F240A06F9D036D81B912915CC295',
    file: 'account-flag',
    label: 'An account setting that blocks the payout',
    where: 'XahauDAO, Testnet',
  },
  {
    hash: 'E14EA13957286E524859ABC35AC3815D8B7D6F95F8E485470C044B62165E410F',
    file: 'accepted',
    label: 'Accepted by the sender\'s Hook and the DAO\'s',
    where: 'XahauDAO, Testnet',
  },
  {
    hash: '7ADFEB26572C99C00E8DC067EFB5DCDB8D3E2C28A52F9FF0532F03BA25A54DAF',
    file: 'mainnet-rejected',
    label: 'Rejected with a line number instead of a reason',
    where: 'Evernode, Mainnet',
  },
  {
    hash: '13563CF30F0B7B20ADDD796E2631EF2BC06C8CE28148237C7359DA144668BDA2',
    file: 'mainnet-long-chain',
    label: 'Eight runs, all accepted',
    where: 'Mainnet',
  },
  {
    hash: '200F326FF50AA099FF773B49C90A583A0F17FA30FD4EC77EAB9CD6182C434DF5',
    file: 'refused-by-ledger',
    label: 'Failed, but not because of a Hook',
    where: 'Evernode, Mainnet',
  },
];
