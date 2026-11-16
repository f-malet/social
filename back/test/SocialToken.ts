import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;
const ONE_SOC = 10n ** 18n;
// 1 SOC = 0.001 USDC, so 1 USDC buys 1,000 SOC and the smallest USDC unit buys 0.001 SOC.
const SOC_PER_USDC = 1_000n * ONE_SOC;
const SOC_PER_USDC_UNIT = 10n ** 15n;

async function deployFixture() {
  const [owner, alice, bob] = await ethers.getSigners();
  const usdc = await ethers.deployContract("MockUSDC");
  const token = await ethers.deployContract("SocialToken", [await usdc.getAddress()]);
  return { usdc, token, owner, alice, bob };
}

// Alice holds 100 USDC and lets the token contract spend them.
async function fundedFixture() {
  const context = await deployFixture();
  await context.usdc.mint(context.alice.address, 100n * ONE_USDC);
  await context.usdc.connect(context.alice).approve(await context.token.getAddress(), ethers.MaxUint256);
  return context;
}

// Alice bought 10 USDC worth of SOC (10,000 SOC).
async function boughtFixture() {
  const context = await fundedFixture();
  await context.token.connect(context.alice).buy(10n * ONE_USDC);
  return context;
}

describe("SocialToken", function () {
  describe("deployment", function () {
    describe("checks", function () {
      it("Should revert when the USDC address is zero", async function () {
        const { token } = await networkHelpers.loadFixture(deployFixture);

        await expect(ethers.deployContract("SocialToken", [ethers.ZeroAddress])).to.be.revertedWithCustomError(
          token,
          "ZeroAddress",
        );
      });
    });

    describe("effects", function () {
      it("Should be named Social with the SOC symbol and 18 decimals", async function () {
        const { token } = await networkHelpers.loadFixture(deployFixture);

        expect(await token.name()).to.equal("Social");
        expect(await token.symbol()).to.equal("SOC");
        expect(await token.decimals()).to.equal(18n);
      });

      it("Should store the USDC address and the price", async function () {
        const { usdc, token } = await networkHelpers.loadFixture(deployFixture);

        expect(await token.usdc()).to.equal(await usdc.getAddress());
        expect(await token.SOC_PRICE()).to.equal(1_000n);
      });

      it("Should start with no SOC", async function () {
        const { token } = await networkHelpers.loadFixture(deployFixture);

        expect(await token.totalSupply()).to.equal(0n);
      });
    });
  });

  describe("buy", function () {
    describe("checks", function () {
      it("Should revert when the purchase is empty", async function () {
        const { token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await expect(token.connect(alice).buy(0)).to.be.revertedWithCustomError(token, "EmptyPurchase");
      });

      it("Should revert when the buyer did not approve the USDC", async function () {
        const { usdc, token, bob } = await networkHelpers.loadFixture(fundedFixture);
        await usdc.mint(bob.address, ONE_USDC);

        await expect(token.connect(bob).buy(ONE_USDC)).to.be.revertedWithCustomError(
          usdc,
          "ERC20InsufficientAllowance",
        );
      });

      it("Should revert when the buyer does not have enough USDC", async function () {
        const { usdc, token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await expect(token.connect(alice).buy(101n * ONE_USDC)).to.be.revertedWithCustomError(
          usdc,
          "ERC20InsufficientBalance",
        );
      });
    });

    describe("effects", function () {
      it("Should mint 1,000 SOC per USDC to the buyer", async function () {
        const { token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await token.connect(alice).buy(3n * ONE_USDC);

        expect(await token.balanceOf(alice.address)).to.equal(3n * SOC_PER_USDC);
        expect(await token.totalSupply()).to.equal(3n * SOC_PER_USDC);
      });

      it("Should mint an exact amount for the smallest USDC unit", async function () {
        const { token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await token.connect(alice).buy(1);

        expect(await token.balanceOf(alice.address)).to.equal(SOC_PER_USDC_UNIT);
      });

      it("Should emit Bought with the buyer, the USDC paid and the SOC minted", async function () {
        const { token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await expect(token.connect(alice).buy(2n * ONE_USDC))
          .to.emit(token, "Bought")
          .withArgs(alice.address, 2n * ONE_USDC, 2n * SOC_PER_USDC);
      });
    });

    describe("interactions", function () {
      it("Should move the USDC from the buyer to the contract", async function () {
        const { usdc, token, alice } = await networkHelpers.loadFixture(fundedFixture);

        await expect(token.connect(alice).buy(5n * ONE_USDC)).to.changeTokenBalances(
          ethers,
          usdc,
          [alice, token],
          [-5n * ONE_USDC, 5n * ONE_USDC],
        );
      });
    });
  });

  describe("redeem", function () {
    describe("checks", function () {
      it("Should revert when the redemption is empty", async function () {
        const { token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await expect(token.connect(alice).redeem(0)).to.be.revertedWithCustomError(token, "EmptyRedemption");
      });

      it("Should revert when the redemption is worth less than the smallest USDC unit", async function () {
        const { token, alice } = await networkHelpers.loadFixture(boughtFixture);
        const dust = SOC_PER_USDC_UNIT - 1n;

        await expect(token.connect(alice).redeem(dust))
          .to.be.revertedWithCustomError(token, "RedemptionTooSmall")
          .withArgs(dust);
      });

      it("Should revert when the holder does not have enough SOC", async function () {
        const { token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await expect(token.connect(alice).redeem(10n * SOC_PER_USDC + 1n)).to.be.revertedWithCustomError(
          token,
          "ERC20InsufficientBalance",
        );
      });
    });

    describe("effects", function () {
      it("Should burn the redeemed SOC", async function () {
        const { token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await token.connect(alice).redeem(4n * SOC_PER_USDC);

        expect(await token.balanceOf(alice.address)).to.equal(6n * SOC_PER_USDC);
        expect(await token.totalSupply()).to.equal(6n * SOC_PER_USDC);
      });

      it("Should emit Redeemed with the holder, the SOC burned and the USDC paid", async function () {
        const { token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await expect(token.connect(alice).redeem(4n * SOC_PER_USDC))
          .to.emit(token, "Redeemed")
          .withArgs(alice.address, 4n * SOC_PER_USDC, 4n * ONE_USDC);
      });
    });

    describe("interactions", function () {
      it("Should send the USDC back at the purchase price", async function () {
        const { usdc, token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await expect(token.connect(alice).redeem(4n * SOC_PER_USDC)).to.changeTokenBalances(
          ethers,
          usdc,
          [alice, token],
          [4n * ONE_USDC, -4n * ONE_USDC],
        );
      });

      it("Should round the USDC paid down, in favour of the contract", async function () {
        const { usdc, token, alice } = await networkHelpers.loadFixture(boughtFixture);
        // 1.5 USDC units worth of SOC: only 1 unit is paid, the half unit stays in the contract.
        const socAmount = SOC_PER_USDC_UNIT + SOC_PER_USDC_UNIT / 2n;

        await expect(token.connect(alice).redeem(socAmount)).to.changeTokenBalances(
          ethers,
          usdc,
          [alice, token],
          [1n, -1n],
        );
        expect(await token.totalSupply()).to.equal(10n * SOC_PER_USDC - socAmount);
      });

      it("Should give back all the USDC when everything is redeemed", async function () {
        const { usdc, token, alice } = await networkHelpers.loadFixture(boughtFixture);

        await token.connect(alice).redeem(10n * SOC_PER_USDC);

        expect(await usdc.balanceOf(alice.address)).to.equal(100n * ONE_USDC);
        expect(await usdc.balanceOf(await token.getAddress())).to.equal(0n);
        expect(await token.totalSupply()).to.equal(0n);
      });
    });
  });
});
