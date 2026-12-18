# Hook Reject Decoder

When a Xahau transaction fails with `tecHOOK_REJECTED`, the ledger records which Hooks ran and what they
said, in hex. This tool reads that for you. It names the Hook that rejected the transaction, shows its
message as text, says why it happened, and says what to change.

<a href="https://shaneonchain.github.io/hook-reject-decoder/?tx=260A1AE353272355FD18EFE159AE2C67584DF9182EC4369DBA6AEF66F113F898">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/screenshot-dark.png">
    <img src=".github/screenshot-light.png" width="860" alt="A decoded transaction. The headline says dao_propose rejected this transaction. Its message, DUR param is missing or is not 8 bytes, is marked in yellow. Below it: DUR was sent as 7 bytes, the Hook reads exactly 8, and the value to send instead.">
  </picture>
</a>

It works on Mainnet and Testnet, and finds the right one by itself. It knows all seven
[XahauDAO](https://github.com/XahauDAO/xahau-dao) Hooks and can explain every rejection they give. It
needs no wallet, no keys and no login.

## Use it

**In the browser:** <https://shaneonchain.github.io/hook-reject-decoder/>. Paste a hash or an explorer
link. Every decoded transaction has its own address to share, ending in `?tx=<hash>`.

**On the command line**, with Node 20 or newer:

```sh
npx github:ShaneOnChain/hook-reject-decoder <hash>
```

**In scripts and CI**, install it once and use `--json` for the whole report. With `--exit-code` it exits
with 1 when a Hook rejected the transaction. It always exits with 2 when there was nothing to decode.

```sh
npm install --global github:ShaneOnChain/hook-reject-decoder
hook-reject-decoder $HASH --json | jq -r '.message, .fix'
```

`--network mainnet` or `--network testnet` looks in one place only, and `--node <url>` asks your own node.
A transaction sent a moment ago is fine: the decoder waits for its ledger.

## Hashes to try

| Hash | What it shows |
|---|---|
| `260A1AE353272355FD18EFE159AE2C67584DF9182EC4369DBA6AEF66F113F898` | Testnet. `dao_propose` rejects a parameter of the wrong size |
| `7E8ED66927CB8C3B046286937FFDD0275BF3F240A06F9D036D81B912915CC295` | Testnet. `dao_vote` rejects an account it could not pay |
| `E14EA13957286E524859ABC35AC3815D8B7D6F95F8E485470C044B62165E410F` | Testnet. Accepted by the sender's Hook and two of the DAO's |
| `7ADFEB26572C99C00E8DC067EFB5DCDB8D3E2C28A52F9FF0532F03BA25A54DAF` | Mainnet. An Evernode Hook gives a line number instead of a reason |
| `13563CF30F0B7B20ADDD796E2631EF2BC06C8CE28148237C7359DA144668BDA2` | Mainnet. Eight runs on two accounts, all accepted |
| `200F326FF50AA099FF773B49C90A583A0F17FA30FD4EC77EAB9CD6182C434DF5` | Mainnet. Every Hook accepted, and the ledger refused it anyway |

The public Testnet node keeps about two months of history, so the Testnet hashes will stop working on the
command line. The web page has its own copies.

## How it decides

- **Who rejected it.** Only a *strong* run, before the transaction is applied, can reject. The first one
  that does not accept ends the chain, so there is never more than one. Weak runs and callbacks can roll
  back too, but that only undoes their own work, and the report says so.
- **Which message to read first.** For a rejection, that Hook's. Otherwise the last Hook that did the
  work, leaving out routers and housekeeping, such as the DAO's refund Hook that speaks after every Invoke.
- **Slots.** Metadata has a Hook's hash but not its slot. The slot comes from the account's Hook chain one
  ledger before the transaction, so later changes to the Hooks don't matter. If the same Hook sits in two
  slots and the ledger doesn't tell them apart, the slot is shown as `?`.
- **Return codes.** They are shown as on the ledger and in decimal. Negative ones are stored as the top bit
  plus the size, not as two's complement, and get their name from the Hook API.
- **Explanations** use what was really sent, like `DUR was sent as 7 bytes`. A message without notes is
  shown as it is, because the Hook's own words are better than a guess.

In the JSON, keys in capitals (`HookHash`, `HookReturnCode`, …) are copied from the metadata unchanged. All
other keys are the decoder's. [src/decode.js](src/decode.js) lists them.

## Add your Hook

Any Hook decodes without notes. To give yours names, reasons and fixes, copy
[src/known/xahaudao.js](src/known/xahaudao.js), fill in your own, and add it to `PROJECTS` in
[src/known/index.js](src/known/index.js). A note is one line: the message, why it happens, and what to change.

## Work on it

There are no dependencies and no build step. The browser and Node run the same files in `src`.

```sh
npm test                  # offline, against saved real transactions
npm run test:live         # asks the public nodes
python3 -m http.server    # serves the web page at localhost:8000
```

MIT license. The page is set in [IBM Plex](web/fonts/LICENSE.txt), under the SIL Open Font License.
