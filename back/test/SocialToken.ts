import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;
const ONE_SOC = 10n ** 18n;
// 1 SOC = 0,001 USDC : 1 USDC achète 1 000 SOC et la plus petite unité d'USDC achète 0,001 SOC.
const SOC_PER_USDC = 1_000n * ONE_SOC;
const SOC_PER_USDC_UNIT = 10n ** 15n;

async function deployFixture() {
  const [owner, alice, bob] = await ethers.getSigners();
  const usdc = await ethers.deployContract("MockUSDC");
  const token = await ethers.deployContract("SocialToken", [await usdc.getAddress()]);
  return { usdc, token, owner, alice, bob };
}

// Signature EIP-2612 qui autorise `spender` à prendre `value` USDC à `owner`, comme la signerait un wallet.
async function signUsdcPermit(
  usdc: Awaited<ReturnType<typeof deployFixture>>["usdc"],
  owner: Awaited<ReturnType<typeof ethers.getSigners>>[number],
  spender: string,
  value: bigint,
  deadline: bigint,
) {
  const { chainId } = await ethers.provider.getNetwork();
  const domain = { name: await usdc.name(), version: "1", chainId, verifyingContract: await usdc.getAddress() };
  const types = {
    Permit: [
      { name: "owner", type: "address" },
      { name: "spender", type: "address" },
      { name: "value", type: "uint256" },
      { name: "nonce", type: "uint256" },
      { name: "deadline", type: "uint256" },
    ],
  };
  const message = { owner: owner.address, spender, value, nonce: await usdc.nonces(owner.address), deadline };
  return ethers.Signature.from(await owner.signTypedData(domain, types, message));
}

// Bob détient 100 USDC mais n'a rien autorisé : il ne peut acheter qu'avec un permit.
async function permitFixture() {
  const context = await deployFixture();
  await context.usdc.mint(context.bob.address, 100n * ONE_USDC);
  const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
  return { ...context, deadline };
}

// Alice détient 100 USDC et autorise le contrat du token à les dépenser.
async function fundedFixture() {
  const context = await deployFixture();
  await context.usdc.mint(context.alice.address, 100n * ONE_USDC);
  await context.usdc.connect(context.alice).approve(await context.token.getAddress(), ethers.MaxUint256);
  return context;
}

// Alice a acheté pour 10 USDC de SOC (10 000 SOC).
async function boughtFixture() {
  const context = await fundedFixture();
  await context.token.connect(context.alice).buy(10n * ONE_USDC);
  return context;
}

// Alice a brûlé 2 000 de ses SOC : les 2 USDC qui les garantissaient sont maintenant de l'excédent.
async function surplusFixture() {
  const context = await boughtFixture();
  await context.token.connect(context.alice).burn(2n * SOC_PER_USDC);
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

      it("Should make the deployer the owner", async function () {
        const { token, owner } = await networkHelpers.loadFixture(deployFixture);

        expect(await token.owner()).to.equal(owner.address);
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

  describe("buyWithPermit", function () {
    describe("checks", function () {
      it("Should revert when the purchase is empty", async function () {
        const { usdc, token, bob, deadline } = await networkHelpers.loadFixture(permitFixture);
        const signature = await signUsdcPermit(usdc, bob, await token.getAddress(), 0n, deadline);

        await expect(
          token.connect(bob).buyWithPermit(0, deadline, signature.v, signature.r, signature.s),
        ).to.be.revertedWithCustomError(token, "EmptyPurchase");
      });

      it("Should revert when the signature is for another amount and nothing is approved", async function () {
        const { usdc, token, bob, deadline } = await networkHelpers.loadFixture(permitFixture);
        const signature = await signUsdcPermit(usdc, bob, await token.getAddress(), ONE_USDC, deadline);

        await expect(
          token.connect(bob).buyWithPermit(2n * ONE_USDC, deadline, signature.v, signature.r, signature.s),
        ).to.be.revertedWithCustomError(usdc, "ERC20InsufficientAllowance");
      });

      it("Should revert when the signature has expired and nothing is approved", async function () {
        const { usdc, token, bob } = await networkHelpers.loadFixture(permitFixture);
        const deadline = BigInt(await networkHelpers.time.latest());
        const signature = await signUsdcPermit(usdc, bob, await token.getAddress(), ONE_USDC, deadline);
        await networkHelpers.time.increase(60);

        await expect(
          token.connect(bob).buyWithPermit(ONE_USDC, deadline, signature.v, signature.r, signature.s),
        ).to.be.revertedWithCustomError(usdc, "ERC20InsufficientAllowance");
      });
    });

    describe("effects", function () {
      it("Should mint the SOC without any prior approve", async function () {
        const { usdc, token, bob, deadline } = await networkHelpers.loadFixture(permitFixture);
        const signature = await signUsdcPermit(usdc, bob, await token.getAddress(), 2n * ONE_USDC, deadline);

        await expect(token.connect(bob).buyWithPermit(2n * ONE_USDC, deadline, signature.v, signature.r, signature.s))
          .to.emit(token, "Bought")
          .withArgs(bob.address, 2n * ONE_USDC, 2n * SOC_PER_USDC);
        expect(await token.balanceOf(bob.address)).to.equal(2n * SOC_PER_USDC);
      });

      it("Should still buy when someone already used the signature (front-running)", async function () {
        const { usdc, token, alice, bob, deadline } = await networkHelpers.loadFixture(permitFixture);
        const tokenAddress = await token.getAddress();
        const signature = await signUsdcPermit(usdc, bob, tokenAddress, ONE_USDC, deadline);
        // Alice copie la signature en attente de bob et soumet le permit elle-même en premier.
        await usdc
          .connect(alice)
          .permit(bob.address, tokenAddress, ONE_USDC, deadline, signature.v, signature.r, signature.s);

        await token.connect(bob).buyWithPermit(ONE_USDC, deadline, signature.v, signature.r, signature.s);

        expect(await token.balanceOf(bob.address)).to.equal(SOC_PER_USDC);
      });
    });

    describe("interactions", function () {
      it("Should move the USDC from the buyer to the contract", async function () {
        const { usdc, token, bob, deadline } = await networkHelpers.loadFixture(permitFixture);
        const signature = await signUsdcPermit(usdc, bob, await token.getAddress(), 3n * ONE_USDC, deadline);

        await expect(
          token.connect(bob).buyWithPermit(3n * ONE_USDC, deadline, signature.v, signature.r, signature.s),
        ).to.changeTokenBalances(ethers, usdc, [bob, token], [-3n * ONE_USDC, 3n * ONE_USDC]);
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
        // L'équivalent de 1,5 unité d'USDC en SOC : seule 1 unité est payée, la demi-unité reste dans le contrat.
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

  describe("reserve and surplus", function () {
    it("Should start with no reserve and no surplus", async function () {
      const { token } = await networkHelpers.loadFixture(deployFixture);

      expect(await token.reserve()).to.equal(0n);
      expect(await token.surplus()).to.equal(0n);
    });

    it("Should reserve all the USDC paid for the SOC in circulation", async function () {
      const { token } = await networkHelpers.loadFixture(boughtFixture);

      expect(await token.reserve()).to.equal(10n * ONE_USDC);
      expect(await token.surplus()).to.equal(0n);
    });

    it("Should turn the USDC backing burned SOC into surplus", async function () {
      const { token } = await networkHelpers.loadFixture(surplusFixture);

      expect(await token.reserve()).to.equal(8n * ONE_USDC);
      expect(await token.surplus()).to.equal(2n * ONE_USDC);
    });

    it("Should count USDC sent directly to the contract as surplus", async function () {
      const { usdc, token, alice } = await networkHelpers.loadFixture(boughtFixture);

      await usdc.connect(alice).transfer(await token.getAddress(), 3n * ONE_USDC);

      expect(await token.surplus()).to.equal(3n * ONE_USDC);
    });

    it("Should round the reserve up, so redemption dust is never surplus", async function () {
      const { token, alice } = await networkHelpers.loadFixture(boughtFixture);
      // Racheter 1,5 unité d'USDC en SOC en paie 1 ; la demi-unité restante ne garantit personne,
      // mais la réserve arrondit vers le haut pour couvrir la demi-unité de SOC encore en circulation.
      await token.connect(alice).redeem(SOC_PER_USDC_UNIT + SOC_PER_USDC_UNIT / 2n);

      expect(await token.reserve()).to.equal(10n * ONE_USDC - 1n);
      expect(await token.surplus()).to.equal(0n);
    });
  });

  describe("withdrawSurplus", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { token, alice } = await networkHelpers.loadFixture(surplusFixture);

        await expect(token.connect(alice).withdrawSurplus(alice.address, ONE_USDC))
          .to.be.revertedWithCustomError(token, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the recipient is the zero address", async function () {
        const { token, owner } = await networkHelpers.loadFixture(surplusFixture);

        await expect(
          token.connect(owner).withdrawSurplus(ethers.ZeroAddress, ONE_USDC),
        ).to.be.revertedWithCustomError(token, "ZeroAddress");
      });

      it("Should revert when the amount is more than the surplus", async function () {
        const { token, owner } = await networkHelpers.loadFixture(surplusFixture);

        await expect(token.connect(owner).withdrawSurplus(owner.address, 2n * ONE_USDC + 1n))
          .to.be.revertedWithCustomError(token, "InsufficientSurplus")
          .withArgs(2n * ONE_USDC + 1n, 2n * ONE_USDC);
      });

      it("Should revert when there is no surplus, whatever the reserve", async function () {
        const { token, owner } = await networkHelpers.loadFixture(boughtFixture);

        await expect(token.connect(owner).withdrawSurplus(owner.address, 1n))
          .to.be.revertedWithCustomError(token, "InsufficientSurplus")
          .withArgs(1n, 0n);
      });
    });

    describe("effects", function () {
      it("Should emit SurplusWithdrawn with the recipient and the amount", async function () {
        const { token, owner, bob } = await networkHelpers.loadFixture(surplusFixture);

        await expect(token.connect(owner).withdrawSurplus(bob.address, ONE_USDC))
          .to.emit(token, "SurplusWithdrawn")
          .withArgs(bob.address, ONE_USDC);
      });

      it("Should lower the surplus but not the reserve", async function () {
        const { token, owner, bob } = await networkHelpers.loadFixture(surplusFixture);

        await token.connect(owner).withdrawSurplus(bob.address, ONE_USDC);

        expect(await token.surplus()).to.equal(ONE_USDC);
        expect(await token.reserve()).to.equal(8n * ONE_USDC);
      });
    });

    describe("interactions", function () {
      it("Should send the USDC to the chosen address", async function () {
        const { usdc, token, owner, bob } = await networkHelpers.loadFixture(surplusFixture);

        await expect(token.connect(owner).withdrawSurplus(bob.address, 2n * ONE_USDC)).to.changeTokenBalances(
          ethers,
          usdc,
          [token, bob],
          [-2n * ONE_USDC, 2n * ONE_USDC],
        );
      });

      it("Should still let holders redeem all their SOC after the whole surplus is withdrawn", async function () {
        const { usdc, token, owner, alice } = await networkHelpers.loadFixture(surplusFixture);
        await token.connect(owner).withdrawSurplus(owner.address, 2n * ONE_USDC);

        await token.connect(alice).redeem(8n * SOC_PER_USDC);

        expect(await usdc.balanceOf(alice.address)).to.equal(98n * ONE_USDC);
        expect(await usdc.balanceOf(await token.getAddress())).to.equal(0n);
      });
    });
  });
});
