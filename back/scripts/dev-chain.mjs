// Starts a local Hardhat node, deploys Social, DM and Donations on it, and keeps the node running.
// Usage: npm run chain            (node + deploy)
//        npm run chain -- --seed  (node + deploy + scripts/seed-local.ts)
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";

const RPC_URL = "http://127.0.0.1:8545";
const DEPLOYED_ADDRESSES = new URL(
  "../ignition/deployments/chain-31337/deployed_addresses.json",
  import.meta.url,
);
const shouldSeed = process.argv.includes("--seed");

async function isNodeUp() {
  try {
    const response = await fetch(RPC_URL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_chainId", params: [] }),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function waitForNode() {
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await isNodeUp()) {
      return;
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
  }
  throw new Error(`The node did not answer on ${RPC_URL} after 30 s`);
}

// Answers "y" in case Ignition asks to confirm the deployment.
function runHardhat(args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn("npx", ["hardhat", ...args], {
      stdio: ["pipe", "inherit", "inherit"],
      env: { ...process.env, ...env },
    });
    child.stdin.end("y\n");
    child.on("exit", (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`hardhat ${args.join(" ")} exited with code ${code}`));
      }
    });
  });
}

if (await isNodeUp()) {
  console.error(`A node is already running on ${RPC_URL}. Stop it first.`);
  process.exit(1);
}

const node = spawn("npx", ["hardhat", "node"], { stdio: "inherit" });
node.on("exit", (code) => {
  process.exit(code ?? 0);
});

try {
  await waitForNode();
  await runHardhat([
    "ignition",
    "deploy",
    "ignition/modules/DM.ts",
    "--network",
    "localhost",
    "--reset",
  ]);
  // A second deployment, so that Donations comes after DM and their addresses stay fixed.
  // Ignition reuses the Social already deployed by the DM module.
  await runHardhat([
    "ignition",
    "deploy",
    "ignition/modules/Donations.ts",
    "--network",
    "localhost",
  ]);

  const addresses = JSON.parse(readFileSync(DEPLOYED_ADDRESSES, "utf8"));
  const socialAddress = addresses["SocialModule#Social"];

  if (shouldSeed) {
    await runHardhat(["run", "scripts/seed-local.ts"], { SOCIAL_ADDRESS: socialAddress });
  }

  console.log(`
Local chain ready (Ctrl+C to stop):
  Social      ${socialAddress}
  DM          ${addresses["DMModule#DM"]}
  Donations   ${addresses["DonationsModule#Donations"]}
These must match NEXT_PUBLIC_SOCIAL_ADDRESS, NEXT_PUBLIC_DM_ADDRESS and NEXT_PUBLIC_DONATIONS_ADDRESS in front/.env.local.
After a restart, clear the activity data in MetaMask (stale nonces).
`);
} catch (error) {
  console.error(error.message);
  node.kill();
  process.exit(1);
}
