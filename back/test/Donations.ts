import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";
import { signSocPermit } from "./helpers/permit.js";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;
const ONE_SOC = 10n ** 18n;
const DONATION = 100n * ONE_SOC;
// 5 % de DONATION, brûlés au profit de la trésorerie.
const FEE = 5n * ONE_SOC;

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  const usdc = await ethers.deployContract("MockUSDC");
  const token = await ethers.deployContract("SocialToken", [await usdc.getAddress()]);
  const donations = await ethers.deployContract("Donations", [
    await token.getAddress(),
    await social.getAddress(),
  ]);
  return { social, usdc, token, donations, owner, alice, bob, carol };
}

// Alice et bob sont inscrits, alice détient 10 000 SOC (10 USDC). Carol n'est pas inscrite.
async function readyFixture() {
  const context = await deployFixture();
  const { social, usdc, token, alice, bob } = context;
  await social.connect(alice).register("alice");
  await social.connect(bob).register("bob");
  await usdc.mint(alice.address, 10n * ONE_USDC);
  await usdc.connect(alice).approve(await token.getAddress(), ethers.MaxUint256);
  await token.connect(alice).buy(10n * ONE_USDC);
  return context;
}

// Alice autorise aussi Donations à déplacer ses SOC, pour pouvoir appeler donate directement.
async function approvedFixture() {
  const context = await readyFixture();
  await context.token.connect(context.alice).approve(await context.donations.getAddress(), ethers.MaxUint256);
  return context;
}

async function latestTimestamp() {
  return BigInt(await networkHelpers.time.latest());
}

describe("Donations", function () {
  describe("deployment", function () {
    it("Should store the token and Social addresses", async function () {
      const { social, token, donations } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.token()).to.equal(await token.getAddress());
      expect(await donations.social()).to.equal(await social.getAddress());
    });

    it("Should start with a 5 % fee, capped at 50 %", async function () {
      const { donations } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.donationFeeBps()).to.equal(500n);
      expect(await donations.MAX_DONATION_FEE_BPS()).to.equal(5_000n);
    });

    it("Should make the deployer the owner", async function () {
      const { donations, owner } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.owner()).to.equal(owner.address);
    });

    it("Should start with no donation", async function () {
      const { donations, alice, bob } = await networkHelpers.loadFixture(deployFixture);

      expect(await donations.donated(alice.address, bob.address)).to.equal(0n);
    });
  });

  describe("donate", function () {
    describe("checks", function () {
      it("Should revert when the donation is empty", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await expect(donations.connect(alice).donate(bob.address, 0)).to.be.revertedWithCustomError(
          donations,
          "EmptyDonation",
        );
      });

      it("Should revert when the donor donates to themselves", async function () {
        const { donations, alice } = await networkHelpers.loadFixture(approvedFixture);

        await expect(
          donations.connect(alice).donate(alice.address, DONATION),
        ).to.be.revertedWithCustomError(donations, "CannotDonateToSelf");
      });

      it("Should revert when the donor is not registered on Social", async function () {
        const { donations, bob, carol } = await networkHelpers.loadFixture(approvedFixture);

        await expect(donations.connect(carol).donate(bob.address, DONATION))
          .to.be.revertedWithCustomError(donations, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert when the recipient is not registered on Social", async function () {
        const { donations, alice, carol } = await networkHelpers.loadFixture(approvedFixture);

        await expect(donations.connect(alice).donate(carol.address, DONATION))
          .to.be.revertedWithCustomError(donations, "NotRegistered")
          .withArgs(carol.address);
      });

      it("Should revert when Donations is not allowed to move the donor's SOC", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(readyFixture);

        await expect(
          donations.connect(alice).donate(bob.address, DONATION),
        ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
      });

      it("Should revert when the donor does not hold enough SOC", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await expect(
          donations.connect(alice).donate(bob.address, 20_000n * ONE_SOC),
        ).to.be.revertedWithCustomError(token, "ERC20InsufficientBalance");
      });
    });

    describe("effects", function () {
      it("Should record the total donated by the donor to the recipient, fee included", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await donations.connect(alice).donate(bob.address, DONATION);
        await donations.connect(alice).donate(bob.address, DONATION);

        expect(await donations.donated(alice.address, bob.address)).to.equal(2n * DONATION);
      });

      it("Should emit Donation with the donor, the recipient, the amount, the fee and the timestamp", async function () {
        const { donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        const tx = await donations.connect(alice).donate(bob.address, DONATION);

        await expect(tx)
          .to.emit(donations, "Donation")
          .withArgs(alice.address, bob.address, DONATION, FEE, await latestTimestamp());
      });
    });

    describe("transfers", function () {
      it("Should give 95 % to the recipient and take 100 % from the donor", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await expect(donations.connect(alice).donate(bob.address, DONATION)).to.changeTokenBalances(
          ethers,
          token,
          [alice, bob],
          [-DONATION, DONATION - FEE],
        );
      });

      it("Should burn the 5 % fee, which becomes treasury surplus", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        const supplyBefore = await token.totalSupply();

        await donations.connect(alice).donate(bob.address, DONATION);

        expect(await token.totalSupply()).to.equal(supplyBefore - FEE);
        // 5 SOC à 0,001 USDC = 0,005 USDC, en unités d'USDC (6 décimales).
        expect(await token.surplus()).to.equal(5_000n);
      });

      it("Should keep no SOC in the contract", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        await donations.connect(alice).donate(bob.address, DONATION);

        expect(await token.balanceOf(await donations.getAddress())).to.equal(0n);
      });

      it("Should round the fee up, in favour of the treasury", async function () {
        const { token, donations, alice, bob } = await networkHelpers.loadFixture(approvedFixture);

        // 5 % de 30 unités font 1,5, arrondi à 2 : bob en reçoit 28.
        await expect(donations.connect(alice).donate(bob.address, 30n)).to.changeTokenBalances(
          ethers,
          token,
          [alice, bob],
          [-30n, 28n],
        );
      });
    });
  });

  describe("donateWithPermit", function () {
    it("Should donate without any prior approve", async function () {
      const { token, donations, alice, bob } = await networkHelpers.loadFixture(readyFixture);
      const deadline = (await latestTimestamp()) + 3600n;
      const signature = await signSocPermit(token, alice, await donations.getAddress(), DONATION, deadline);

      await donations
        .connect(alice)
        .donateWithPermit(bob.address, DONATION, deadline, signature.v, signature.r, signature.s);

      expect(await token.balanceOf(bob.address)).to.equal(DONATION - FEE);
      expect(await donations.donated(alice.address, bob.address)).to.equal(DONATION);
    });

    it("Should still donate when someone already used the signature (front-running)", async function () {
      const { token, donations, alice, bob } = await networkHelpers.loadFixture(readyFixture);
      const donationsAddress = await donations.getAddress();
      const deadline = (await latestTimestamp()) + 3600n;
      const signature = await signSocPermit(token, alice, donationsAddress, DONATION, deadline);
      await token
        .connect(bob)
        .permit(alice.address, donationsAddress, DONATION, deadline, signature.v, signature.r, signature.s);

      await donations
        .connect(alice)
        .donateWithPermit(bob.address, DONATION, deadline, signature.v, signature.r, signature.s);

      expect(await token.balanceOf(bob.address)).to.equal(DONATION - FEE);
    });

    it("Should revert when the signature is invalid and nothing is approved", async function () {
      const { token, donations, alice, bob } = await networkHelpers.loadFixture(readyFixture);
      const deadline = (await latestTimestamp()) + 3600n;
      // Signé pour 1 SOC seulement : le permit échoue et il n'y a pas d'autorisation pour 100 SOC.
      const signature = await signSocPermit(token, alice, await donations.getAddress(), ONE_SOC, deadline);

      await expect(
        donations
          .connect(alice)
          .donateWithPermit(bob.address, DONATION, deadline, signature.v, signature.r, signature.s),
      ).to.be.revertedWithCustomError(token, "ERC20InsufficientAllowance");
    });
  });

  describe("setDonationFeeBps", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { donations, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(donations.connect(alice).setDonationFeeBps(1_000))
          .to.be.revertedWithCustomError(donations, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the fee is above 50 %", async function () {
        const { donations, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(donations.connect(owner).setDonationFeeBps(5_001))
          .to.be.revertedWithCustomError(donations, "DonationFeeTooHigh")
          .withArgs(5_001n, 5_000n);
      });

      it("Should accept 0 % and 50 %", async function () {
        const { donations, owner } = await networkHelpers.loadFixture(deployFixture);

        await donations.connect(owner).setDonationFeeBps(0);
        expect(await donations.donationFeeBps()).to.equal(0n);
        await donations.connect(owner).setDonationFeeBps(5_000);
        expect(await donations.donationFeeBps()).to.equal(5_000n);
      });
    });

    describe("effects", function () {
      it("Should emit DonationFeeChanged with the old and the new fee", async function () {
        const { donations, owner } = await networkHelpers.loadFixture(deployFixture);

        await expect(donations.connect(owner).setDonationFeeBps(1_000))
          .to.emit(donations, "DonationFeeChanged")
          .withArgs(500n, 1_000n);
      });

      it("Should apply the new fee to the next donations", async function () {
        const { token, donations, owner, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await donations.connect(owner).setDonationFeeBps(1_000);
        const supplyBefore = await token.totalSupply();

        await expect(donations.connect(alice).donate(bob.address, DONATION))
          .to.emit(donations, "Donation")
          .withArgs(alice.address, bob.address, DONATION, 10n * ONE_SOC, anyValue);
        expect(await token.balanceOf(bob.address)).to.equal(90n * ONE_SOC);
        expect(await token.totalSupply()).to.equal(supplyBefore - 10n * ONE_SOC);
      });

      it("Should send the whole donation and burn nothing with a 0 % fee", async function () {
        const { token, donations, owner, alice, bob } = await networkHelpers.loadFixture(approvedFixture);
        await donations.connect(owner).setDonationFeeBps(0);
        const supplyBefore = await token.totalSupply();

        await expect(donations.connect(alice).donate(bob.address, DONATION)).to.changeTokenBalances(
          ethers,
          token,
          [alice, bob],
          [-DONATION, DONATION],
        );
        expect(await token.totalSupply()).to.equal(supplyBefore);
      });
    });
  });
});
