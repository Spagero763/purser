// Asks Purser's own service whether a budget would pay an address. The service answers only agents verified
// with Self, so it is asked twice: once unsigned, which it refuses, then signed with SELF_AGENT_KEY.
//   ADDRESS=0x… [PURSER=0x…] [SITE=https://…] npm run check
import { SelfAgent } from "@selfxyz/agent-sdk";
import { env, need } from "./env.js";

const site = env.SITE ?? "https://purser-sigma.vercel.app";
const url = `${site}/api/check?address=${need("ADDRESS")}${env.PURSER ? `&budget=${env.PURSER}` : ""}`;

const plain = await fetch(url);
console.log("unsigned", plain.status, JSON.stringify(await plain.json()));

const agent = new SelfAgent({ privateKey: need("SELF_AGENT_KEY"), network: "mainnet" });
const signed = await agent.fetch(url);
console.log("signed  ", signed.status, JSON.stringify(await signed.json(), null, 2));
