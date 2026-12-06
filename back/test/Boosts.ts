import { expect } from "chai";
import { network } from "hardhat";
import { signSocPermit } from "./helpers/permit.js";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;
const ONE_SOC = 10n ** 18n;
const BOOST_PRICE = 100n * ONE_SOC;
const BOOST_DURATION = 24n * 3600n;
const MIN_PRICE = 100n * ONE_SOC;
const MAX_PRICE = 5_000n * ONE_SOC;
const MIN_DURATION = 12n * 3600n;
const MAX_DURATION = 7n * 24n * 3600n;

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  const usdc = await ethers.deployContract("MockUSDC");
  const token = await ethers.deployContract("SocialToken", [await usdc.getAddress()]);
  const boosts = await ethers.deployContract("Boosts", [await token.getAddress(), await social.getAddress()]);
  return { social, usdc, token, boosts, owner, alice, bob, carol };
}

// Alice et bob sont inscrits, alice a publié le tweet 0, bob détient 11 000 SOC (11 USDC).
async function readyFixture() {
  const context = await deployFixture();
  const { social, usdc, token, alice, bob } = context;
  await social.connect(alice).register("alice");
  await social.connect(bob).register("bob");
  await social.connect(alice).createPost("hello");
  await usdc.mint(bob.address, 100n * ONE_USDC);
  await usdc.connect(bob).approve(await token.getAddress(), ethers.MaxUint256);
  await token.connect(bob).buy(11n * ONE_USDC);
  return context;
}

// Bob autorise aussi Boosts à brûler ses SOC, pour pouvoir appeler boost directement.
async function approvedFixture() {
  const context = await readyFixture();
  await context.token.connect(context.bob).approve(await context.boosts.getAddress(), ethers.MaxUint256);
  return context;
}

// Alice publie les tweets 1 à count (le tweet 0 existe déjà).
type Context = Awaited<ReturnType<typeof deployFixture>>;

async function createMorePosts(social: Context["social"], alice: Context["alice"], count: number) {
  for (let i = 1; i <= count; i++) {
    await social.connect(alice).createPost(`post ${i}`);
  }
}

async function latestTimestamp() {
  return BigInt(await networkHelpers.time.latest());
}

describe("Boosts", function () {
  describe("deployment", function () {
    it("Should store the token and Social addresses", async function () {
      const { social, token, boosts } = await networkHelpers.loadFixture(deployFixture);

      expect(await boosts.token()).to.equal(await token.getAddress());
      expect(await boosts.social()).to.equal(await social.getAddress());
    });

    it("Should cost 100 SOC for 24 hours and allow 3 tweets forward at a time", async function () {
      const { boosts } = await networkHelpers.loadFixture(deployFixture);

      expect(await boosts.boostPrice()).to.equal(BOOST_PRICE);
      expect(await boosts.boostDuration()).to.equal(BOOST_DURATION);
      expect(await boosts.MAX_ACTIVE_BOOSTS()).to.equal(3n);
    });

    it("Should make the deployer the owner", async function () {
      const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

      expect(await boosts.owner()).to.equal(owner.address);
    });

    it("Should bound the price between 100 and 5 000 SOC and the duration between 12 hours and 7 days", async function () {
      const { boosts } = await networkHelpers.loadFixture(deployFixture);

      expect(await boosts.MIN_BOOST_PRICE()).to.equal(MIN_PRICE);
      expect(await boosts.MAX_BOOST_PRICE()).to.equal(MAX_PRICE);
      expect(await boosts.MIN_BOOST_DURATION()).to.equal(MIN_DURATION);
      expect(await boosts.MAX_BOOST_DURATION()).to.equal(MAX_DURATION);
    });
  });

  describe("boost", function () {
    describe("checks", function () {
      it("Should revert when the caller is not registered on Social", async function () {
        const { boosts, carol } = await networkHelpers.loadFixture(approvedFixture);

        await expect(boosts.connect(carol).boost(0))
          .to.be.revertedWithCustomError(boosts, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert when the tweet does not exist", async function () {
        const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);

        await expect(boosts.connect(bob).boost(1))
          .to.be.revertedWithCustomError(boosts, "PostNotFound")
          .withArgs(1n);
      });

      it("Should revert when the tweet is hidden", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await social.connect(alice).hidePost(0);

        await expect(boosts.connect(bob).boost(0))
          .to.be.revertedWithCustomError(boosts, "CannotBoostHiddenPost")
          .withArgs(0n);
      });

      it("Should revert when the tweet is a reply under a hidden parent", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await social.connect(bob).replyToPost(0, "hi alice");
        await social.connect(alice).hidePost(0);

        await expect(boosts.connect(bob).boost(1))
          .to.be.revertedWithCustomError(boosts, "CannotBoostHiddenPost")
          .withArgs(1n);
      });

      it("Should revert with the earliest end when 3 tweets are already forward", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await createMorePosts(social, alice, 3);
        await boosts.connect(bob).boost(0);
        // Le tweet 0, prolongé, finit après les tweets 1 et 2 : la première place libre est celle du tweet 1.
        await boosts.connect(bob).boost(0);
        await boosts.connect(bob).boost(1);
        await boosts.connect(bob).boost(2);

        await expect(boosts.connect(bob).boost(3))
          .to.be.revertedWithCustomError(boosts, "BoostSlotsFull")
          .withArgs(await boosts.boostedUntil(1));
      });

      it("Should revert when Boosts is not allowed to burn the SOC", async function () {
        const { token, boosts, bob } = await networkHelpers.loadFixture(readyFixture);

        await expect(boosts.connect(bob).boost(0)).to.be.revertedWithCustomError(
          token,
          "ERC20InsufficientAllowance",
        );
      });

      it("Should revert when the caller holds less than 100 SOC", async function () {
        const { token, boosts, alice } = await networkHelpers.loadFixture(approvedFixture);
        await token.connect(alice).approve(await boosts.getAddress(), ethers.MaxUint256);

        await expect(boosts.connect(alice).boost(0)).to.be.revertedWithCustomError(
          token,
          "ERC20InsufficientBalance",
        );
      });
    });

    describe("effects", function () {
      it("Should put the tweet forward for 24 hours from now", async function () {
        const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);

        await boosts.connect(bob).boost(0);

        expect(await boosts.boostedUntil(0)).to.equal((await latestTimestamp()) + BOOST_DURATION);
      });

      it("Should extend a tweet that is still forward", async function () {
        const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
        await boosts.connect(bob).boost(0);
        const firstEnd = await boosts.boostedUntil(0);

        await boosts.connect(bob).boost(0);

        expect(await boosts.boostedUntil(0)).to.equal(firstEnd + BOOST_DURATION);
      });

      it("Should start again from now once the previous boost has expired", async function () {
        const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
        await boosts.connect(bob).boost(0);
        await networkHelpers.time.increase(BOOST_DURATION * 2n);

        await boosts.connect(bob).boost(0);

        expect(await boosts.boostedUntil(0)).to.equal((await latestTimestamp()) + BOOST_DURATION);
      });

      it("Should still extend a tweet that is forward when the 3 places are taken", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await createMorePosts(social, alice, 2);
        for (let id = 0; id <= 2; id++) {
          await boosts.connect(bob).boost(id);
        }
        const firstEnd = await boosts.boostedUntil(1);

        await boosts.connect(bob).boost(1);

        expect(await boosts.boostedUntil(1)).to.equal(firstEnd + BOOST_DURATION);
      });

      it("Should take the place of an expired boost", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await createMorePosts(social, alice, 3);
        for (let id = 0; id <= 2; id++) {
          await boosts.connect(bob).boost(id);
        }
        await networkHelpers.time.increase(BOOST_DURATION);

        await boosts.connect(bob).boost(3);

        expect(await boosts.boostedUntil(3)).to.equal((await latestTimestamp()) + BOOST_DURATION);
      });

      it("Should take the place of a tweet hidden after its boost", async function () {
        const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await createMorePosts(social, alice, 3);
        for (let id = 0; id <= 2; id++) {
          await boosts.connect(bob).boost(id);
        }
        await social.connect(alice).hidePost(1);

        await boosts.connect(bob).boost(3);

        expect(await boosts.boostedUntil(3)).to.equal((await latestTimestamp()) + BOOST_DURATION);
      });

      it("Should emit PostBoosted with the tweet, the booster and the end", async function () {
        const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);

        const tx = await boosts.connect(bob).boost(0);

        await expect(tx)
          .to.emit(boosts, "PostBoosted")
          .withArgs(0n, bob.address, (await latestTimestamp()) + BOOST_DURATION);
      });

      it("Should let authors boost their own tweet", async function () {
        const { token, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await token.connect(bob).transfer(alice.address, BOOST_PRICE);
        await token.connect(alice).approve(await boosts.getAddress(), BOOST_PRICE);

        await boosts.connect(alice).boost(0);

        expect(await boosts.boostedUntil(0)).to.be.greaterThan(0n);
      });
    });

    describe("interactions", function () {
      it("Should burn 100 SOC from the booster", async function () {
        const { token, boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
        const supplyBefore = await token.totalSupply();

        await expect(boosts.connect(bob).boost(0)).to.changeTokenBalance(ethers, token, bob, -BOOST_PRICE);
        expect(await token.totalSupply()).to.equal(supplyBefore - BOOST_PRICE);
      });

      it("Should turn the 0.10 USDC backing the burned SOC into treasury surplus", async function () {
        const { token, boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
        const reserveBefore = await token.reserve();

        await boosts.connect(bob).boost(0);

        expect(await token.surplus()).to.equal(ONE_USDC / 10n);
        expect(await token.reserve()).to.equal(reserveBefore - ONE_USDC / 10n);
      });

      it("Should give nothing to the author of the tweet", async function () {
        const { token, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await expect(boosts.connect(bob).boost(0)).to.changeTokenBalance(ethers, token, alice, 0n);
      });
    });
  });

  describe("boostWithPermit", function () {
    it("Should boost without any prior approve", async function () {
      const { token, boosts, bob } = await networkHelpers.loadFixture(readyFixture);
      const deadline = (await latestTimestamp()) + 3600n;
      const signature = await signSocPermit(token, bob, await boosts.getAddress(), BOOST_PRICE, deadline);

      await boosts.connect(bob).boostWithPermit(0, deadline, signature.v, signature.r, signature.s);

      expect(await token.balanceOf(bob.address)).to.equal(11_000n * ONE_SOC - BOOST_PRICE);
      expect(await boosts.boostedUntil(0)).to.be.greaterThan(0n);
    });

    it("Should still boost when someone already used the signature (front-running)", async function () {
      const { token, boosts, alice, bob } = await networkHelpers.loadFixture(readyFixture);
      const boostsAddress = await boosts.getAddress();
      const deadline = (await latestTimestamp()) + 3600n;
      const signature = await signSocPermit(token, bob, boostsAddress, BOOST_PRICE, deadline);
      await token
        .connect(alice)
        .permit(bob.address, boostsAddress, BOOST_PRICE, deadline, signature.v, signature.r, signature.s);

      await boosts.connect(bob).boostWithPermit(0, deadline, signature.v, signature.r, signature.s);

      expect(await boosts.boostedUntil(0)).to.be.greaterThan(0n);
    });

    it("Should revert when the signature is invalid and nothing is approved", async function () {
      const { token, boosts, bob } = await networkHelpers.loadFixture(readyFixture);
      const deadline = (await latestTimestamp()) + 3600n;
      // Signé pour 1 SOC seulement : le permit échoue et il n'y a pas d'autorisation pour 100 SOC.
      const signature = await signSocPermit(token, bob, await boosts.getAddress(), ONE_SOC, deadline);

      await expect(
        boosts.connect(bob).boostWithPermit(0, deadline, signature.v, signature.r, signature.s),
      ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    });
  });

  describe("getActiveBoosts", function () {
    it("Should return nothing before any boost", async function () {
      const { boosts } = await networkHelpers.loadFixture(approvedFixture);

      expect(await boosts.getActiveBoosts()).to.deep.equal([]);
    });

    it("Should return the boosted tweets, the latest end first", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 2);
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(1);
      await boosts.connect(bob).boost(2);
      // Prolongé, le tweet 0 finit maintenant le plus tard.
      await boosts.connect(bob).boost(0);

      const active = await boosts.getActiveBoosts();

      expect(active.map((entry) => entry.postId)).to.deep.equal([0n, 2n, 1n]);
      expect(active[0].until).to.equal(await boosts.boostedUntil(0));
    });

    it("Should leave out expired boosts", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 1);
      await boosts.connect(bob).boost(0);
      await networkHelpers.time.increase(BOOST_DURATION);
      await boosts.connect(bob).boost(1);

      const active = await boosts.getActiveBoosts();

      expect(active.map((entry) => entry.postId)).to.deep.equal([1n]);
    });

    it("Should list an extended tweet once, with its latest end", async function () {
      const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(0);

      const active = await boosts.getActiveBoosts();

      expect(active.length).to.equal(1);
      expect(active[0].until).to.equal(await boosts.boostedUntil(0));
    });

    it("Should leave out a tweet hidden after its boost", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 1);
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(1);
      await social.connect(alice).hidePost(0);

      const active = await boosts.getActiveBoosts();

      expect(active.map((entry) => entry.postId)).to.deep.equal([1n]);
    });
  });

  describe("nextFreeSlotAt", function () {
    it("Should return 0 while a place is free", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 1);
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(1);

      expect(await boosts.nextFreeSlotAt()).to.equal(0n);
    });

    it("Should return the earliest end when the 3 places are taken", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 2);
      for (let id = 0; id <= 2; id++) {
        await boosts.connect(bob).boost(id);
      }

      expect(await boosts.nextFreeSlotAt()).to.equal(await boosts.boostedUntil(0));
    });

    it("Should return 0 again once a boost has expired", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await createMorePosts(social, alice, 2);
      for (let id = 0; id <= 2; id++) {
        await boosts.connect(bob).boost(id);
      }
      await networkHelpers.time.increase(BOOST_DURATION);

      expect(await boosts.nextFreeSlotAt()).to.equal(0n);
    });
  });

  describe("setBoostPrice", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { boosts, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(alice).setBoostPrice(MAX_PRICE))
          .to.be.revertedWithCustomError(boosts, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the price is below 100 SOC", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostPrice(MIN_PRICE - 1n))
          .to.be.revertedWithCustomError(boosts, "BoostPriceOutOfRange")
          .withArgs(MIN_PRICE - 1n, MIN_PRICE, MAX_PRICE);
      });

      it("Should revert when the price is above 5 000 SOC", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostPrice(MAX_PRICE + 1n))
          .to.be.revertedWithCustomError(boosts, "BoostPriceOutOfRange")
          .withArgs(MAX_PRICE + 1n, MIN_PRICE, MAX_PRICE);
      });

      it("Should accept 100 SOC and 5 000 SOC", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await boosts.connect(owner).setBoostPrice(MAX_PRICE);
        expect(await boosts.boostPrice()).to.equal(MAX_PRICE);
        await boosts.connect(owner).setBoostPrice(MIN_PRICE);
        expect(await boosts.boostPrice()).to.equal(MIN_PRICE);
      });
    });

    describe("effects", function () {
      it("Should emit BoostPriceChanged with the old and the new price", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostPrice(500n * ONE_SOC))
          .to.emit(boosts, "BoostPriceChanged")
          .withArgs(BOOST_PRICE, 500n * ONE_SOC);
      });

      it("Should burn the new price on the next boosts", async function () {
        const { token, boosts, owner, bob } = await networkHelpers.loadFixture(approvedFixture);
        await boosts.connect(owner).setBoostPrice(500n * ONE_SOC);

        await expect(boosts.connect(bob).boost(0)).to.changeTokenBalance(ethers, token, bob, -500n * ONE_SOC);
      });

      it("Should revert a permit signed for the old price after a price rise", async function () {
        const { token, boosts, owner, bob } = await networkHelpers.loadFixture(readyFixture);
        const deadline = (await latestTimestamp()) + 3600n;
        const signature = await signSocPermit(token, bob, await boosts.getAddress(), BOOST_PRICE, deadline);
        await boosts.connect(owner).setBoostPrice(500n * ONE_SOC);

        await expect(
          boosts.connect(bob).boostWithPermit(0, deadline, signature.v, signature.r, signature.s),
        ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
        expect(await token.balanceOf(bob.address)).to.equal(11_000n * ONE_SOC);
      });
    });
  });

  describe("setBoostDuration", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { boosts, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(alice).setBoostDuration(MAX_DURATION))
          .to.be.revertedWithCustomError(boosts, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the duration is below 12 hours", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostDuration(MIN_DURATION - 1n))
          .to.be.revertedWithCustomError(boosts, "BoostDurationOutOfRange")
          .withArgs(MIN_DURATION - 1n, MIN_DURATION, MAX_DURATION);
      });

      it("Should revert when the duration is above 7 days", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostDuration(MAX_DURATION + 1n))
          .to.be.revertedWithCustomError(boosts, "BoostDurationOutOfRange")
          .withArgs(MAX_DURATION + 1n, MIN_DURATION, MAX_DURATION);
      });

      it("Should accept 12 hours and 7 days", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await boosts.connect(owner).setBoostDuration(MAX_DURATION);
        expect(await boosts.boostDuration()).to.equal(MAX_DURATION);
        await boosts.connect(owner).setBoostDuration(MIN_DURATION);
        expect(await boosts.boostDuration()).to.equal(MIN_DURATION);
      });
    });

    describe("effects", function () {
      it("Should emit BoostDurationChanged with the old and the new duration", async function () {
        const { boosts, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(boosts.connect(owner).setBoostDuration(MAX_DURATION))
          .to.emit(boosts, "BoostDurationChanged")
          .withArgs(BOOST_DURATION, MAX_DURATION);
      });

      it("Should put the next boosts forward for the new duration", async function () {
        const { boosts, owner, bob } = await networkHelpers.loadFixture(approvedFixture);
        await boosts.connect(owner).setBoostDuration(MIN_DURATION);

        await boosts.connect(bob).boost(0);

        expect(await boosts.boostedUntil(0)).to.equal((await latestTimestamp()) + MIN_DURATION);
      });

      it("Should leave running boosts unchanged", async function () {
        const { boosts, owner, bob } = await networkHelpers.loadFixture(approvedFixture);
        await boosts.connect(bob).boost(0);
        const end = await boosts.boostedUntil(0);

        await boosts.connect(owner).setBoostDuration(MIN_DURATION);

        expect(await boosts.boostedUntil(0)).to.equal(end);
        expect((await boosts.getActiveBoosts()).map((entry) => entry.until)).to.deep.equal([end]);
      });
    });
  });
});
