import { readFileSync } from "node:fs";
import { network } from "hardhat";

// Adresses écrites par Ignition lors du déploiement des contrats sur le nœud local.
const DEPLOYED_ADDRESSES = new URL(
  "../ignition/deployments/chain-31337/deployed_addresses.json",
  import.meta.url,
);
const addresses: Record<string, string> = JSON.parse(readFileSync(DEPLOYED_ADDRESSES, "utf8"));

const { ethers } = await network.create({ network: "localhost" });

const social = await ethers.getContractAt("Social", addresses["SocialModule#Social"]);
const [, alice, bob, carol] = await ethers.getSigners();

const authors = [
  { signer: alice, pseudo: "alice" },
  { signer: bob, pseudo: "bob" },
  { signer: carol, pseudo: "carol" },
];

for (const { signer, pseudo } of authors) {
  await (await social.connect(signer).register(pseudo)).wait();
}

const posts = [
  { signer: alice, content: "Hello Social ! #web3 #alyra" },
  { signer: bob, content: "Premier post sur la blockchain. #Web3" },
  { signer: carol, content: "Les événements, c'est moins cher que le storage." },
  { signer: alice, content: "Quelqu'un a testé #base Sepolia ?" },
  { signer: bob, content: "gm" },
  { signer: carol, content: "Un tweet avec un pseudo en minuscules." },
  { signer: alice, content: "Encore un test pour remplir le fil." },
  { signer: bob, content: "Les 10 derniers posts sont affichés, du plus récent au plus ancien." },
  { signer: carol, content: "Ceci est un post qui sera masqué. #web3" },
  { signer: alice, content: "Et un de plus." },
  { signer: bob, content: "Presque 12." },
  { signer: carol, content: "Dernier post de la série de test. #base" },
];

for (const { signer, content } of posts) {
  await (await social.connect(signer).createPost(content)).wait();
}

await (await social.connect(bob).likePost(0)).wait();
await (await social.connect(carol).likePost(0)).wait();
await (await social.connect(alice).dislikePost(1)).wait();
await (await social.connect(carol).hidePost(8)).wait();

// Retweets de posts plus anciens, pour qu'ils remontent en tête du fil.
const reposts = [
  { signer: bob, id: 0 },
  { signer: carol, id: 0 },
  { signer: carol, id: 3 },
  { signer: alice, id: 2 },
];

for (const { signer, id } of reposts) {
  await (await social.connect(signer).repostPost(id)).wait();
}

// Réponses (ids 12 et suivants, après les posts ci-dessus pour ne pas décaler leurs ids).
const replies = [
  { signer: bob, parentId: 0, content: "Bienvenue alice !" },
  { signer: carol, parentId: 0, content: "Hello ! On parle de #web3 ici ?" },
  { signer: alice, parentId: 3, content: "Oui, avec Alchemy ça marche bien." },
  { signer: bob, parentId: 5, content: "Réponse à un post qui sera masqué." },
];

for (const { signer, parentId, content } of replies) {
  await (await social.connect(signer).replyToPost(parentId, content)).wait();
}

// Assez de contenu pour tester « Voir plus » : 11 posts d'alice avec #pagination (fil, profil
// d'alice, page du hashtag) et 11 réponses de bob au post n°3 (12 réponses en tout).
const FILLER_COUNT = 11;
for (let index = 1; index <= FILLER_COUNT; index++) {
  await (await social.connect(alice).createPost(`Post de remplissage n°${index} #pagination`)).wait();
  await (await social.connect(bob).replyToPost(3, `Réponse de remplissage n°${index}`)).wait();
}

await (await social.connect(alice).likePost(12)).wait();
// Le parent masqué rend sa réponse (id 15) masquée elle aussi.
await (await social.connect(carol).hidePost(5)).wait();

// Mentions (ids 38 à 40) : @inconnu ne vise aucun compte, il n'émet donc pas d'événement.
const mentionPosts = [
  { signer: bob, parentId: null, content: "Salut @alice et @carol, bienvenue sur Social !" },
  { signer: carol, parentId: 0, content: "@alice bravo pour le lancement #alyra" },
  { signer: alice, parentId: null, content: "Quelqu'un connaît @inconnu ?" },
];

for (const { signer, parentId, content } of mentionPosts) {
  const tx =
    parentId === null
      ? await social.connect(signer).createPost(content)
      : await social.connect(signer).replyToPost(parentId, content);
  await tx.wait();
}

console.log(
  `Seeded ${authors.length} authors, ${posts.length + FILLER_COUNT + mentionPosts.filter((post) => post.parentId === null).length} posts, ${reposts.length} reposts and ${replies.length + FILLER_COUNT + mentionPosts.filter((post) => post.parentId !== null).length} replies`,
);

const parentIds = [...new Set(replies.map((reply) => reply.parentId))];
const repliesByParent = await Promise.all(parentIds.map((id) => social.getReplies(id, 0, 100)));
console.log(
  `Replies: ${parentIds.map((id, index) => `#${id} → [${repliesByParent[index].join(", ")}]`).join(", ")}`,
);

const mentionLogs = await Promise.all(
  authors.map(({ signer }) => social.queryFilter(social.filters.Mentioned(undefined, signer.address))),
);
console.log(
  `Mentions: ${authors.map(({ pseudo }, index) => `@${pseudo} → [${mentionLogs[index].map((log) => log.args.postId).join(", ")}]`).join(", ")}`,
);

const hashtags = await social.getHashtags(0, 100);
const hashtagCounts = await Promise.all(hashtags.map((name) => social.getHashtagPostsCount(name)));
console.log(
  `Hashtags: ${hashtags.map((name, index) => `#${name} (${hashtagCounts[index]} posts)`).join(", ")}`,
);

// Abonnements, seulement si la chaîne a été déployée avec ignition/modules/Local.ts. Bob ne suit
// personne : son onglet Abonnements montre le message d'accueil.
const followsAddress = addresses["LocalModule#Follows"];

if (!followsAddress) {
  console.log("Follows not deployed (deploy ignition/modules/Local.ts): follows seeding skipped");
} else {
  const follows = await ethers.getContractAt("Follows", followsAddress);
  const followPairs = [
    { signer: alice, followed: bob },
    { signer: carol, followed: alice },
    { signer: carol, followed: bob },
  ];
  for (const { signer, followed } of followPairs) {
    await (await follows.connect(signer).follow(followed.address)).wait();
  }
  const counts = await Promise.all(
    authors.map(({ signer }) =>
      Promise.all([follows.followersCount(signer.address), follows.followingCount(signer.address)]),
    ),
  );
  console.log(
    `Follows: ${authors.map(({ pseudo }, index) => `@${pseudo} ${counts[index][0]} followers / ${counts[index][1]} following`).join(", ")}`,
  );
}

// SOC, mises en avant et dons, seulement si la chaîne a été déployée avec ignition/modules/Local.ts.
const usdcAddress = addresses["LocalModule#MockUSDC"];
const tokenAddress = addresses["LocalModule#SocialToken"];
const boostsAddress = addresses["LocalModule#Boosts"];
const donationsAddress = addresses["LocalModule#Donations"];

if (!usdcAddress || !tokenAddress || !boostsAddress || !donationsAddress) {
  console.log("SOC contracts not deployed (deploy ignition/modules/Local.ts): SOC seeding skipped");
} else {
  const usdc = await ethers.getContractAt("MockUSDC", usdcAddress);
  const token = await ethers.getContractAt("SocialToken", tokenAddress);
  const boosts = await ethers.getContractAt("Boosts", boostsAddress);
  const donations = await ethers.getContractAt("Donations", donationsAddress);
  const usdcUnits = (amount: string) => ethers.parseUnits(amount, 6);

  // De l'USDC de test pour tout le monde ; carol garde le sien pour essayer d'acheter des SOC depuis le front.
  for (const { signer } of authors) {
    await (await usdc.mint(signer.address, usdcUnits("1000"))).wait();
  }

  const purchases = [
    { signer: alice, usdcAmount: usdcUnits("10") },
    { signer: bob, usdcAmount: usdcUnits("5") },
  ];
  for (const { signer, usdcAmount } of purchases) {
    await (await usdc.connect(signer).approve(tokenAddress, usdcAmount)).wait();
    await (await token.connect(signer).buy(usdcAmount)).wait();
  }

  // Bob met en avant le premier tweet d'alice : 100 SOC brûlés, 0,10 USDC d'excédent.
  const boostPrice = await boosts.boostPrice();
  await (await token.connect(bob).approve(boostsAddress, boostPrice)).wait();
  await (await boosts.connect(bob).boost(0)).wait();

  // Alice donne 100 SOC à carol : 5 brûlés (0,005 USDC d'excédent), carol en reçoit 95.
  const donation = ethers.parseUnits("100", 18);
  await (await token.connect(alice).approve(donationsAddress, donation)).wait();
  await (await donations.connect(alice).donate(carol.address, donation)).wait();

  const soc = (amount: bigint) => ethers.formatUnits(amount, 18);
  const usdcText = (amount: bigint) => ethers.formatUnits(amount, 6);
  for (const { signer, pseudo } of authors) {
    console.log(
      `${pseudo.padEnd(6)} ${usdcText(await usdc.balanceOf(signer.address))} USDC, ${soc(await token.balanceOf(signer.address))} SOC`,
    );
  }
  console.log(
    `Treasury: reserve ${usdcText(await token.reserve())} USDC, surplus ${usdcText(await token.surplus())} USDC`,
  );
  const active = await boosts.getActiveBoosts();
  console.log(`Boosted tweets: ${active.map((entry) => `#${entry.postId}`).join(", ")}`);
  console.log(`Donations: alice → carol ${soc(await donations.donated(alice.address, carol.address))} SOC (fee ${Number(await donations.donationFeeBps()) / 100} % burned)`);
}
