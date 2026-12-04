# Purser

A budget your agent pays from that only pays verified people, and only so much each per day.

On 18 March 2025 two replies were slipped into aixbt's queue and the agent sent 55.5 ETH, about $100,000, to a brand-new address ([tx](https://basescan.org/tx/0xddf07a87ec863b45fc91ea519acc7b6c318a6fdd49968d9a17aba8a0e135ee2a)). Nothing in the payment asked who was on the other end. A per-address limit would not have helped, because addresses are free.

Purser asks who. The budget contract is the payer of every payment the agent makes. When a token moves money out of it, the token asks the budget whether the signature is valid, and the budget only says yes when:

1. the payment was signed by a key the owner listed,
2. a person verified with [Self](https://self.xyz) stands behind the payee, or the payee is a service the owner named,
3. that person has not used up today's payments from this budget.

All of a person's agents fold into one person, so registering more agents does not buy more payments.

Site: [purser-sigma.vercel.app](https://purser-sigma.vercel.app), with the live budget, its ledger and a form to open your own.

## Check it yourself

```sh
git clone https://github.com/Spagero763/purser && cd purser
forge test                     # 42 tests against a fork of Celo mainnet: real tokens, real Self registry, real agents
cd client && npm i && npm run evidence    # reads the payments below from Celo, no keys needed
```

CI runs the same tests against `forno.celo.org` with no secret, so a public endpoint serves the blocks they fork. Set `CELO_RPC` if forno rate-limits you. Each claim, and where it is shown:

| Claim | Test | On chain |
|---|---|---|
| The budget pays a person verified with Self | `test_paysVerifiedPayee_usdc` | [0x4a1c…c253](https://celoscan.io/tx/0x4a1c2a675a9d74aa8cead2a9f11dc46a693d4036935bc3eb73c94e9cceedc253) |
| It refuses an address with no person behind it | `test_refusesPayeeWithoutHuman` | |
| All of one person's agents share one daily allowance | `test_twoAgentsOfOnePersonShareTheCap` | |
| A proof that has gone stale stops payment | `test_refusesOnceTheProofGoesStale` | |
| A person vouched for by any provider other than Self's own is refused, even one Self approved | `test_refusesPersonVouchedForByAnotherProvider` | |
| If Self withdraws its provider, payments stop, though the registry still calls the agents verified | `test_refusesOnceSelfWithdrawsTheProvider` | |
| Purser's own agent, #248, is verified, and is the same person as #203 and #189 | `test_purserAgentIsOnePersonWithTheTestAgents` | [registry](https://celo.blockscout.com/address/0xaC3DF9ABf80d0F5c020C06B04Cced27763355944) |
| A seller that checks its buyer with Self Agent ID sold to it, and the budget checked that seller | `test_paysEachSellerUpToTheirOwnCap` | [0xa0b1…f668](https://celoscan.io/tx/0xa0b160c398dbef81ddd0b2670ae47e7a71ba0e85eee29065b752bb70e2b5f668), [0xd144…ba35](https://celoscan.io/tx/0xd1447c2fcbb871b67b0f203694ddbc9730d659bf420b8181330fa5510e03ba35), [0x9990…b88c](https://celoscan.io/tx/0x99909fa18530b36e0f94f7cc6d2e71d6b4169a228bf029d9f7a2c36e2f1eb88c) from the live budget |
| Purser's own service answers only agents verified with Self | `curl` below gets 401 | |

`npm run evidence` prints, for each payment, the token, the budget it left (`0x6a0A…` is the first, `0x45c5…` the live one), the address it reached and the Self agent that address belongs to:

```
first payment            success 0.01 of 0xceba93… from 0x6a0A6e… to 0x242C49… = owner of Self agent #203, person 21F0F6
PrimeSentinel audit      success 0.01 of 0xceba93… from 0x6a0A6e… to 0xFbA7EB… = owner of Self agent #241, person 2799FB
PrimeSentinel re-audit   success 0.01 of 0xceba93… from 0x6a0A6e… to 0xFbA7EB… = owner of Self agent #241, person 2799FB
live budget, audit       success 0.01 of 0xceba93… from 0x45c59a… to 0xFbA7EB… = owner of Self agent #241, person 2799FB
```

## The agents named here

| Self agent | Who | Where it appears |
|---|---|---|
| #248 | Purser's own agent. Key `0x65De…94D8`, owner [`0x78c5…6D5E`](https://celo.blockscout.com/address/0x78c5969D49eD8acfa110050fbf7fC31c61cF6D5E), which is also the key the budget lists and the owner of ERC-8004 #10221 | The buyer. `Identity.fork.t.sol`, `npm run whoami` |
| #203, #189 | Earlier agents of the same person as #248 | Payees in the fork tests and in the first live payment |
| #241 | PrimeSentinel, another person | Sold the two audits. `Identity.fork.t.sol`, `npm run evidence` |
| #231, #211 | Upswing and Bhav, two more people who sell to agents | `Identity.fork.t.sol` |
| #150, #190 | Two other people | Payees in `Purser.fork.t.sol` |
| #170 | Burned | Must be refused, in `Purser.fork.t.sol` |

ERC-8004 #10221 is a different registry: the agent's identity in the ERC-8004 identity registry.

## Self Agent ID on both sides

Self decides who gets served, who gets paid and how often.

| | Served | Paid, and how often |
|---|---|---|
| Who is checked | The agent asking | The person who would receive the money |
| Where | A server checks the request signature, then looks the agent up in the registry, as Self's docs describe | On chain, inside the token's call to the budget's `isValidSignature` |
| What a failure does | 401 | The transfer reverts |
| Purser's own code | [`web/app/api/check/route.ts`](web/app/api/check/route.ts) answers "would this budget pay that address today?" only to agents verified with Self, through `SelfAgentVerifier` with Self's provider required | `_human` in [`src/Purser.sol`](src/Purser.sol): the agent key or owner, `isVerifiedAgent`, `isProofFresh`, the provider is Self's own and still approved, then `getHumanNullifier`, which keys the daily count |
| Purser as the one checked | `selfSigned` in [`client/src/index.ts`](client/src/index.ts) signs as #248, so PrimeSentinel and Bhav, which check their buyers, serve it | |

Try the service:

```sh
curl -s "https://purser-sigma.vercel.app/api/check?address=0xFbA7EB524E93fA465b7580de0c98a0Caa5c38EFA"
# {"error":"Sign the request as an agent verified with Self Agent ID"}   (401)

cd client
npm run whoami                  # which Self agent SELF_AGENT_KEY is, whether Self still vouches for it
ADDRESS=0xFbA7… npm run check   # the same request unsigned (401), then signed as #248
URL=<seller endpoint> [METHOD=POST BODY=<json>] npm run buy    # how the audits above were bought
```

An agent signing with a key Self does not know gets `{"error":"Agent not verified on-chain"}`. Purser's agent is checked by the seller; the seller is checked by the budget. Neither side takes the other's word for it.

## On Celo mainnet

| | Transaction |
|---|---|
| Factory deployed | [0xcaa9…1b64](https://celoscan.io/tx/0xcaa986dafd3832b653350b0e02a93f32a4218e7f51e7aa63c0ecc567904a1b64) |
| Budget opened, key and rules set in the same call | [0x0ee1…8832](https://celoscan.io/tx/0x0ee1c530ee3b4c74cf891a280b009be5d8f97c25d3fdbb58a1bda049a9848832) |
| Topped up with 1.00 USDC | [0x1dc9…8253](https://celoscan.io/tx/0x1dc9d1208d2cfb58143fedd0f99abc90467248194c2e9d32e7919165aaa18253) |
| Paid 0.01 USDC to the owner of Self agent #203, settled by the Celo x402 facilitator | [0x4a1c…c253](https://celoscan.io/tx/0x4a1c2a675a9d74aa8cead2a9f11dc46a693d4036935bc3eb73c94e9cceedc253) |
| The agent registered its ERC-8004 identity, #10221, from its own key | [0xf090…e336](https://celoscan.io/tx/0xf090f3d5433d273e282b0861fd2a21928b8ea58de77d9516a47c6b201f88e336) |
| Bought a domain audit from PrimeSentinel for 0.01 USDC. The seller checked the agent's person (Self agent #248); the budget checked the seller's (#241). The audit found missing security headers on this site | [0xa0b1…f668](https://celoscan.io/tx/0xa0b160c398dbef81ddd0b2670ae47e7a71ba0e85eee29065b752bb70e2b5f668) |
| Bought the re-audit after the headers were added. It passed | [0xd144…ba35](https://celoscan.io/tx/0xd1447c2fcbb871b67b0f203694ddbc9730d659bf420b8181330fa5510e03ba35) |
| Deployed the current factory, whose budgets also check that Self's own provider vouched for the person | [0x3256…6fef](https://celoscan.io/tx/0x3256a2b1e9790035b18abc95f9a63001d65b90b33cb0822b98496218989a6fef) |
| Opened the live budget from it, same key and rules | [0x4dfd…6b32](https://celoscan.io/tx/0x4dfd9e62827ee22150b22f43d05516fd4319e3a41f60635206f11e37a8cd6b32) |
| Topped it up with 1.00 USDC | [0x16ad…bf43](https://celoscan.io/tx/0x16ad66e724f0890edff3f29c5de172304f15608ca9c0b003e572271c8520bf43) |
| The live budget's first payment: another PrimeSentinel audit, 0.01 USDC, after checking that Self's own provider vouched for the seller. Score 80, threshold 70 | [0x9990…b88c](https://celoscan.io/tx/0x99909fa18530b36e0f94f7cc6d2e71d6b4169a228bf029d9f7a2c36e2f1eb88c) |

| Contract | Address |
|---|---|
| `PurserFactory`, current | [`0x58E779587674DCe7724aF85b37eE50a9c88244c8`](https://celo.blockscout.com/address/0x58E779587674DCe7724aF85b37eE50a9c88244c8) |
| Live budget | [`0x45c59ac5a310BdfcC42164d2F8245644aFc3B01e`](https://celo.blockscout.com/address/0x45c59ac5a310BdfcC42164d2F8245644aFc3B01e) |
| `PurserFactory`, first, before the provider check | [`0xc8D4d845bA062B7cED2441A96DEDDEf420af2fB1`](https://celo.blockscout.com/address/0xc8D4d845bA062B7cED2441A96DEDDEf420af2fB1) |
| First budget, which made the payments above | [`0x6a0A6e618eCF41A323D72a740eB0f19654eCb0Bf`](https://celo.blockscout.com/address/0x6a0A6e618eCF41A323D72a740eB0f19654eCb0Bf) |
| Self agent registry (read only) | [`0xaC3DF9ABf80d0F5c020C06B04Cced27763355944`](https://celo.blockscout.com/address/0xaC3DF9ABf80d0F5c020C06B04Cced27763355944) |

All four are verified on Sourcify, exact match.

## How it works

USDC and USD₮ on Celo implement EIP-3009 `transferWithAuthorization`. When `from` is a contract, they call its ERC-1271 `isValidSignature` instead of recovering an EOA signature. The budget is that contract.

The signature the agent hands over is not a plain signature. It is `abi.encode(payment, agentSignature)`, where `payment` names the token, payee, amount, time window, Self agent id and slot. `isValidSignature` rebuilds the token's EIP-712 digest from those fields and compares it with the digest the token asked about, so a relayer cannot change the payee, the amount or the window without the check failing.

The daily count lives in the token's own nonce. For a person the nonce is `keccak256(abi.encode(day, personNullifier, slot))`, and slots run from 0 to the daily limit. A used nonce cannot be used twice, so the token enforces the count and the budget writes nothing during a payment. `isValidSignature` is a view.

There is no path that validates a bare digest, so the token's `permit` and `cancelAuthorization` can never be signed against a budget.

A refusal reverts the transfer itself. There is no approval step or second call for an agent to skip.

## Use it from an agent

```ts
import { wrapFetch } from "purser";

const pay = wrapFetch(fetch, {
  client,            // a viem public client on Celo
  purser: "0x…",     // your budget
  account: agentKey, // the key your agent signs with
});

const res = await pay("https://seller.example/api/answer");
```

When a seller answers 402, the wrapper finds the person behind the seller, picks today's next free slot, signs the payment and retries with the `payment-signature` header. If the budget would refuse, it throws a `PurserRefusal` with the reason before anything is signed. A seller can name its Self agent with `extra.selfAgentId`; without it the wrapper tries the pay-to address as an agent key, then as a listed service.

To pay a person directly, without a seller or a facilitator, the agent can send the transfer itself:

```ts
import { payDirect } from "purser";

const hash = await payDirect({
  client, wallet, account: agentKey,
  purser: "0x…",
  token: USDC,
  to: "0x…",          // a Self agent, or its owner
  agentId: 150,       // optional hint
  amount: 10_000n,    // 0.01 USDC
  tag: "your_code",   // optional ERC-8021 attribution code, appended to the calldata
});
```

The budget runs the same checks; the only difference is that the agent's key submits the transaction and pays the gas. `npm run pay` and `npm run register` (the agent's ERC-8004 identity) in `client/` read the key and code from `.env`.

## Open a budget

From the site, three wallet signatures: open, allow, fund. Or from Foundry:

```sh
SPENDER=0xYourAgentKey FEED=1000000 forge script script/Deploy.s.sol \
  --rpc-url https://forno.celo.org --account <keystore> --sender <owner> --broadcast
```

`UNIT`, `CEILING`, `FEED_PER_DAY`, `SLOTS` and `TOKEN` (USDC or USDT) set the rules. Pass `FACTORY` to reuse the deployed factory.

The owner can add or remove agent keys, name services and give them their own daily count, change the limits, pause, and withdraw. Top-ups are capped per day and by a ceiling, so a mistake or an automated top-up cannot put more in reach of the agent than the owner chose.

## Tests

```sh
forge test
```

The tests run on a fork of Celo mainnet with the real tokens, the real registry and real agents. Most run at block 83,898,000: #203 and #189 belong to one person, #150 and #190 to two others, #170 was burned. `Identity.fork.t.sol` runs at block 84,446,000, after Purser's own agent was registered and bought from PrimeSentinel. It reads #248 and the three sellers from the registry; lets PrimeSentinel's proof expire and checks the budget stops paying them, by name, on a day with unused slots; has Self's security role approve a second provider and checks a person vouched for by it is refused; and has the same role withdraw Self's provider and checks every payment stops.

38 fork tests and 4 invariants. The invariants hold over random sequences of good and bad payments, rogue keys and top-ups across several days:

- no person is paid past their day, in either token
- nothing reaches an address with no person behind it
- the balance is always what came in minus what was paid
- the balance never passes the ceiling

Set `CELO_RPC` if forno rate-limits you.

`client/` holds the TypeScript client. `npm run prove` signs a payment from the budget in `.env` and sends it to the facilitator's `/verify`; `SETTLE=1` settles it.

`web/` is the site, a Next.js app that reads everything from the chain.

## Limits

- Works with tokens that check ERC-1271 inside `transferWithAuthorization`. On Celo that is USDC and USD₮. Tokens without EIP-3009 cannot use it.
- Purser caps what one verified person can receive. It does not judge whether that person is selling something worth buying.
- A payee needs a Self agent with a fresh proof, or a place on the owner's service list. Payments to anyone else are refused, by design.
- The first budget, `0x6a0A…`, and its factory were deployed before the provider check, so they accept any provider the registry approves. Today that is only Self's own, so every payment above went to a person Self vouched for, as `npm run evidence` shows. Budgets opened from the current factory, like the live one, check the provider themselves.
- Days are UTC. A payment window must sit inside one day and is at most ten minutes.
- The contracts have not been audited. Keep budgets small.
