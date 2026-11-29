import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;
const ONE_SOC = 10n ** 18n;
const BOOST_PRICE = 100n * ONE_SOC;
const BOOST_DURATION = 24n * 3600n;

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  const usdc = await ethers.deployContract("MockUSDC");
  const token = await ethers.deployContract("SocialToken", [await usdc.getAddress()]);
  const boosts = await ethers.deployContract("Boosts", [await token.getAddress(), await social.getAddress()]);
  return { social, usdc, token, boosts, owner, alice, bob, carol };
}

// Alice and bob are registered, alice posted tweet 0, bob holds 11,000 SOC (11 USDC).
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

// Bob also lets Boosts burn his SOC, so he can call boost directly.
async function approvedFixture() {
  const context = await readyFixture();
  await context.token.connect(context.bob).approve(await context.boosts.getAddress(), ethers.MaxUint256);
  return context;
}

// EIP-2612 signature letting `spender` use `value` SOC of `owner`, as a wallet would sign it.
async function signSocPermit(
  token: Awaited<ReturnType<typeof deployFixture>>["token"],
  owner: Awaited<ReturnType<typeof ethers.getSigners>>[number],
  spender: string,
  value: bigint,
  deadline: bigint,
) {
  const { chainId } = await ethers.provider.getNetwork();
  const domain = { name: await token.name(), version: "1", chainId, verifyingContract: await token.getAddress() };
  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };
  const message = { owner: owner.address, spender, value, nonce: await token.nonces(owner.address), deadline };
  return ethers.Signature.from(await owner.signTypedData(domain, types, message));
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

    it("Should cost 100 SOC for 24 hours and scan at most 100 entries", async function () {
      const { boosts } = await networkHelpers.loadFixture(deployFixture);

      expect(await boosts.BOOST_PRICE()).to.equal(BOOST_PRICE);
      expect(await boosts.BOOST_DURATION()).to.equal(BOOST_DURATION);
      expect(await boosts.MAX_SCAN()).to.equal(100n);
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
      // Signed for 1 SOC only: the permit fails and there is no allowance for 100 SOC.
      const signature = await signSocPermit(token, bob, await boosts.getAddress(), ONE_SOC, deadline);

      await expect(
        boosts.connect(bob).boostWithPermit(0, deadline, signature.v, signature.r, signature.s),
      ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    });
  });

  describe("getActiveBoosts", function () {
    it("Should return nothing before any boost", async function () {
      const { boosts } = await networkHelpers.loadFixture(approvedFixture);

      expect(await boosts.getActiveBoosts(3)).to.deep.equal([]);
    });

    it("Should return the boosted tweets, the most recently boosted first", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await social.connect(alice).createPost("second");
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(1);

      const active = await boosts.getActiveBoosts(3);

      expect(active.map((entry) => entry.postId)).to.deep.equal([1n, 0n]);
      expect(active[0].until).to.equal(await boosts.boostedUntil(1));
    });

    it("Should leave out expired boosts", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await social.connect(alice).createPost("second");
      await boosts.connect(bob).boost(0);
      await networkHelpers.time.increase(BOOST_DURATION);
      await boosts.connect(bob).boost(1);

      const active = await boosts.getActiveBoosts(3);

      expect(active.map((entry) => entry.postId)).to.deep.equal([1n]);
    });

    it("Should list an extended tweet once, with its latest end", async function () {
      const { boosts, bob } = await networkHelpers.loadFixture(approvedFixture);
      await boosts.connect(bob).boost(0);
      await boosts.connect(bob).boost(0);

      const active = await boosts.getActiveBoosts(3);

      expect(active.length).to.equal(1);
      expect(active[0].until).to.equal(await boosts.boostedUntil(0));
    });

    it("Should return at most `max` tweets", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      for (let i = 1; i <= 4; i++) {
        await social.connect(alice).createPost(`post ${i}`);
      }
      for (let id = 0; id <= 4; id++) {
        await boosts.connect(bob).boost(id);
      }

      const active = await boosts.getActiveBoosts(3);

      expect(active.map((entry) => entry.postId)).to.deep.equal([4n, 3n, 2n]);
    });

    it("Should stop after scanning the 100 latest entries", async function () {
      const { social, boosts, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
      await social.connect(alice).createPost("second");
      await boosts.connect(bob).boost(0);
      // 100 extensions of tweet 1 fill the scan window: tweet 0, still active, is out of reach.
      for (let i = 0; i < 100; i++) {
        await boosts.connect(bob).boost(1);
      }

      const active = await boosts.getActiveBoosts(3);

      expect(active.map((entry) => entry.postId)).to.deep.equal([1n]);
    });
  });
});
