import { network } from "hardhat";

const address = process.env.SOCIAL_ADDRESS;

if (!address) {
  throw new Error("SOCIAL_ADDRESS is not defined");
}

const { ethers } = await network.create({ network: "localhost" });

const social = await ethers.getContractAt("Social", address);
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
  { signer: alice, content: "Hello Tweetchain !" },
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
