import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const MAX_FOLLOWING = 100;

async function deployFixture() {
  const [owner, alice, bob, carol, dave] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  const follows = await ethers.deployContract("Follows", [await social.getAddress()]);
  return { social, follows, owner, alice, bob, carol, dave };
}

async function authorsFixture() {
  const context = await deployFixture();
  await context.social.connect(context.alice).register("alice");
  await context.social.connect(context.bob).register("bob");
  await context.social.connect(context.carol).register("carol");
  return context;
}

async function followingFixture() {
  const context = await authorsFixture();
  await context.follows.connect(context.alice).follow(context.bob.address);
  await context.follows.connect(context.alice).follow(context.carol.address);
  return context;
}

// Inscrit MAX_FOLLOWING comptes de plus, tous suivis par alice : sa liste est pleine.
async function fullFixture() {
  const context = await authorsFixture();
  for (let i = 0; i < MAX_FOLLOWING; i++) {
    const wallet = ethers.Wallet.createRandom().connect(ethers.provider);
    await networkHelpers.setBalance(wallet.address, ethers.parseEther("1"));
    await context.social.connect(wallet).register(`user${i}`);
    await context.follows.connect(context.alice).follow(wallet.address);
  }
  return context;
}

describe("Follows", function () {
  describe("deployment", function () {
    it("Should store the Social address", async function () {
      const { social, follows } = await networkHelpers.loadFixture(deployFixture);

      expect(await follows.social()).to.equal(await social.getAddress());
    });

    it("Should start with no follow", async function () {
      const { follows, alice, bob } = await networkHelpers.loadFixture(deployFixture);

      expect(await follows.isFollowing(alice.address, bob.address)).to.equal(false);
      expect(await follows.followingCount(alice.address)).to.equal(0n);
      expect(await follows.followersCount(bob.address)).to.equal(0n);
      expect(await follows.getFollowing(alice.address)).to.deep.equal([]);
    });
  });

  describe("follow", function () {
    describe("validations", function () {
      it("Should revert if the caller is not registered", async function () {
        const { follows, alice, dave } = await networkHelpers.loadFixture(authorsFixture);

        await expect(follows.connect(dave).follow(alice.address))
          .to.be.revertedWithCustomError(follows, "NotRegistered")
          .withArgs(dave.address);
      });

      it("Should revert if the followed account is not registered", async function () {
        const { follows, alice, dave } = await networkHelpers.loadFixture(authorsFixture);

        await expect(follows.connect(alice).follow(dave.address))
          .to.be.revertedWithCustomError(follows, "NotRegistered")
          .withArgs(dave.address);
      });

      it("Should revert if the caller follows themselves", async function () {
        const { follows, alice } = await networkHelpers.loadFixture(authorsFixture);

        await expect(follows.connect(alice).follow(alice.address)).to.be.revertedWithCustomError(
          follows,
          "CannotFollowSelf",
        );
      });

      it("Should revert if the account is already followed", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(followingFixture);

        await expect(follows.connect(alice).follow(bob.address))
          .to.be.revertedWithCustomError(follows, "AlreadyFollowing")
          .withArgs(bob.address);
      });

      it("Should revert past the maximum number of follows", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(fullFixture);

        await expect(follows.connect(alice).follow(bob.address))
          .to.be.revertedWithCustomError(follows, "TooManyFollowing")
          .withArgs(MAX_FOLLOWING);
      });
    });

    describe("effects", function () {
      it("Should record the follow", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await follows.connect(alice).follow(bob.address);

        expect(await follows.isFollowing(alice.address, bob.address)).to.equal(true);
        expect(await follows.isFollowing(bob.address, alice.address)).to.equal(false);
      });

      it("Should update both counters", async function () {
        const { follows, alice, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        await follows.connect(carol).follow(bob.address);

        expect(await follows.followingCount(alice.address)).to.equal(2n);
        expect(await follows.followersCount(bob.address)).to.equal(2n);
        expect(await follows.followersCount(carol.address)).to.equal(1n);
      });

      it("Should list the followed accounts in order", async function () {
        const { follows, alice, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        expect(await follows.getFollowing(alice.address)).to.deep.equal([bob.address, carol.address]);
      });

      it("Should accept the maximum number of follows", async function () {
        const { follows, alice } = await networkHelpers.loadFixture(fullFixture);

        expect(await follows.followingCount(alice.address)).to.equal(BigInt(MAX_FOLLOWING));
      });

      it("Should accept a new follow after an unfollow when full", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(fullFixture);
        const [first] = await follows.getFollowing(alice.address);

        await follows.connect(alice).unfollow(first);
        await follows.connect(alice).follow(bob.address);

        expect(await follows.isFollowing(alice.address, bob.address)).to.equal(true);
        expect(await follows.followingCount(alice.address)).to.equal(BigInt(MAX_FOLLOWING));
      });
    });

    describe("events", function () {
      it("Should emit Followed", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(follows.connect(alice).follow(bob.address))
          .to.emit(follows, "Followed")
          .withArgs(alice.address, bob.address);
      });
    });
  });

  describe("unfollow", function () {
    describe("validations", function () {
      it("Should revert if the account is not followed", async function () {
        const { follows, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        await expect(follows.connect(bob).unfollow(carol.address))
          .to.be.revertedWithCustomError(follows, "NotFollowing")
          .withArgs(carol.address);
      });
    });

    describe("effects", function () {
      it("Should remove the follow and update both counters", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(followingFixture);

        await follows.connect(alice).unfollow(bob.address);

        expect(await follows.isFollowing(alice.address, bob.address)).to.equal(false);
        expect(await follows.followingCount(alice.address)).to.equal(1n);
        expect(await follows.followersCount(bob.address)).to.equal(0n);
      });

      it("Should keep the other followed accounts when removing the first", async function () {
        const { follows, alice, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        await follows.connect(alice).unfollow(bob.address);

        expect(await follows.getFollowing(alice.address)).to.deep.equal([carol.address]);
        expect(await follows.isFollowing(alice.address, carol.address)).to.equal(true);
      });

      it("Should keep the other followed accounts when removing the last", async function () {
        const { follows, alice, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        await follows.connect(alice).unfollow(carol.address);

        expect(await follows.getFollowing(alice.address)).to.deep.equal([bob.address]);
      });

      it("Should allow following again after an unfollow", async function () {
        const { follows, alice, bob, carol } = await networkHelpers.loadFixture(followingFixture);

        await follows.connect(alice).unfollow(bob.address);
        await follows.connect(alice).follow(bob.address);

        expect(await follows.getFollowing(alice.address)).to.deep.equal([carol.address, bob.address]);
        expect(await follows.followersCount(bob.address)).to.equal(1n);
      });
    });

    describe("events", function () {
      it("Should emit Unfollowed", async function () {
        const { follows, alice, bob } = await networkHelpers.loadFixture(followingFixture);

        await expect(follows.connect(alice).unfollow(bob.address))
          .to.emit(follows, "Unfollowed")
          .withArgs(alice.address, bob.address);
      });
    });
  });
});
