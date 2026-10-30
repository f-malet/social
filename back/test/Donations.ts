import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";

const { ethers, networkHelpers } = await network.create();

const ONE_ETH = ethers.parseEther("1");

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  const donations = await ethers.deployContract("Donations", [await social.getAddress()]);
  return { social, donations, owner, alice, bob, carol };
}

async function authorsFixture() {
  const context = await deployFixture();
  await context.social.connect(context.alice).register("alice");
  await context.social.connect(context.bob).register("bob");
  return context;
}

describe("Donations", function () {
  describe("deployment", function () {
    it("Should store the Social address", async function () {
      const { social, donations } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.social()).to.equal(await social.getAddress());
    });

    it("Should start with no donation", async function () {
      const { donations, alice, bob } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.donated(alice.address, bob.address)).to.equal(0n);
    });
  });

  describe("donate", function () {
    describe("checks", function () {
      it("Should revert when the donation is empty", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(donations.connect(alice).donate(bob.address)).to.be.revertedWithCustomError(
          donations,
          "EmptyDonation",
        );
      });

      it("Should revert when the donor is not registered on Social", async function () {
        const { donations, bob, carol } = await networkHelpers.loadFixture(authorsFixture);

        await expect(donations.connect(carol).donate(bob.address, { value: ONE_ETH }))
          .to.be.revertedWithCustomError(donations, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert when the recipient is not registered on Social", async function () {
        const { donations, alice, carol } = await networkHelpers.loadFixture(authorsFixture);

        await expect(donations.connect(alice).donate(carol.address, { value: ONE_ETH }))
          .to.be.revertedWithCustomError(donations, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert when the donor donates to themselves", async function () {
        const { donations, alice } = await networkHelpers.loadFixture(authorsFixture);

        await expect(
          donations.connect(alice).donate(alice.address, { value: ONE_ETH }),
        ).to.be.revertedWithCustomError(donations, "CannotDonateToSelf");
      });
    });

    describe("effects", function () {
      it("Should record the total donated by the donor to the recipient", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await donations.connect(alice).donate(bob.address, { value: ONE_ETH });
        await donations.connect(alice).donate(bob.address, { value: ONE_ETH });

        expect(await donations.donated(alice.address, bob.address)).to.equal(2n * ONE_ETH);
        expect(await donations.donated(bob.address, alice.address)).to.equal(0n);
      });

      it("Should emit Donation with the donor, the recipient and the amount", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(donations.connect(alice).donate(bob.address, { value: ONE_ETH }))
          .to.emit(donations, "Donation")
          .withArgs(alice.address, bob.address, ONE_ETH, anyValue);
      });

      it("Should emit the timestamp of the block in Donation", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        const tx = await donations.connect(alice).donate(bob.address, { value: ONE_ETH });

        const block = await ethers.provider.getBlock("latest");
        await expect(tx)
          .to.emit(donations, "Donation")
          .withArgs(alice.address, bob.address, ONE_ETH, BigInt(block!.timestamp));
      });
    });

    describe("interactions", function () {
      it("Should send the whole amount to the recipient", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(
          donations.connect(alice).donate(bob.address, { value: ONE_ETH }),
        ).to.changeEtherBalances(ethers, [alice, bob], [-ONE_ETH, ONE_ETH]);
      });

      it("Should keep no ETH in the contract", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await donations.connect(alice).donate(bob.address, { value: ONE_ETH });

        expect(await ethers.provider.getBalance(await donations.getAddress())).to.equal(0n);
      });

      it("Should revert when the recipient refuses ETH", async function () {
        const { social, donations, alice } = await networkHelpers.loadFixture(authorsFixture);
        const receiver = await ethers.deployContract("RejectingReceiver", [
          await social.getAddress(),
          "rejecter",
        ]);
        const receiverAddress = await receiver.getAddress();

        await expect(donations.connect(alice).donate(receiverAddress, { value: ONE_ETH }))
          .to.be.revertedWithCustomError(donations, "DonationTransferFailed")
          .withArgs(receiverAddress, ONE_ETH);
        expect(await donations.donated(alice.address, receiverAddress)).to.equal(0n);
      });

      it("Should refuse ETH sent directly to the contract", async function () {
        const { donations, alice } = await networkHelpers.loadFixture(authorsFixture);

        await expect(
          alice.sendTransaction({ to: await donations.getAddress(), value: ONE_ETH }),
        ).to.be.revert(ethers);
      });
    });
  });
});
