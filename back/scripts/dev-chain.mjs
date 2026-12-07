// Démarre un nœud Hardhat local, y déploie tous les contrats (ignition/modules/Local.ts),
// et garde le nœud ouvert.
// Usage : npm run chain            (nœud + déploiement)
//         npm run chain -- --seed  (nœud + déploiement + scripts/seed-local.ts)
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

// Répond "y" au cas où Ignition demande de confirmer le déploiement.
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
    "ignition/modules/Local.ts",
    "--network",
    "localhost",
    "--reset",
  ]);

  if (shouldSeed) {
    await runHardhat(["run", "scripts/seed-local.ts"]);
  }

  const addresses = JSON.parse(readFileSync(DEPLOYED_ADDRESSES, "utf8"));

  console.log(`
Local chain ready (Ctrl+C to stop):
  Social       ${addresses["SocialModule#Social"]}
  DM           ${addresses["DMModule#DM"]}
  Donations    ${addresses["LocalModule#Donations"]}
  MockUSDC     ${addresses["LocalModule#MockUSDC"]}
  SocialToken  ${addresses["LocalModule#SocialToken"]}
  Boosts       ${addresses["LocalModule#Boosts"]}
  Follows      ${addresses["LocalModule#Follows"]}
The front reads these addresses from src/config/deployments.ts (npm run sync-deployments).
After a restart, clear the activity data in MetaMask (stale nonces).
`);
} catch (error) {
  console.error(error.message);
  node.kill();
  process.exit(1);
}
