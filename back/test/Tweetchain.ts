import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";

const { ethers, networkHelpers } = await network.create();

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const tweetchain = await ethers.deployContract("Tweetchain");
  return { tweetchain, owner, alice, bob, carol };
}

async function aliceFixture() {
  const context = await deployFixture();
  await context.tweetchain.connect(context.alice).register("alice");
  return context;
}

async function authorsFixture() {
  const context = await aliceFixture();
  await context.tweetchain.connect(context.bob).register("bob");
  return context;
}

async function alicePostFixture() {
  const context = await aliceFixture();
  await context.tweetchain.connect(context.alice).createPost("hello");
  return context;
}

async function postFixture() {
  const context = await authorsFixture();
  await context.tweetchain.connect(context.alice).createPost("hello");
  return context;
}

describe("Tweetchain", function () {
  describe("deployment", function () {
    describe("effects", function () {
      it("Should set the deployer as the owner", async function () {
        const { tweetchain, owner } = await networkHelpers.loadFixture(deployFixture);

        expect(await tweetchain.owner()).to.equal(owner.address);
      });

      it("Should make the deployer an admin", async function () {
        const { tweetchain, owner } = await networkHelpers.loadFixture(deployFixture);

        expect(await tweetchain.isAdmin(owner.address)).to.equal(true);
      });

      it("Should not make other addresses admin", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        expect(await tweetchain.isAdmin(alice.address)).to.equal(false);
      });

      it("Should start with no post", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(deployFixture);

        expect(await tweetchain.getPostsCount()).to.equal(0n);
      });
    });
  });

  describe("register", function () {
    describe("checks", function () {
      it("Should revert when the pseudo is empty", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(
          tweetchain.connect(alice).register(""),
        ).to.be.revertedWithCustomError(tweetchain, "EmptyPseudo");
      });

      it("Should revert when the pseudo is already taken", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(bob).register("alice"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTaken")
          .withArgs("alice");
      });

      it("Should consider pseudos equal regardless of case", async function () {
        const { tweetchain, alice, bob, carol } = await networkHelpers.loadFixture(deployFixture);
        await tweetchain.connect(alice).register("Alice");

        await expect(tweetchain.connect(bob).register("ALICE"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTaken")
          .withArgs("ALICE");
        await expect(tweetchain.connect(carol).register("alice"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTaken")
          .withArgs("alice");
      });

      it("Should revert when the pseudo contains an invalid character", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);
        const invalidPseudos = ["alice!", "al ice", "alice-1", "a.b", "élodie"];

        for (const pseudo of invalidPseudos) {
          await expect(tweetchain.connect(alice).register(pseudo))
            .to.be.revertedWithCustomError(tweetchain, "InvalidPseudoCharacter")
            .withArgs(pseudo);
        }
      });

      it("Should accept a pseudo of 12 characters", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await tweetchain.connect(alice).register("abcdefghijkl");

        const author = await tweetchain.authors(alice.address);
        expect(author.pseudo).to.equal("abcdefghijkl");
      });

      it("Should revert when the pseudo is longer than 12 characters", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(alice).register("abcdefghijklm"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTooLong")
          .withArgs("abcdefghijklm");
      });

      it("Should revert when the author is already registered", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).register("alice2"))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyRegistered")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should store the pseudo of the author who registers", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await tweetchain.connect(alice).register("alice");

        const author = await tweetchain.authors(alice.address);
        expect(author.pseudo).to.equal("alice");
        expect(author.nbPosts).to.equal(0n);
      });

      it("Should emit AuthorRegistered with the author and the pseudo", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(alice).register("Alice"))
          .to.emit(tweetchain, "AuthorRegistered")
          .withArgs(alice.address, "Alice");
      });
    });
  });

  describe("changePseudo", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(alice).changePseudo("alice"))
          .to.be.revertedWithCustomError(tweetchain, "NotRegistered")
          .withArgs(alice.address);
      });

      it("Should revert when the new pseudo is empty", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(
          tweetchain.connect(alice).changePseudo(""),
        ).to.be.revertedWithCustomError(tweetchain, "EmptyPseudo");
      });

      it("Should revert when the new pseudo is longer than 12 characters", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).changePseudo("abcdefghijklm"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTooLong")
          .withArgs("abcdefghijklm");
      });

      it("Should revert when the new pseudo contains an invalid character", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).changePseudo("alice!"))
          .to.be.revertedWithCustomError(tweetchain, "InvalidPseudoCharacter")
          .withArgs("alice!");
      });

      it("Should revert when the new pseudo is already taken", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(tweetchain.connect(bob).changePseudo("ALICE"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTaken")
          .withArgs("ALICE");
      });
    });

    describe("effects", function () {
      it("Should store the new pseudo of the author", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).changePseudo("alice2");

        const author = await tweetchain.authors(alice.address);
        expect(author.pseudo).to.equal("alice2");
      });

      it("Should release the old pseudo so another author can take it", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(aliceFixture);
        await tweetchain.connect(alice).changePseudo("alice2");

        await tweetchain.connect(bob).register("alice");

        const author = await tweetchain.authors(bob.address);
        expect(author.pseudo).to.equal("alice");
      });

      it("Should allow an author to change only the case of their pseudo", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).changePseudo("Alice");

        const author = await tweetchain.authors(alice.address);
        expect(author.pseudo).to.equal("Alice");
        await expect(tweetchain.connect(bob).register("alice"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTaken")
          .withArgs("alice");
      });
    });
  });

  describe("getAuthorByPseudo", function () {
    describe("checks", function () {
      it("Should revert when the pseudo is empty", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.getAuthorByPseudo("")).to.be.revertedWithCustomError(
          tweetchain,
          "EmptyPseudo",
        );
      });

      it("Should revert when the pseudo is longer than 12 characters", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.getAuthorByPseudo("abcdefghijklm"))
          .to.be.revertedWithCustomError(tweetchain, "PseudoTooLong")
          .withArgs("abcdefghijklm");
      });

      it("Should revert when the pseudo contains an invalid character", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.getAuthorByPseudo("alice!"))
          .to.be.revertedWithCustomError(tweetchain, "InvalidPseudoCharacter")
          .withArgs("alice!");
      });
    });

    describe("effects", function () {
      it("Should return the address of the author who owns the pseudo", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        expect(await tweetchain.getAuthorByPseudo("alice")).to.equal(alice.address);
      });

      it("Should ignore the case of the pseudo", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        expect(await tweetchain.getAuthorByPseudo("ALICE")).to.equal(alice.address);
      });

      it("Should return the zero address for a free pseudo", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(aliceFixture);

        expect(await tweetchain.getAuthorByPseudo("bob")).to.equal(ethers.ZeroAddress);
      });

      it("Should follow a pseudo change", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).changePseudo("alice2");

        expect(await tweetchain.getAuthorByPseudo("alice")).to.equal(ethers.ZeroAddress);
        expect(await tweetchain.getAuthorByPseudo("alice2")).to.equal(alice.address);
      });

      it("Should keep the author when only the case of the pseudo changes", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).changePseudo("Alice");

        expect(await tweetchain.getAuthorByPseudo("alice")).to.equal(alice.address);
      });
    });
  });

  describe("createPost", function () {
    describe("checks", function () {
      it("Should accept a post of 640 bytes", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).createPost("a".repeat(640));

        expect(await tweetchain.getPostsCount()).to.equal(1n);
      });

      it("Should revert when the post is longer than 640 bytes", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).createPost("a".repeat(641)))
          .to.be.revertedWithCustomError(tweetchain, "PostTooLong")
          .withArgs(641n);
      });

      it("Should revert when the author is not registered", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(alice).createPost("hello"))
          .to.be.revertedWithCustomError(tweetchain, "NotRegistered")
          .withArgs(alice.address);
      });

      it("Should revert when the content is empty", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(
          tweetchain.connect(alice).createPost(""),
        ).to.be.revertedWithCustomError(tweetchain, "EmptyPost");
      });
    });

    describe("effects", function () {
      it("Should emit PostCreated with the id of the new post", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).createPost("hello"))
          .to.emit(tweetchain, "PostCreated")
          .withArgs(0n, alice.address, "hello", anyValue);
      });

      it("Should add the post to the posts array", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).createPost("hello");

        expect(await tweetchain.getPostsCount()).to.equal(1n);
      });

      it("Should emit the content of the post in PostCreated", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).createPost("hello chain"))
          .to.emit(tweetchain, "PostCreated")
          .withArgs(0n, alice.address, "hello chain", anyValue);
      });

      it("Should emit the timestamp of the block in PostCreated", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        const tx = await tweetchain.connect(alice).createPost("hello");

        const block = await ethers.provider.getBlock("latest");
        await expect(tx)
          .to.emit(tweetchain, "PostCreated")
          .withArgs(0n, alice.address, "hello", BigInt(block!.timestamp));
      });

      it("Should store the author of the post", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(alice).createPost("hello chain");

        const post = await tweetchain.getPost(0);
        expect(post.author).to.equal(alice.address);
      });

      it("Should increment the number of posts of the author", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await tweetchain.connect(alice).createPost("hello");
        await tweetchain.connect(alice).createPost("hello");
        await tweetchain.connect(bob).createPost("hello");

        expect((await tweetchain.authors(alice.address)).nbPosts).to.equal(2n);
        expect((await tweetchain.authors(bob.address)).nbPosts).to.equal(1n);
      });
    });
  });

  describe("getPost", function () {
    describe("checks", function () {
      it("Should revert when the post does not exist", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.getPost(99))
          .to.be.revertedWithCustomError(tweetchain, "PostNotFound")
          .withArgs(99n);
      });
    });

    describe("effects", function () {
      it("Should return the post with its author and no vote", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(alicePostFixture);

        const post = await tweetchain.getPost(0);

        expect(post.author).to.equal(alice.address);
        expect(post.nbLikes).to.equal(0n);
        expect(post.nbDislikes).to.equal(0n);
      });

      it("Should return a post that is not hidden by default", async function () {
        const { tweetchain } = await networkHelpers.loadFixture(alicePostFixture);

        const post = await tweetchain.getPost(0);

        expect(post.hidden).to.equal(false);
      });
    });
  });

  describe("likePost", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(tweetchain.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(tweetchain, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).likePost(0))
          .to.be.revertedWithCustomError(tweetchain, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the author already voted on the post", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(postFixture);
        await tweetchain.connect(bob).likePost(0);

        await expect(tweetchain.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyVoted")
          .withArgs(0n, bob.address);
        await expect(tweetchain.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyVoted")
          .withArgs(0n, bob.address);
      });
    });

    describe("effects", function () {
      it("Should increment the likes of the post", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(postFixture);

        await tweetchain.connect(bob).likePost(0);
        await tweetchain.connect(alice).likePost(0);

        expect((await tweetchain.getPost(0)).nbLikes).to.equal(2n);
      });

      it("Should emit PostLiked with the id and the voter", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(tweetchain.connect(bob).likePost(0))
          .to.emit(tweetchain, "PostLiked")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("dislikePost", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(tweetchain.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(tweetchain, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(alice).dislikePost(0))
          .to.be.revertedWithCustomError(tweetchain, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the author already voted on the post", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(postFixture);
        await tweetchain.connect(bob).dislikePost(0);

        await expect(tweetchain.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyVoted")
          .withArgs(0n, bob.address);
        await expect(tweetchain.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyVoted")
          .withArgs(0n, bob.address);
      });
    });

    describe("effects", function () {
      it("Should increment the dislikes of the post", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(postFixture);

        await tweetchain.connect(bob).dislikePost(0);

        const post = await tweetchain.getPost(0);
        expect(post.nbDislikes).to.equal(1n);
        expect(post.nbLikes).to.equal(0n);
      });

      it("Should emit PostDisliked with the id and the voter", async function () {
        const { tweetchain, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(tweetchain.connect(bob).dislikePost(0))
          .to.emit(tweetchain, "PostDisliked")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("promoteAdmin", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { tweetchain, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(tweetchain.connect(alice).promoteAdmin(bob.address))
          .to.be.revertedWithCustomError(tweetchain, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the author is already an admin", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(aliceFixture);
        await tweetchain.connect(owner).promoteAdmin(alice.address);

        await expect(tweetchain.connect(owner).promoteAdmin(alice.address))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyAdmin")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should let the owner promote a registered author to admin", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(aliceFixture);

        await tweetchain.connect(owner).promoteAdmin(alice.address);

        expect(await tweetchain.isAdmin(alice.address)).to.equal(true);
      });

      it("Should emit AdminPromoted with the admin and the owner", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(tweetchain.connect(owner).promoteAdmin(alice.address))
          .to.emit(tweetchain, "AdminPromoted")
          .withArgs(alice.address, owner.address);
      });

      it("Should let the owner promote an address that is not registered", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(deployFixture);

        await tweetchain.connect(owner).promoteAdmin(alice.address);

        expect(await tweetchain.isAdmin(alice.address)).to.equal(true);
      });
    });
  });

  describe("revokeAdmin", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { tweetchain, owner, alice, bob } = await networkHelpers.loadFixture(deployFixture);
        await tweetchain.connect(owner).promoteAdmin(alice.address);
        await tweetchain.connect(owner).promoteAdmin(bob.address);

        await expect(tweetchain.connect(alice).revokeAdmin(bob.address))
          .to.be.revertedWithCustomError(tweetchain, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the address is not an admin", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(owner).revokeAdmin(alice.address))
          .to.be.revertedWithCustomError(tweetchain, "NotAdmin")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should let the owner revoke an admin", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(deployFixture);
        await tweetchain.connect(owner).promoteAdmin(alice.address);

        await tweetchain.connect(owner).revokeAdmin(alice.address);

        expect(await tweetchain.isAdmin(alice.address)).to.equal(false);
      });

      it("Should emit AdminRevoked with the admin and the owner", async function () {
        const { tweetchain, owner, alice } = await networkHelpers.loadFixture(deployFixture);
        await tweetchain.connect(owner).promoteAdmin(alice.address);

        await expect(tweetchain.connect(owner).revokeAdmin(alice.address))
          .to.emit(tweetchain, "AdminRevoked")
          .withArgs(alice.address, owner.address);
      });

      it("Should remove the right to hide the posts of others", async function () {
        const { tweetchain, owner, bob } = await networkHelpers.loadFixture(alicePostFixture);
        await tweetchain.connect(owner).promoteAdmin(bob.address);
        await tweetchain.connect(owner).revokeAdmin(bob.address);

        await expect(tweetchain.connect(bob).hidePost(0))
          .to.be.revertedWithCustomError(tweetchain, "NotPostAuthorOrAdmin")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("hidePost", function () {
    describe("checks", function () {
      it("Should revert when the caller is neither the author nor an admin", async function () {
        const { tweetchain, bob, carol } = await networkHelpers.loadFixture(postFixture);

        await expect(tweetchain.connect(bob).hidePost(0))
          .to.be.revertedWithCustomError(tweetchain, "NotPostAuthorOrAdmin")
          .withArgs(0n, bob.address);
        await expect(tweetchain.connect(carol).hidePost(0))
          .to.be.revertedWithCustomError(tweetchain, "NotPostAuthorOrAdmin")
          .withArgs(0n, carol.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(tweetchain.connect(alice).hidePost(0))
          .to.be.revertedWithCustomError(tweetchain, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the post is already hidden", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(alicePostFixture);
        await tweetchain.connect(alice).hidePost(0);

        await expect(tweetchain.connect(alice).hidePost(0))
          .to.be.revertedWithCustomError(tweetchain, "AlreadyHidden")
          .withArgs(0n);
      });
    });

    describe("effects", function () {
      it("Should let the author hide their own post", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(alicePostFixture);

        await tweetchain.connect(alice).hidePost(0);

        expect((await tweetchain.getPost(0)).hidden).to.equal(true);
      });

      it("Should let an admin hide the post of another author", async function () {
        const { tweetchain, owner, alice, bob } = await networkHelpers.loadFixture(authorsFixture);
        await tweetchain.connect(owner).promoteAdmin(bob.address);
        await tweetchain.connect(alice).createPost("hello");

        await tweetchain.connect(bob).hidePost(0);

        expect((await tweetchain.getPost(0)).hidden).to.equal(true);
      });

      it("Should let the owner hide the post of another author", async function () {
        const { tweetchain, owner } = await networkHelpers.loadFixture(alicePostFixture);

        await tweetchain.connect(owner).hidePost(0);

        expect((await tweetchain.getPost(0)).hidden).to.equal(true);
      });

      it("Should emit PostHidden with the id and the caller", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(tweetchain.connect(alice).hidePost(0))
          .to.emit(tweetchain, "PostHidden")
          .withArgs(0n, alice.address);
      });

      it("Should not change the other posts", async function () {
        const { tweetchain, alice } = await networkHelpers.loadFixture(aliceFixture);
        await tweetchain.connect(alice).createPost("first");
        await tweetchain.connect(alice).createPost("second");

        await tweetchain.connect(alice).hidePost(1);

        expect((await tweetchain.getPost(0)).hidden).to.equal(false);
        expect((await tweetchain.getPost(1)).hidden).to.equal(true);
      });
    });
  });
});
