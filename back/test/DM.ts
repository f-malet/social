import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";

const { ethers, networkHelpers } = await network.create();

const ALICE_KEY = ethers.id("alice key");
const BOB_KEY = ethers.id("bob key");
const CIPHERTEXT = ethers.hexlify(ethers.randomBytes(64));

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const tweetchain = await ethers.deployContract("Tweetchain");
  const dm = await ethers.deployContract("DM", [await tweetchain.getAddress()]);
  return { tweetchain, dm, owner, alice, bob, carol };
}

async function authorsFixture() {
  const context = await deployFixture();
  await context.tweetchain.connect(context.alice).register("alice");
  await context.tweetchain.connect(context.bob).register("bob");
  return context;
}

async function keysFixture() {
  const context = await authorsFixture();
  await context.dm.connect(context.alice).setPubKey(ALICE_KEY);
  await context.dm.connect(context.bob).setPubKey(BOB_KEY);
  return context;
}

describe("DM", function () {
  describe("deployment", function () {
    it("Should store the Tweetchain address", async function () {
      const { tweetchain, dm } = await networkHelpers.loadFixture(deployFixture);

      expect(await dm.tweetchain()).to.equal(await tweetchain.getAddress());
    });

    it("Should start with no public key", async function () {
      const { dm, alice } = await networkHelpers.loadFixture(deployFixture);

      expect(await dm.pubKeys(alice.address)).to.equal(ethers.ZeroHash);
    });
  });

  describe("setPubKey", function () {
    describe("validations", function () {
      it("Should revert if the caller is not registered on Tweetchain", async function () {
        const { dm, carol } = await networkHelpers.loadFixture(authorsFixture);

        await expect(dm.connect(carol).setPubKey(ALICE_KEY))
          .to.be.revertedWithCustomError(dm, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert if the key is empty", async function () {
        const { dm, alice } = await networkHelpers.loadFixture(authorsFixture);

        await expect(dm.connect(alice).setPubKey(ethers.ZeroHash)).to.be.revertedWithCustomError(dm, "EmptyPubKey");
      });
    });

    describe("effects", function () {
      it("Should store the key of the caller", async function () {
        const { dm, alice } = await networkHelpers.loadFixture(authorsFixture);

        await dm.connect(alice).setPubKey(ALICE_KEY);

        expect(await dm.pubKeys(alice.address)).to.equal(ALICE_KEY);
      });

      it("Should replace an existing key", async function () {
        const { dm, alice } = await networkHelpers.loadFixture(keysFixture);

        await dm.connect(alice).setPubKey(BOB_KEY);

        expect(await dm.pubKeys(alice.address)).to.equal(BOB_KEY);
      });
    });

    describe("events", function () {
      it("Should emit PubKeySet", async function () {
        const { dm, alice } = await networkHelpers.loadFixture(authorsFixture);

        await expect(dm.connect(alice).setPubKey(ALICE_KEY))
          .to.emit(dm, "PubKeySet")
          .withArgs(alice.address, ALICE_KEY);
      });
    });
  });

  describe("send", function () {
    describe("validations", function () {
      it("Should revert if the sender has no public key", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(authorsFixture);
        await dm.connect(bob).setPubKey(BOB_KEY);

        await expect(dm.connect(alice).send(bob.address, CIPHERTEXT))
          .to.be.revertedWithCustomError(dm, "MissingPubKey")
          .withArgs(alice.address);
      });

      it("Should revert if the recipient has no public key", async function () {
        const { dm, alice, carol } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(carol.address, CIPHERTEXT))
          .to.be.revertedWithCustomError(dm, "MissingPubKey")
          .withArgs(carol.address);
      });

      it("Should revert if the message is empty", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(bob.address, "0x")).to.be.revertedWithCustomError(dm, "EmptyMessage");
      });

      it("Should revert if the message is too long", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(bob.address, ethers.randomBytes(4097)))
          .to.be.revertedWithCustomError(dm, "MessageTooLong")
          .withArgs(4097);
      });

      it("Should accept a message of exactly 4096 bytes", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(bob.address, ethers.randomBytes(4096))).to.emit(dm, "Message");
      });
    });

    describe("events", function () {
      it("Should emit Message with the sender, recipient and data", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(bob.address, CIPHERTEXT))
          .to.emit(dm, "Message")
          .withArgs(alice.address, bob.address, CIPHERTEXT, anyValue);
      });

      it("Should let a user message themselves", async function () {
        const { dm, alice } = await networkHelpers.loadFixture(keysFixture);

        await expect(dm.connect(alice).send(alice.address, CIPHERTEXT))
          .to.emit(dm, "Message")
          .withArgs(alice.address, alice.address, CIPHERTEXT, anyValue);
      });
    });

    describe("history", function () {
      it("Should let each side filter the conversation by sender and recipient", async function () {
        const { dm, alice, bob } = await networkHelpers.loadFixture(keysFixture);
        await dm.connect(alice).send(bob.address, CIPHERTEXT);
        await dm.connect(bob).send(alice.address, CIPHERTEXT);
        await dm.connect(alice).send(bob.address, CIPHERTEXT);

        const fromAlice = await dm.queryFilter(dm.filters.Message(alice.address, bob.address));
        const toAlice = await dm.queryFilter(dm.filters.Message(undefined, alice.address));

        expect(fromAlice).to.have.length(2);
        expect(toAlice).to.have.length(1);
      });
    });
  });
});
