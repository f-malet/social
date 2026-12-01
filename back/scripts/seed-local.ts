import { readFileSync } from "node:fs";
import { network } from "hardhat";

// Addresses written by Ignition when the contracts were deployed on the local node.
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
  { signer: alice, content: "Hello Social !" },
  { signer: bob, content: "Premier post sur la blockchain." },
  { signer: carol, content: "Les événements, c'est moins cher que le storage." },
  { signer: alice, content: "Quelqu'un a testé Sepolia ?" },
  { signer: bob, content: "gm" },
  { signer: carol, content: "Un tweet avec un pseudo en minuscules." },
  { signer: alice, content: "Encore un test pour remplir le fil." },
  { signer: bob, content: "Les 10 derniers posts sont affichés, du plus récent au plus ancien." },
  { signer: carol, content: "Ceci est un post qui sera masqué." },
  { signer: alice, content: "Et un de plus." },
  { signer: bob, content: "Presque 12." },
  { signer: carol, content: "Dernier post de la série de test." },
];

for (const { signer, content } of posts) {
  await (await social.connect(signer).createPost(content)).wait();
}

await (await social.connect(bob).likePost(0)).wait();
await (await social.connect(carol).likePost(0)).wait();
await (await social.connect(alice).dislikePost(1)).wait();
await (await social.connect(carol).hidePost(8)).wait();

// Reposts of older posts, so they come back to the top of the feed.
const reposts = [
  { signer: bob, id: 0 },
  { signer: carol, id: 0 },
  { signer: carol, id: 3 },
  { signer: alice, id: 2 },
];

for (const { signer, id } of reposts) {
  await (await social.connect(signer).repostPost(id)).wait();
}

console.log(
  `Seeded ${authors.length} authors, ${posts.length} posts and ${reposts.length} reposts`,
);

// SOC, boosts and donations, only when the chain was deployed with ignition/modules/Local.ts.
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

  // Test USDC for everyone; carol keeps hers to try buying SOC from the front.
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

  // Bob puts alice's first tweet forward: 100 SOC burned, 0.10 USDC of surplus.
  const boostPrice = await boosts.BOOST_PRICE();
  await (await token.connect(bob).approve(boostsAddress, boostPrice)).wait();
  await (await boosts.connect(bob).boost(0)).wait();

  // Alice gives 100 SOC to carol: 5 burned (0.005 USDC of surplus), carol gets 95.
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
  const active = await boosts.getActiveBoosts(3);
  console.log(`Boosted tweets: ${active.map((entry) => `#${entry.postId}`).join(", ")}`);
  console.log(`Donations: alice → carol ${soc(await donations.donated(alice.address, carol.address))} SOC (5 % burned)`);
}
