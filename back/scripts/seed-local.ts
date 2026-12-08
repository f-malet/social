import { readFileSync } from "node:fs";
import { network } from "hardhat";
import sodium from "libsodium-wrappers";
import type { ContractTransactionResponse, Signer } from "ethers";

// Données de démo pour la chaîne locale : 4 utilisateurs (alice, bob, carol, diane) avec leurs
// photos, des posts répartis avec hashtags et mentions, des réponses, des votes, des retweets,
// des abonnements, des SOC (achats, boosts, dons) et une conversation chiffrée.

// CID des photos de scripts/seed-avatars/, déposées sur IPFS (Pinata). Vide = pas de photo.
const AVATAR_CIDS: Record<string, string> = {
  alice: "bafkreifdxy6sfziiezlteukpub7pyl26sccu6ytgy7fhubar326bkrezki",
  bob: "bafkreihxosdwlxxyuoplv4xt2ehc67ycfdozj37fu3apzmazklnlerszg4",
  carol: "bafkreidmzbobabmas6bs42lx622qosoyxdfwed6llompqen437b2lthiii",
  diane: "bafkreidom7wpyle2wfrisivuqwmvkfr6oaqxbwdtd2qdi2mzmdrdz7jggu",
};

// Adresses écrites par Ignition lors du déploiement des contrats sur le nœud local.
const DEPLOYED_ADDRESSES = new URL(
  "../ignition/deployments/chain-31337/deployed_addresses.json",
  import.meta.url,
);
const addresses: Record<string, string> = JSON.parse(readFileSync(DEPLOYED_ADDRESSES, "utf8"));

const { ethers } = await network.create({ network: "localhost" });

const social = await ethers.getContractAt("Social", addresses["SocialModule#Social"]);
const dm = await ethers.getContractAt("DM", addresses["DMModule#DM"]);
const usdc = await ethers.getContractAt("MockUSDC", addresses["LocalModule#MockUSDC"]);
const token = await ethers.getContractAt("SocialToken", addresses["LocalModule#SocialToken"]);
const boosts = await ethers.getContractAt("Boosts", addresses["LocalModule#Boosts"]);
const donations = await ethers.getContractAt("Donations", addresses["LocalModule#Donations"]);
const follows = await ethers.getContractAt("Follows", addresses["LocalModule#Follows"]);

// Le compte n°0 a déployé les contrats : c'est l'owner. Il ne s'inscrit pas.
const [owner, alice, bob, carol, diane] = await ethers.getSigners();
const users = [
  { signer: alice, pseudo: "alice" },
  { signer: bob, pseudo: "bob" },
  { signer: carol, pseudo: "carol" },
  { signer: diane, pseudo: "diane" },
];

async function send(tx: Promise<ContractTransactionResponse>) {
  const receipt = await (await tx).wait();
  if (!receipt) {
    throw new Error("Transaction without receipt");
  }
  return receipt;
}

// Publie un post (ou une réponse si parentId est donné) et renvoie son id, lu dans PostCreated.
async function post(signer: Signer, content: string, parentId?: bigint) {
  const receipt = await send(
    parentId === undefined
      ? social.connect(signer).createPost(content)
      : social.connect(signer).replyToPost(parentId, content),
  );
  for (const log of receipt.logs) {
    const parsed = social.interface.parseLog(log);
    if (parsed?.name === "PostCreated") {
      return parsed.args.id as bigint;
    }
  }
  throw new Error(`No PostCreated event for "${content}"`);
}

// --- Inscriptions et photos ---
for (const { signer, pseudo } of users) {
  await send(social.connect(signer).register(pseudo));
  if (AVATAR_CIDS[pseudo]) {
    await send(social.connect(signer).setAvatar(AVATAR_CIDS[pseudo]));
  }
}

// L'owner nomme carol administratrice : elle pourra masquer les posts des autres.
await send(social.connect(owner).promoteAdmin(carol.address));

// --- Séries plus anciennes : plus de 10 posts par profil, pour tester « Voir plus » ---
const SERIES_COUNT = 5;
for (let index = 1; index <= SERIES_COUNT; index++) {
  await post(alice, `Astuce Solidity n°${index} : un test rouge d'abord, le code ensuite. #solidity`);
  await post(bob, `gm n°${index}, le café est on-chain aujourd'hui aussi. #gm`);
  await post(carol, `Checklist d'audit, point n°${index} : qui peut appeler cette fonction ? #securite`);
  await post(diane, `Journal de débutante, jour ${index} : j'ai appris un nouveau mot, « gas ». #debutant`);
}

// --- Le fil récent ---
const hello = await post(alice, "Hello Social ! Premier post 100 % on-chain. #web3 #alyra");
await post(bob, "gm à tous ☕ #gm #web3");
const cei = await post(carol, "Rappel du jour : checks-effects-interactions, toujours. #securite #solidity");
const firstWallet = await post(diane, "Première fois que j'utilise un wallet, soyez indulgents 😅 #debutant");
const baseSepolia = await post(alice, "Déployé sur #base Sepolia : les frais sont ridicules. #web3");
const apy = await post(bob, "Un rendement à 4000 % APY, c'est forcément sérieux, non ? #defi");
await post(carol, "@bob quand l'APY a 4 chiffres, c'est toi le rendement. #defi #securite");
const buyQuestion = await post(diane, "@alice comment on achète des SOC ? Je vois un bouton USDC… #debutant");
const memecoin = await post(bob, "Achetez mon memecoin $BOBHAT, ça va faire x1000 🚀🚀🚀");
const events = await post(carol, "Les événements coûtent bien moins cher que le storage. #gas #solidity");
await post(diane, "Je viens de suivre @alice @bob et @carol, c'est parti ! #web3");
const packing = await post(alice, "Packer ses structs dans un seul slot de 32 octets : 20 000 gas de moins par écriture. #gas #solidity");
await post(bob, "Qui vient au meetup #alyra jeudi ? #gm");
await post(carol, "Audit en cours, café n°4. #securite");
await post(diane, "J'ai compris ce qu'est un hash ! Petite victoire. #debutant");
const coverage = await post(alice, "Les tests passent à 100 % de couverture, je peux dormir. #solidity #alyra");
await post(bob, "Mon bob est plus décentralisé que ton serveur. #web3");
const moderation = await post(carol, "Un post masqué reste lisible on-chain : la modération cache, elle n'efface pas. #web3");
await post(diane, "On m'a parlé de @satoshi, il est inscrit ici ?");
await post(alice, "Pourquoi l'USDC sur #base ? Natif, émis par Circle, pas de pont. #defi");
const burn = await post(bob, "Brûler des SOC pour passer en tête du fil… je l'ai fait, aucun regret. #defi #base");
await post(carol, "@alice @diane pensez à révoquer vos approvals inutiles. #securite");
await post(diane, "Ma première transaction sur #base, j'ai tout vérifié deux fois. #debutant #web3");

// --- Réponses ---
await post(bob, "Bienvenue alice !", hello);
await post(carol, "Hello ! On parle de #web3 ici ?", hello);
await post(diane, "Trop bien 🎉", hello);
await post(alice, "@diane page Wallet : une signature (permit), une transaction, et tes SOC arrivent.", buyQuestion);
await post(diane, "Merci @alice, ça a marché !", buyQuestion);
await post(alice, "Bienvenue ! Garde ta phrase de récupération hors ligne. #securite", firstWallet);
await post(bob, "Et ne la donne à personne, même pas à moi 😇", firstWallet);
await post(carol, "@bob elle sera masquée, celle-là.", memecoin);

// Un débat de 12 réponses sous le post APY, pour tester « Voir plus » dans un fil de réponses.
const debate = [
  { signer: carol, content: "Source du rendement ?" },
  { signer: bob, content: "La confiance." },
  { signer: alice, content: "Ce n'est pas une source, ça." },
  { signer: diane, content: "C'est quoi un APY ? #debutant" },
  { signer: carol, content: "@diane le rendement sur un an, intérêts composés compris." },
  { signer: bob, content: "Voilà, @diane a compris, elle." },
  { signer: diane, content: "Non." },
  { signer: alice, content: "Le contrat est vérifié sur Basescan au moins ?" },
  { signer: bob, content: "Il est… en cours de vérification." },
  { signer: carol, content: "Donc non. #securite" },
  { signer: alice, content: "On en reparle au meetup #alyra." },
  { signer: bob, content: "D'accord, je retire le post de mon cœur. #defi" },
];
for (const { signer, content } of debate) {
  await post(signer, content, apy);
}

// --- Votes, retweets, modération ---
const likes = [
  { signer: bob, id: hello },
  { signer: carol, id: hello },
  { signer: diane, id: hello },
  { signer: alice, id: cei },
  { signer: diane, id: cei },
  { signer: alice, id: firstWallet },
  { signer: bob, id: packing },
  { signer: carol, id: packing },
  { signer: diane, id: coverage },
  { signer: alice, id: moderation },
  { signer: bob, id: events },
  { signer: alice, id: burn },
];
for (const { signer, id } of likes) {
  await send(social.connect(signer).likePost(id));
}
await send(social.connect(carol).dislikePost(apy));
await send(social.connect(alice).dislikePost(apy));

const reposts = [
  { signer: bob, id: packing },
  { signer: diane, id: cei },
  { signer: carol, id: hello },
  { signer: alice, id: moderation },
];
for (const { signer, id } of reposts) {
  await send(social.connect(signer).repostPost(id));
}

// carol, admin, masque le memecoin de bob.
await send(social.connect(carol).hidePost(memecoin));

// --- Abonnements ---
const followPairs = [
  { signer: alice, followed: bob },
  { signer: alice, followed: carol },
  { signer: alice, followed: diane },
  { signer: bob, followed: alice },
  { signer: carol, followed: alice },
  { signer: carol, followed: bob },
  { signer: diane, followed: alice },
  { signer: diane, followed: bob },
  { signer: diane, followed: carol },
];
for (const { signer, followed } of followPairs) {
  await send(follows.connect(signer).follow(followed.address));
}

// --- SOC : achats, mises en avant, dons ---
const usdcUnits = (amount: string) => ethers.parseUnits(amount, 6);
const socUnits = (amount: string) => ethers.parseUnits(amount, 18);

// 1000 USDC de test pour chacun ; diane n'achète rien, pour essayer l'achat depuis le front.
for (const { signer } of users) {
  await send(usdc.mint(signer.address, usdcUnits("1000")));
}
const purchases = [
  { signer: alice, usdcAmount: usdcUnits("2") },
  { signer: bob, usdcAmount: usdcUnits("1") },
  { signer: carol, usdcAmount: usdcUnits("1") },
];
for (const { signer, usdcAmount } of purchases) {
  await send(usdc.connect(signer).approve(await token.getAddress(), usdcAmount));
  await send(token.connect(signer).buy(usdcAmount));
}

// Deux mises en avant sur trois places : il en reste une à essayer depuis le front.
const boostPrice = await boosts.boostPrice();
for (const { signer, id } of [
  { signer: bob, id: burn },
  { signer: alice, id: packing },
]) {
  await send(token.connect(signer).approve(await boosts.getAddress(), boostPrice));
  await send(boosts.connect(signer).boost(id));
}

const gifts = [
  { signer: bob, to: alice, amount: socUnits("50") },
  { signer: carol, to: alice, amount: socUnits("30") },
  { signer: alice, to: carol, amount: socUnits("40") },
  { signer: alice, to: diane, amount: socUnits("100") },
];
for (const { signer, to, amount } of gifts) {
  await send(token.connect(signer).approve(await donations.getAddress(), amount));
  await send(donations.connect(signer).donate(to.address, amount));
}

// --- Messagerie chiffrée ---
// Copie exacte de KEY_DERIVATION_MESSAGE (front/src/lib/messagingRules.ts) : à garder identique,
// sinon les clés calculées ici ne seront pas celles du front.
const KEY_DERIVATION_MESSAGE = [
  "Social : déverrouiller ma messagerie privée (v1)",
  "",
  "Cette signature génère tes clés de chiffrement.",
  "Ne la signe que sur Social : elle donne accès à tes messages.",
].join("\n");

// Les clés viennent de la signature de KEY_DERIVATION_MESSAGE, comme dans le front : une
// signature Ethereum est déterministe, donc le même compte importé dans MetaMask retrouve les
// mêmes clés et peut lire la conversation. diane ne publie pas de clé (cas « pas de clé »).
await sodium.ready;

async function messagingKeys(signer: Signer) {
  const signature = await signer.signMessage(KEY_DERIVATION_MESSAGE);
  const seed = sodium.crypto_generichash(32, ethers.getBytes(signature), null);
  return sodium.crypto_box_seed_keypair(seed);
}

const keys = new Map<Signer, Awaited<ReturnType<typeof messagingKeys>>>();
for (const signer of [alice, bob, carol]) {
  const pair = await messagingKeys(signer);
  keys.set(signer, pair);
  await send(dm.connect(signer).setPubKey(ethers.hexlify(pair.publicKey)));
}

// Même format que le front : le nonce suivi du message chiffré par crypto_box.
async function sendMessage(from: Signer, to: Signer, text: string) {
  const nonce = sodium.randombytes_buf(sodium.crypto_box_NONCEBYTES);
  const ciphertext = sodium.crypto_box_easy(text, nonce, keys.get(to)!.publicKey, keys.get(from)!.privateKey);
  await send(dm.connect(from).send(await to.getAddress(), ethers.concat([nonce, ciphertext])));
}

const conversation = [
  { from: alice, to: bob, text: "Salut Bob, tu as vu la réponse de Carol sur ton APY ? 😄" },
  { from: bob, to: alice, text: "Oui… et mon memecoin a été masqué. Paix à son âme." },
  { from: alice, to: bob, text: "Tu veux que je relise ton contrat avant le meetup ?" },
  { from: bob, to: alice, text: "Avec plaisir ! Je te l'envoie ce soir." },
  { from: alice, to: bob, text: "Ok. Et cette fois : des tests 😉" },
  { from: bob, to: alice, text: "Promis. Couverture à 100 %, comme toi." },
  { from: carol, to: alice, text: "Pour info, j'ai masqué le post $BOBHAT. Rien de grave, mais on évite les arnaques." },
];
for (const { from, to, text } of conversation) {
  await sendMessage(from, to, text);
}

// --- Résumé ---
const nbPosts = (await social.queryFilter(social.filters.PostCreated())).length;
console.log(`Seeded ${users.length} users and ${nbPosts} posts (replies included), owner ${owner.address}`);

const hashtags = await social.getHashtags(0, 100);
const hashtagCounts = await Promise.all(hashtags.map((name) => social.getHashtagPostsCount(name)));
console.log(`Hashtags: ${hashtags.map((name, index) => `#${name} (${hashtagCounts[index]})`).join(", ")}`);

for (const { signer, pseudo } of users) {
  const mentions = await social.queryFilter(social.filters.Mentioned(undefined, signer.address));
  const [followers, following] = await Promise.all([
    follows.followersCount(signer.address),
    follows.followingCount(signer.address),
  ]);
  const soc = ethers.formatUnits(await token.balanceOf(signer.address), 18);
  const photo = AVATAR_CIDS[pseudo] ? "photo" : "no photo";
  console.log(
    `@${pseudo.padEnd(5)} ${mentions.length} mentions, ${followers} followers / ${following} following, ${soc} SOC, ${photo}`,
  );
}

const active = await boosts.getActiveBoosts();
console.log(`Boosted posts: ${active.map((entry) => `#${entry.postId}`).join(", ")}; hidden: #${memecoin}`);
console.log(`Encrypted messages: ${conversation.length} (alice ↔ bob, carol → alice); diane has no messaging key`);
