import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";

// Lit les déploiements Ignition de chaque chaîne (back/ignition/deployments/chain-<id>/) et
// écrit src/config/deployments.ts : adresse et bloc de déploiement de chaque contrat.
// À relancer après chaque déploiement, puis commiter le fichier généré.

const DEPLOYMENTS_DIR = new URL("../../back/ignition/deployments/", import.meta.url);
const OUTPUT = new URL("../src/config/deployments.ts", import.meta.url);

// Nom du contrat dans Ignition (fin de l'id, après le « # ») => clé dans le front.
// Le préfixe du module n'a pas d'importance : LocalModule# en local, TokenModule# ailleurs.
const CONTRACTS = {
  Social: "social",
  DM: "dm",
  SocialToken: "socialToken",
  Boosts: "boosts",
  Donations: "donations",
  Follows: "follows",
  MockUSDC: "usdc",
};

function readJournal(chainDir) {
  return readFileSync(new URL("journal.jsonl", chainDir), "utf8")
    .split("\n")
    .filter((line) => line.trim() !== "")
    .map((line) => JSON.parse(line));
}

function contractName(futureId) {
  return futureId.split("#")[1];
}

function readChain(chainDir) {
  const addresses = JSON.parse(readFileSync(new URL("deployed_addresses.json", chainDir), "utf8"));
  const journal = readJournal(chainDir);
  const contracts = {};

  for (const [futureId, address] of Object.entries(addresses)) {
    const key = CONTRACTS[contractName(futureId)];
    if (!key) {
      continue;
    }
    // Le reçu de la transaction de déploiement donne le bloc.
    const confirmation = journal.find(
      (entry) => entry.futureId === futureId && entry.receipt?.blockNumber !== undefined,
    );
    contracts[key] = { address, block: confirmation?.receipt.blockNumber ?? 0 };
  }

  // Sur un vrai réseau, l'USDC n'est pas déployé par nous : c'est le premier argument
  // du constructeur de SocialToken (l'USDC de Circle).
  if (!contracts.usdc && contracts.socialToken) {
    const initialization = journal.find(
      (entry) =>
        entry.type === "DEPLOYMENT_EXECUTION_STATE_INITIALIZE" &&
        contractName(entry.futureId) === "SocialToken",
    );
    contracts.usdc = { address: initialization.constructorArgs[0], block: 0 };
  }

  return contracts;
}

const deployments = {};
if (existsSync(DEPLOYMENTS_DIR)) {
  for (const folder of readdirSync(DEPLOYMENTS_DIR)) {
    const match = folder.match(/^chain-(\d+)$/);
    if (!match) {
      continue;
    }
    const chainDir = new URL(`${folder}/`, DEPLOYMENTS_DIR);
    deployments[match[1]] = readChain(chainDir);
    console.log(
      `chain ${match[1]}: ${Object.keys(deployments[match[1]]).length} contracts synchronised`,
    );
  }
}

writeFileSync(
  OUTPUT,
  `// Généré par scripts/sync-deployments.mjs depuis back/ignition/deployments. Ne pas modifier.
export const deployments = ${JSON.stringify(deployments, null, 2)} as const;
`,
);
