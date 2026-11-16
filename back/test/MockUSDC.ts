import { expect } from "chai";
import { network } from "hardhat";

const { ethers, networkHelpers } = await network.create();

const ONE_USDC = 1_000_000n;

async function deployFixture() {
  const [owner, alice, bob] = await ethers.getSigners();
  const usdc = await ethers.deployContract("MockUSDC");
  return { usdc, owner, alice, bob };
}

describe("MockUSDC", function () {
  describe("deployment", function () {
    it("Should use 6 decimals, like USDC", async function () {
      const { usdc } = await networkHelpers.loadFixture(deployFixture);

      expect(await usdc.decimals()).to.equal(6n);
    });

    it("Should start with no supply", async function () {
      const { usdc } = await networkHelpers.loadFixture(deployFixture);

      expect(await usdc.totalSupply()).to.equal(0n);
    });
  });

  describe("mint", function () {
    describe("effects", function () {
      it("Should let anyone mint to any address", async function () {
        const { usdc, alice, bob } = await networkHelpers.loadFixture(deployFixture);

        await usdc.connect(alice).mint(bob.address, 100n * ONE_USDC);

        expect(await usdc.balanceOf(bob.address)).to.equal(100n * ONE_USDC);
      });
    });
  });

  describe("permit", function () {
    describe("effects", function () {
      it("Should set an allowance from an EIP-2612 signature", async function () {
        const { usdc, alice, bob } = await networkHelpers.loadFixture(deployFixture);
        const value = 5n * ONE_USDC;
        const deadline = BigInt((await networkHelpers.time.latest()) + 3600);
        const { chainId } = await ethers.provider.getNetwork();
        const domain = {
          name: await usdc.name(),
          version: "1",
          chainId,
          verifyingContract: await usdc.getAddress(),
        };
        const types = {
          Permit: [
            { name: "owner", type: "address" },
            { name: "spender", type: "address" },
            { name: "value", type: "uint256" },
            { name: "nonce", type: "uint256" },
            { name: "deadline", type: "uint256" },
          ],
        };
        const message = {
          owner: alice.address,
          spender: bob.address,
          value,
          nonce: await usdc.nonces(alice.address),
          deadline,
        };
        const signature = ethers.Signature.from(await alice.signTypedData(domain, types, message));

        await usdc.permit(alice.address, bob.address, value, deadline, signature.v, signature.r, signature.s);

        expect(await usdc.allowance(alice.address, bob.address)).to.equal(value);
      });
    });
  });
});
