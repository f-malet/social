import { expect } from "chai";
import { network } from "hardhat";
import { anyValue } from "@nomicfoundation/hardhat-ethers-chai-matchers/withArgs";

const { ethers, networkHelpers } = await network.create();

// Un vrai CID IPFS v1 (base32) : la forme attendue par setAvatar.
const AVATAR_CID = "bafkreihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku";

async function deployFixture() {
  const [owner, alice, bob, carol] = await ethers.getSigners();
  const social = await ethers.deployContract("Social");
  return { social, owner, alice, bob, carol };
}

async function aliceFixture() {
  const context = await deployFixture();
  await context.social.connect(context.alice).register("alice");
  return context;
}

async function authorsFixture() {
  const context = await aliceFixture();
  await context.social.connect(context.bob).register("bob");
  return context;
}

async function alicePostFixture() {
  const context = await aliceFixture();
  await context.social.connect(context.alice).createPost("hello");
  return context;
}

async function postFixture() {
  const context = await authorsFixture();
  await context.social.connect(context.alice).createPost("hello");
  return context;
}

// Alice a publié le post 0, bob y a répondu (post 1).
async function replyFixture() {
  const context = await postFixture();
  await context.social.connect(context.bob).replyToPost(0, "hi alice");
  return context;
}

// Slot de stockage du début du tableau posts : on le cherche plutôt que de dépendre de l'ordre des variables.
async function postsBaseSlot(socialAddress: string, author: string): Promise<bigint> {
  for (let slot = 0n; slot < 20n; slot++) {
    const base = BigInt(ethers.keccak256(ethers.AbiCoder.defaultAbiCoder().encode(["uint256"], [slot])));
    const value = await ethers.provider.getStorage(socialAddress, base);
    if (value.toLowerCase().endsWith(author.slice(2).toLowerCase())) {
      return base;
    }
  }
  throw new Error("posts slot not found");
}

describe("Social", function () {
  describe("deployment", function () {
    describe("effects", function () {
      it("Should set the deployer as the owner", async function () {
        const { social, owner } = await networkHelpers.loadFixture(deployFixture);

        expect(await social.owner()).to.equal(owner.address);
      });

      it("Should make the deployer an admin", async function () {
        const { social, owner } = await networkHelpers.loadFixture(deployFixture);

        expect(await social.isAdmin(owner.address)).to.equal(true);
      });

      it("Should not make other addresses admin", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        expect(await social.isAdmin(alice.address)).to.equal(false);
      });

      it("Should start with no post", async function () {
        const { social } = await networkHelpers.loadFixture(deployFixture);

        expect(await social.getPostsCount()).to.equal(0n);
      });
    });
  });

  describe("register", function () {
    describe("checks", function () {
      it("Should revert when the pseudo is empty", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(
          social.connect(alice).register(""),
        ).to.be.revertedWithCustomError(social, "EmptyPseudo");
      });

      it("Should revert when the pseudo is already taken", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(bob).register("alice"))
          .to.be.revertedWithCustomError(social, "PseudoTaken")
          .withArgs("alice");
      });

      it("Should consider pseudos equal regardless of case", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(deployFixture);
        await social.connect(alice).register("Alice");

        await expect(social.connect(bob).register("ALICE"))
          .to.be.revertedWithCustomError(social, "PseudoTaken")
          .withArgs("ALICE");
        await expect(social.connect(carol).register("alice"))
          .to.be.revertedWithCustomError(social, "PseudoTaken")
          .withArgs("alice");
      });

      it("Should revert when the pseudo contains an invalid character", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);
        const invalidPseudos = ["alice!", "al ice", "alice-1", "a.b", "élodie"];

        for (const pseudo of invalidPseudos) {
          await expect(social.connect(alice).register(pseudo))
            .to.be.revertedWithCustomError(social, "InvalidPseudoCharacter")
            .withArgs(pseudo);
        }
      });

      it("Should accept a pseudo of 12 characters", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await social.connect(alice).register("abcdefghijkl");

        const author = await social.authors(alice.address);
        expect(author.pseudo).to.equal("abcdefghijkl");
      });

      it("Should revert when the pseudo is longer than 12 characters", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.connect(alice).register("abcdefghijklm"))
          .to.be.revertedWithCustomError(social, "PseudoTooLong")
          .withArgs("abcdefghijklm");
      });

      it("Should revert when the author is already registered", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).register("alice2"))
          .to.be.revertedWithCustomError(social, "AlreadyRegistered")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should store the pseudo of the author who registers", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await social.connect(alice).register("alice");

        const author = await social.authors(alice.address);
        expect(author.pseudo).to.equal("alice");
        expect(author.nbPosts).to.equal(0n);
      });

      it("Should emit AuthorRegistered with the author and the pseudo", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.connect(alice).register("Alice"))
          .to.emit(social, "AuthorRegistered")
          .withArgs(alice.address, "Alice");
      });
    });
  });

  describe("setAvatar", function () {
    describe("checks", function () {
      it("Should revert when the caller is not registered", async function () {
        const { social, bob } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(bob).setAvatar(AVATAR_CID))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the CID is longer than 100 characters", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        const cid = "a".repeat(101);

        await expect(social.connect(alice).setAvatar(cid))
          .to.be.revertedWithCustomError(social, "InvalidAvatarCid")
          .withArgs(cid);
      });

      it("Should revert when the CID contains anything but letters and digits", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        const invalidCids = ["../evil", "ipfs://bafy", "bafy abc", "bafy?x=1", "bafyé"];

        for (const cid of invalidCids) {
          await expect(social.connect(alice).setAvatar(cid))
            .to.be.revertedWithCustomError(social, "InvalidAvatarCid")
            .withArgs(cid);
        }
      });

      it("Should accept a CID of 100 characters", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        const cid = "a".repeat(100);

        await social.connect(alice).setAvatar(cid);

        expect(await social.avatars(alice.address)).to.equal(cid);
      });
    });

    describe("effects", function () {
      it("Should store the CID of the caller", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).setAvatar(AVATAR_CID);

        expect(await social.avatars(alice.address)).to.equal(AVATAR_CID);
      });

      it("Should replace the previous CID", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        await social.connect(alice).setAvatar(AVATAR_CID);

        await social.connect(alice).setAvatar("bafynew");

        expect(await social.avatars(alice.address)).to.equal("bafynew");
      });

      it("Should remove the avatar with an empty CID", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        await social.connect(alice).setAvatar(AVATAR_CID);

        await social.connect(alice).setAvatar("");

        expect(await social.avatars(alice.address)).to.equal("");
      });

      it("Should emit AvatarChanged with the author and the CID", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).setAvatar(AVATAR_CID))
          .to.emit(social, "AvatarChanged")
          .withArgs(alice.address, AVATAR_CID);
      });
    });
  });

  describe("getAvatars", function () {
    it("Should return the CIDs in the order of the addresses, empty without avatar", async function () {
      const { social, alice, bob, carol } = await networkHelpers.loadFixture(authorsFixture);
      await social.connect(bob).setAvatar(AVATAR_CID);

      expect(await social.getAvatars([bob.address, alice.address, carol.address])).to.deep.equal([
        AVATAR_CID,
        "",
        "",
      ]);
    });
  });

  describe("getAuthorByPseudo", function () {
    describe("checks", function () {
      it("Should revert when the pseudo is empty", async function () {
        const { social } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.getAuthorByPseudo("")).to.be.revertedWithCustomError(
          social,
          "EmptyPseudo",
        );
      });

      it("Should revert when the pseudo is longer than 12 characters", async function () {
        const { social } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.getAuthorByPseudo("abcdefghijklm"))
          .to.be.revertedWithCustomError(social, "PseudoTooLong")
          .withArgs("abcdefghijklm");
      });

      it("Should revert when the pseudo contains an invalid character", async function () {
        const { social } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.getAuthorByPseudo("alice!"))
          .to.be.revertedWithCustomError(social, "InvalidPseudoCharacter")
          .withArgs("alice!");
      });
    });

    describe("effects", function () {
      it("Should return the address of the author who owns the pseudo", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        expect(await social.getAuthorByPseudo("alice")).to.equal(alice.address);
      });

      it("Should ignore the case of the pseudo", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        expect(await social.getAuthorByPseudo("ALICE")).to.equal(alice.address);
      });

      it("Should return the zero address for a free pseudo", async function () {
        const { social } = await networkHelpers.loadFixture(aliceFixture);

        expect(await social.getAuthorByPseudo("bob")).to.equal(ethers.ZeroAddress);
      });
    });
  });

  describe("createPost", function () {
    describe("checks", function () {
      it("Should accept a post of 640 bytes", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("a".repeat(640));

        expect(await social.getPostsCount()).to.equal(1n);
      });

      it("Should revert when the post is longer than 640 bytes", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).createPost("a".repeat(641)))
          .to.be.revertedWithCustomError(social, "PostTooLong")
          .withArgs(641n);
      });

      it("Should revert when the author is not registered", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.connect(alice).createPost("hello"))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(alice.address);
      });

      it("Should revert when the content is empty", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(
          social.connect(alice).createPost(""),
        ).to.be.revertedWithCustomError(social, "EmptyPost");
      });
    });

    describe("effects", function () {
      it("Should emit PostCreated with the id of the new post", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).createPost("hello"))
          .to.emit(social, "PostCreated")
          .withArgs(0n, alice.address, "hello", anyValue);
      });

      it("Should add the post to the posts array", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("hello");

        expect(await social.getPostsCount()).to.equal(1n);
      });

      it("Should emit the content of the post in PostCreated", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).createPost("hello chain"))
          .to.emit(social, "PostCreated")
          .withArgs(0n, alice.address, "hello chain", anyValue);
      });

      it("Should emit the timestamp of the block in PostCreated", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        const tx = await social.connect(alice).createPost("hello");

        const block = await ethers.provider.getBlock("latest");
        await expect(tx)
          .to.emit(social, "PostCreated")
          .withArgs(0n, alice.address, "hello", BigInt(block!.timestamp));
      });

      it("Should store the author of the post", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("hello chain");

        const post = await social.getPost(0);
        expect(post.author).to.equal(alice.address);
      });

      it("Should increment the number of posts of the author", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await social.connect(alice).createPost("hello");
        await social.connect(alice).createPost("hello");
        await social.connect(bob).createPost("hello");

        expect((await social.authors(alice.address)).nbPosts).to.equal(2n);
        expect((await social.authors(bob.address)).nbPosts).to.equal(1n);
      });
    });

    describe("hashtags", function () {
      describe("checks", function () {
        it("Should revert when the post has more than 5 distinct hashtags", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await expect(social.connect(alice).createPost("#a #b #c #d #e #f"))
            .to.be.revertedWithCustomError(social, "TooManyHashtags")
            .withArgs(6n);
        });

        it("Should accept 5 distinct hashtags with duplicates", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#a #b #c #d #e #A #b #E");

          expect(await social.getHashtags(0, 10)).to.deep.equal(["a", "b", "c", "d", "e"]);
        });

        it("Should not count ignored hashtags in the limit", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#a #b #c #d #e #2026 #café");

          expect(await social.getHashtagsCount()).to.equal(5n);
        });

        it("Should revert when a hashtag is longer than 32 characters", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await expect(social.connect(alice).createPost(`hello #${"a".repeat(33)}`))
            .to.be.revertedWithCustomError(social, "HashtagTooLong")
            .withArgs(33n);
        });

        it("Should accept a hashtag of 32 characters", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost(`#${"a".repeat(32)}`);

          expect(await social.getHashtags(0, 10)).to.deep.equal(["a".repeat(32)]);
        });
      });

      describe("effects", function () {
        it("Should index the post under its lowercase hashtag", async function () {
          const { social, alice } = await networkHelpers.loadFixture(alicePostFixture);

          await social.connect(alice).createPost("gm #Web3");

          expect(await social.getHashtagPosts("web3", 0, 10)).to.deep.equal([1n]);
          expect(await social.getHashtagPostsCount("web3")).to.equal(1n);
        });

        it("Should append the post to an existing hashtag", async function () {
          const { social, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

          await social.connect(alice).createPost("#web3");
          await social.connect(bob).createPost("again #web3");

          expect(await social.getHashtagPosts("web3", 0, 10)).to.deep.equal([1n, 0n]);
          expect(await social.getHashtagsCount()).to.equal(1n);
        });

        it("Should list each new hashtag once, in order of creation", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#base then #alyra");
          await social.connect(alice).createPost("#web3 #base");

          expect(await social.getHashtags(0, 10)).to.deep.equal(["base", "alyra", "web3"]);
        });

        it("Should index a duplicated hashtag once per post, whatever its case", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#web3 #Web3 #WEB3 #base");

          expect(await social.getHashtagPosts("web3", 0, 10)).to.deep.equal([0n]);
          expect(await social.getHashtags(0, 10)).to.deep.equal(["web3", "base"]);
        });

        it("Should find hashtags at the start, after a new line and before punctuation", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#start\n#line, (#base) #web3!");

          expect(await social.getHashtags(0, 10)).to.deep.equal(["start", "line", "base", "web3"]);
        });

        it("Should accept digits and underscores in a hashtag with a letter", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#web3 #2026_bilan #_x");

          expect(await social.getHashtags(0, 10)).to.deep.equal(["web3", "2026_bilan", "_x"]);
        });

        it("Should ignore what is not a hashtag", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#2026 a#b ##x #café # #_ #é post #12");

          expect(await social.getHashtagsCount()).to.equal(0n);
        });

        it("Should store the timestamp of the post with the hashtag", async function () {
          const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

          await social.connect(alice).createPost("#web3");

          const block = await ethers.provider.getBlock("latest");
          expect(await social.countHashtagPostsSince("web3", block!.timestamp)).to.equal(1n);
          expect(await social.countHashtagPostsSince("web3", block!.timestamp + 1)).to.equal(0n);
        });

        it("Should report the gas used by createPost with and without hashtags", async function () {
          const { social, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

          await social.connect(bob).createPost("warm up the author counter #web3 #base");
          await social.connect(alice).createPost("warm up the author counter");
          const plain = await (await social.connect(alice).createPost("gm everyone")).wait();
          const existing = await (
            await social.connect(alice).createPost("gm #web3 #base")
          ).wait();
          const fresh = await (
            await social.connect(alice).createPost("gm #alyra #social #solidity #hardhat #viem")
          ).wait();

          console.log(
            `      gas: no hashtag ${plain!.gasUsed}, 2 existing hashtags ${existing!.gasUsed}, ` +
              `5 new hashtags ${fresh!.gasUsed}`,
          );
        });
      });
    });
  });

  describe("getHashtagPosts", function () {
    async function taggedPostsFixture() {
      const context = await aliceFixture();
      for (const content of ["#web3 a", "#web3 b", "#web3 c"]) {
        await context.social.connect(context.alice).createPost(content);
      }
      return context;
    }

    describe("effects", function () {
      it("Should return the ids from the newest to the oldest", async function () {
        const { social } = await networkHelpers.loadFixture(taggedPostsFixture);

        expect(await social.getHashtagPosts("web3", 0, 10)).to.deep.equal([2n, 1n, 0n]);
      });

      it("Should skip offset posts and return at most limit ids", async function () {
        const { social } = await networkHelpers.loadFixture(taggedPostsFixture);

        expect(await social.getHashtagPosts("web3", 1, 1)).to.deep.equal([1n]);
        expect(await social.getHashtagPosts("web3", 2, 10)).to.deep.equal([0n]);
      });

      it("Should return an empty list when the offset is past the end", async function () {
        const { social } = await networkHelpers.loadFixture(taggedPostsFixture);

        expect(await social.getHashtagPosts("web3", 3, 10)).to.deep.equal([]);
      });

      it("Should return nothing for an unknown hashtag", async function () {
        const { social } = await networkHelpers.loadFixture(taggedPostsFixture);

        expect(await social.getHashtagPosts("base", 0, 10)).to.deep.equal([]);
        expect(await social.getHashtagPostsCount("base")).to.equal(0n);
      });
    });
  });

  describe("getHashtags", function () {
    describe("effects", function () {
      it("Should skip offset hashtags and return at most limit names", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("#a #b #c");

        expect(await social.getHashtags(1, 1)).to.deep.equal(["b"]);
        expect(await social.getHashtags(2, 10)).to.deep.equal(["c"]);
      });

      it("Should return an empty list when the offset is past the end", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("#a");

        expect(await social.getHashtags(1, 10)).to.deep.equal([]);
      });
    });
  });

  describe("countHashtagPostsSince", function () {
    describe("effects", function () {
      it("Should only count the posts made since the given time", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(alice).createPost("old #web3");
        await networkHelpers.time.increase(8 * 24 * 60 * 60);
        await social.connect(alice).createPost("new #web3");
        await social.connect(alice).createPost("newer #web3");

        const now = await networkHelpers.time.latest();
        const sevenDaysAgo = now - 7 * 24 * 60 * 60;
        expect(await social.countHashtagPostsSince("web3", sevenDaysAgo)).to.equal(2n);
        expect(await social.countHashtagPostsSince("web3", 0)).to.equal(3n);
      });

      it("Should return 0 for an unknown hashtag", async function () {
        const { social } = await networkHelpers.loadFixture(aliceFixture);

        expect(await social.countHashtagPostsSince("web3", 0)).to.equal(0n);
      });
    });
  });

  describe("getPost", function () {
    describe("checks", function () {
      it("Should revert when the post does not exist", async function () {
        const { social } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.getPost(99))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(99n);
      });
    });

    describe("effects", function () {
      it("Should return the post with its author and no vote", async function () {
        const { social, alice } = await networkHelpers.loadFixture(alicePostFixture);

        const post = await social.getPost(0);

        expect(post.author).to.equal(alice.address);
        expect(post.nbLikes).to.equal(0n);
        expect(post.nbDislikes).to.equal(0n);
      });

      it("Should return a post that is not hidden by default", async function () {
        const { social } = await networkHelpers.loadFixture(alicePostFixture);

        const post = await social.getPost(0);

        expect(post.hidden).to.equal(false);
      });

      it("Should return a post with no repost", async function () {
        const { social } = await networkHelpers.loadFixture(alicePostFixture);

        const post = await social.getPost(0);

        expect(post.nbReposts).to.equal(0n);
      });
    });
  });

  describe("likePost", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { social, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(social.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).likePost(0))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the post is hidden", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(alice).hidePost(0);

        await expect(social.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(social, "CannotVoteHiddenPost")
          .withArgs(0n);
      });

      it("Should revert when the author already voted on the post", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(bob).likePost(0);

        await expect(social.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(social, "AlreadyVoted")
          .withArgs(0n, bob.address);
        await expect(social.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(social, "AlreadyVoted")
          .withArgs(0n, bob.address);
      });
    });

    describe("effects", function () {
      it("Should increment the likes of the post", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);

        await social.connect(bob).likePost(0);
        await social.connect(alice).likePost(0);

        expect((await social.getPost(0)).nbLikes).to.equal(2n);
      });

      it("Should emit PostLiked with the id and the voter", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).likePost(0))
          .to.emit(social, "PostLiked")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("dislikePost", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { social, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(social.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).dislikePost(0))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the post is hidden", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(alice).hidePost(0);

        await expect(social.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(social, "CannotVoteHiddenPost")
          .withArgs(0n);
      });

      it("Should revert when the author already voted on the post", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(bob).dislikePost(0);

        await expect(social.connect(bob).dislikePost(0))
          .to.be.revertedWithCustomError(social, "AlreadyVoted")
          .withArgs(0n, bob.address);
        await expect(social.connect(bob).likePost(0))
          .to.be.revertedWithCustomError(social, "AlreadyVoted")
          .withArgs(0n, bob.address);
      });
    });

    describe("effects", function () {
      it("Should increment the dislikes of the post", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await social.connect(bob).dislikePost(0);

        const post = await social.getPost(0);
        expect(post.nbDislikes).to.equal(1n);
        expect(post.nbLikes).to.equal(0n);
      });

      it("Should emit PostDisliked with the id and the voter", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).dislikePost(0))
          .to.emit(social, "PostDisliked")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("repostPost", function () {
    describe("checks", function () {
      it("Should revert when the reposter is not registered", async function () {
        const { social, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(social.connect(bob).repostPost(0))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).repostPost(0))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the author reposts their own post", async function () {
        const { social, alice } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(alice).repostPost(0))
          .to.be.revertedWithCustomError(social, "CannotRepostOwnPost")
          .withArgs(0n);
      });

      it("Should revert when the reposter already reposted the post", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(bob).repostPost(0);

        await expect(social.connect(bob).repostPost(0))
          .to.be.revertedWithCustomError(social, "AlreadyReposted")
          .withArgs(0n, bob.address);
      });

      it("Should revert when the post is hidden", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(alice).hidePost(0);

        await expect(social.connect(bob).repostPost(0))
          .to.be.revertedWithCustomError(social, "CannotRepostHiddenPost")
          .withArgs(0n);
      });
    });

    describe("effects", function () {
      it("Should increment the reposts of the post", async function () {
        const { social, bob, carol } = await networkHelpers.loadFixture(postFixture);
        await social.connect(carol).register("carol");

        await social.connect(bob).repostPost(0);
        await social.connect(carol).repostPost(0);

        expect((await social.getPost(0)).nbReposts).to.equal(2n);
      });

      it("Should record that the reposter reposted the post", async function () {
        const { social, bob, carol } = await networkHelpers.loadFixture(postFixture);

        await social.connect(bob).repostPost(0);

        expect(await social.hasReposted(0, bob.address)).to.equal(true);
        expect(await social.hasReposted(0, carol.address)).to.equal(false);
      });

      it("Should emit PostReposted with the id, the reposter and the block timestamp", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        const tx = await social.connect(bob).repostPost(0);

        const block = await ethers.provider.getBlock("latest");
        await expect(tx)
          .to.emit(social, "PostReposted")
          .withArgs(0n, bob.address, BigInt(block!.timestamp));
      });

      it("Should not change the votes, the visibility or the post count", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);

        await social.connect(bob).repostPost(0);

        const post = await social.getPost(0);
        expect(post.author).to.equal(alice.address);
        expect(post.nbLikes).to.equal(0n);
        expect(post.nbDislikes).to.equal(0n);
        expect(post.hidden).to.equal(false);
        expect(await social.getPostsCount()).to.equal(1n);
        expect((await social.authors(bob.address)).nbPosts).to.equal(0n);
      });

      it("Should still let the reposter vote on the post", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(bob).repostPost(0);

        await social.connect(bob).likePost(0);

        expect((await social.getPost(0)).nbLikes).to.equal(1n);
      });
    });
  });

  describe("promoteAdmin", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(authorsFixture);

        await expect(social.connect(alice).promoteAdmin(bob.address))
          .to.be.revertedWithCustomError(social, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the author is already an admin", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(aliceFixture);
        await social.connect(owner).promoteAdmin(alice.address);

        await expect(social.connect(owner).promoteAdmin(alice.address))
          .to.be.revertedWithCustomError(social, "AlreadyAdmin")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should let the owner promote a registered author to admin", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(aliceFixture);

        await social.connect(owner).promoteAdmin(alice.address);

        expect(await social.isAdmin(alice.address)).to.equal(true);
      });

      it("Should emit AdminPromoted with the admin and the owner", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(owner).promoteAdmin(alice.address))
          .to.emit(social, "AdminPromoted")
          .withArgs(alice.address, owner.address);
      });

      it("Should let the owner promote an address that is not registered", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(deployFixture);

        await social.connect(owner).promoteAdmin(alice.address);

        expect(await social.isAdmin(alice.address)).to.equal(true);
      });
    });
  });

  describe("revokeAdmin", function () {
    describe("checks", function () {
      it("Should revert when the caller is not the owner", async function () {
        const { social, owner, alice, bob } = await networkHelpers.loadFixture(deployFixture);
        await social.connect(owner).promoteAdmin(alice.address);
        await social.connect(owner).promoteAdmin(bob.address);

        await expect(social.connect(alice).revokeAdmin(bob.address))
          .to.be.revertedWithCustomError(social, "OwnableUnauthorizedAccount")
          .withArgs(alice.address);
      });

      it("Should revert when the address is not an admin", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.connect(owner).revokeAdmin(alice.address))
          .to.be.revertedWithCustomError(social, "NotAdmin")
          .withArgs(alice.address);
      });
    });

    describe("effects", function () {
      it("Should let the owner revoke an admin", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(deployFixture);
        await social.connect(owner).promoteAdmin(alice.address);

        await social.connect(owner).revokeAdmin(alice.address);

        expect(await social.isAdmin(alice.address)).to.equal(false);
      });

      it("Should emit AdminRevoked with the admin and the owner", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(deployFixture);
        await social.connect(owner).promoteAdmin(alice.address);

        await expect(social.connect(owner).revokeAdmin(alice.address))
          .to.emit(social, "AdminRevoked")
          .withArgs(alice.address, owner.address);
      });

      it("Should remove the right to hide the posts of others", async function () {
        const { social, owner, bob } = await networkHelpers.loadFixture(alicePostFixture);
        await social.connect(owner).promoteAdmin(bob.address);
        await social.connect(owner).revokeAdmin(bob.address);

        await expect(social.connect(bob).hidePost(0))
          .to.be.revertedWithCustomError(social, "NotPostAuthorOrAdmin")
          .withArgs(0n, bob.address);
      });
    });
  });

  describe("hidePost", function () {
    describe("checks", function () {
      it("Should revert when the caller is neither the author nor an admin", async function () {
        const { social, bob, carol } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).hidePost(0))
          .to.be.revertedWithCustomError(social, "NotPostAuthorOrAdmin")
          .withArgs(0n, bob.address);
        await expect(social.connect(carol).hidePost(0))
          .to.be.revertedWithCustomError(social, "NotPostAuthorOrAdmin")
          .withArgs(0n, carol.address);
      });

      it("Should revert when the post does not exist", async function () {
        const { social, alice } = await networkHelpers.loadFixture(deployFixture);

        await expect(social.connect(alice).hidePost(0))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the post is already hidden", async function () {
        const { social, alice } = await networkHelpers.loadFixture(alicePostFixture);
        await social.connect(alice).hidePost(0);

        await expect(social.connect(alice).hidePost(0))
          .to.be.revertedWithCustomError(social, "AlreadyHidden")
          .withArgs(0n);
      });
    });

    describe("effects", function () {
      it("Should let the author hide their own post", async function () {
        const { social, alice } = await networkHelpers.loadFixture(alicePostFixture);

        await social.connect(alice).hidePost(0);

        expect((await social.getPost(0)).hidden).to.equal(true);
      });

      it("Should let an admin hide the post of another author", async function () {
        const { social, owner, alice, bob } = await networkHelpers.loadFixture(authorsFixture);
        await social.connect(owner).promoteAdmin(bob.address);
        await social.connect(alice).createPost("hello");

        await social.connect(bob).hidePost(0);

        expect((await social.getPost(0)).hidden).to.equal(true);
      });

      it("Should let the owner hide the post of another author", async function () {
        const { social, owner } = await networkHelpers.loadFixture(alicePostFixture);

        await social.connect(owner).hidePost(0);

        expect((await social.getPost(0)).hidden).to.equal(true);
      });

      it("Should emit PostHidden with the id and the caller", async function () {
        const { social, alice } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(social.connect(alice).hidePost(0))
          .to.emit(social, "PostHidden")
          .withArgs(0n, alice.address);
      });

      it("Should not change the other posts", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);
        await social.connect(alice).createPost("first");
        await social.connect(alice).createPost("second");

        await social.connect(alice).hidePost(1);

        expect((await social.getPost(0)).hidden).to.equal(false);
        expect((await social.getPost(1)).hidden).to.equal(true);
      });
    });
  });

  describe("replyToPost", function () {
    describe("checks", function () {
      it("Should revert when the author is not registered", async function () {
        const { social, bob } = await networkHelpers.loadFixture(alicePostFixture);

        await expect(social.connect(bob).replyToPost(0, "hi"))
          .to.be.revertedWithCustomError(social, "NotRegistered")
          .withArgs(bob.address);
      });

      it("Should revert when the parent does not exist", async function () {
        const { social, alice } = await networkHelpers.loadFixture(aliceFixture);

        await expect(social.connect(alice).replyToPost(0, "hi"))
          .to.be.revertedWithCustomError(social, "PostNotFound")
          .withArgs(0n);
      });

      it("Should revert when the parent is itself a reply", async function () {
        const { social, alice } = await networkHelpers.loadFixture(replyFixture);

        await expect(social.connect(alice).replyToPost(1, "hi bob"))
          .to.be.revertedWithCustomError(social, "CannotReplyToReply")
          .withArgs(1n);
      });

      it("Should revert when the parent is hidden", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);
        await social.connect(alice).hidePost(0);

        await expect(social.connect(bob).replyToPost(0, "hi"))
          .to.be.revertedWithCustomError(social, "CannotReplyToHiddenPost")
          .withArgs(0n);
      });

      it("Should revert when the content is empty", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).replyToPost(0, "")).to.be.revertedWithCustomError(
          social,
          "EmptyPost",
        );
      });

      it("Should revert when the content is too long", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).replyToPost(0, "a".repeat(641)))
          .to.be.revertedWithCustomError(social, "PostTooLong")
          .withArgs(641n);
      });

      it("Should revert when the parent has the maximum number of replies", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);
        const socialAddress = await social.getAddress();
        const base = await postsBaseSlot(socialAddress, alice.address);
        // nbReplies occupe les 2 derniers octets du slot 0 du post.
        const slot0 = BigInt(await ethers.provider.getStorage(socialAddress, base));
        const full = slot0 | (0xffffn << 240n);
        await networkHelpers.setStorageAt(socialAddress, base, ethers.toBeHex(full, 32));
        expect((await social.getPost(0)).nbReplies).to.equal(65535n);

        await expect(social.connect(bob).replyToPost(0, "one too many"))
          .to.be.revertedWithCustomError(social, "TooManyReplies")
          .withArgs(0n);
      });
    });

    describe("effects", function () {
      it("Should store the reply as a post linked to its parent", async function () {
        const { social, bob } = await networkHelpers.loadFixture(replyFixture);

        const reply = await social.getPost(1);
        expect(await social.getPostsCount()).to.equal(2n);
        expect(reply.author).to.equal(bob.address);
        expect(reply.isReply).to.equal(true);
        expect(reply.parentId).to.equal(0n);
        expect(reply.hidden).to.equal(false);
      });

      it("Should count the reply on the parent and in the posts of the author", async function () {
        const { social, bob } = await networkHelpers.loadFixture(replyFixture);

        expect((await social.getPost(0)).nbReplies).to.equal(1n);
        expect((await social.authors(bob.address)).nbPosts).to.equal(1n);
      });

      it("Should not mark a standalone post as a reply", async function () {
        const { social } = await networkHelpers.loadFixture(replyFixture);

        const post = await social.getPost(0);
        expect(post.isReply).to.equal(false);
        expect(post.parentId).to.equal(0n);
      });

      it("Should emit PostCreated with the reply content", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await expect(social.connect(bob).replyToPost(0, "hi alice"))
          .to.emit(social, "PostCreated")
          .withArgs(1n, bob.address, "hi alice", anyValue);
      });

      it("Should index the hashtags of the reply", async function () {
        const { social, bob } = await networkHelpers.loadFixture(postFixture);

        await social.connect(bob).replyToPost(0, "me too #Web3");

        expect(await social.getHashtagPosts("web3", 0, 10)).to.deep.equal([1n]);
      });

      it("Should let an author reply to their own post", async function () {
        const { social, alice } = await networkHelpers.loadFixture(postFixture);

        await social.connect(alice).replyToPost(0, "and also");

        expect((await social.getPost(0)).nbReplies).to.equal(1n);
      });

      it("Should report the gas used by createPost and replyToPost", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(postFixture);

        const post = await (await social.connect(alice).createPost("plain post")).wait();
        const first = await (await social.connect(bob).replyToPost(0, "plain reply")).wait();
        const second = await (await social.connect(alice).replyToPost(0, "plain reply")).wait();

        console.log(
          `      gas: createPost ${post!.gasUsed}, first reply ${first!.gasUsed}, next reply ${second!.gasUsed}`,
        );
      });
    });
  });

  describe("getReplies", function () {
    async function threeRepliesFixture() {
      const context = await postFixture();
      const { social, alice, bob } = context;
      await social.connect(bob).replyToPost(0, "first");
      await social.connect(alice).createPost("other");
      await social.connect(alice).replyToPost(0, "second");
      await social.connect(bob).replyToPost(0, "third");
      return context;
    }

    it("Should revert when the post does not exist", async function () {
      const { social } = await networkHelpers.loadFixture(postFixture);

      await expect(social.getReplies(1, 0, 10))
        .to.be.revertedWithCustomError(social, "PostNotFound")
        .withArgs(1n);
    });

    it("Should return an empty list for a post without replies", async function () {
      const { social } = await networkHelpers.loadFixture(postFixture);

      expect(await social.getReplies(0, 0, 10)).to.deep.equal([]);
    });

    it("Should return the replies from the oldest to the newest", async function () {
      const { social } = await networkHelpers.loadFixture(threeRepliesFixture);

      expect(await social.getReplies(0, 0, 10)).to.deep.equal([1n, 3n, 4n]);
    });

    it("Should return a page of the replies", async function () {
      const { social } = await networkHelpers.loadFixture(threeRepliesFixture);

      expect(await social.getReplies(0, 1, 1)).to.deep.equal([3n]);
      expect(await social.getReplies(0, 2, 10)).to.deep.equal([4n]);
      expect(await social.getReplies(0, 3, 10)).to.deep.equal([]);
    });

    it("Should return an empty list when the parent is hidden", async function () {
      const { social, alice } = await networkHelpers.loadFixture(threeRepliesFixture);

      await social.connect(alice).hidePost(0);

      expect(await social.getReplies(0, 0, 10)).to.deep.equal([]);
      expect((await social.getPost(0)).nbReplies).to.equal(3n);
    });
  });

  describe("isPostHidden", function () {
    it("Should revert when the post does not exist", async function () {
      const { social } = await networkHelpers.loadFixture(postFixture);

      await expect(social.isPostHidden(1))
        .to.be.revertedWithCustomError(social, "PostNotFound")
        .withArgs(1n);
    });

    it("Should follow the hidden flag of a standalone post", async function () {
      const { social, alice } = await networkHelpers.loadFixture(postFixture);

      expect(await social.isPostHidden(0)).to.equal(false);
      await social.connect(alice).hidePost(0);
      expect(await social.isPostHidden(0)).to.equal(true);
    });

    it("Should consider a reply hidden when it is hidden itself", async function () {
      const { social, bob } = await networkHelpers.loadFixture(replyFixture);

      expect(await social.isPostHidden(1)).to.equal(false);
      await social.connect(bob).hidePost(1);
      expect(await social.isPostHidden(1)).to.equal(true);
      expect(await social.isPostHidden(0)).to.equal(false);
    });

    it("Should consider a reply hidden when its parent is hidden", async function () {
      const { social, alice } = await networkHelpers.loadFixture(replyFixture);

      await social.connect(alice).hidePost(0);

      expect(await social.isPostHidden(1)).to.equal(true);
      expect((await social.getPost(1)).hidden).to.equal(false);
    });
  });

  describe("replies under a hidden parent", function () {
    async function hiddenParentFixture() {
      const context = await replyFixture();
      await context.social.connect(context.alice).hidePost(0);
      return context;
    }

    it("Should refuse likes and dislikes", async function () {
      const { social, alice } = await networkHelpers.loadFixture(hiddenParentFixture);

      await expect(social.connect(alice).likePost(1))
        .to.be.revertedWithCustomError(social, "CannotVoteHiddenPost")
        .withArgs(1n);
      await expect(social.connect(alice).dislikePost(1))
        .to.be.revertedWithCustomError(social, "CannotVoteHiddenPost")
        .withArgs(1n);
    });

    it("Should refuse reposts", async function () {
      const { social, alice } = await networkHelpers.loadFixture(hiddenParentFixture);

      await expect(social.connect(alice).repostPost(1))
        .to.be.revertedWithCustomError(social, "CannotRepostHiddenPost")
        .withArgs(1n);
    });
  });

  describe("mentions", function () {
    // Alice, bob et carol sont inscrits ; personne n'a encore publié.
    async function mentionsFixture() {
      const context = await authorsFixture();
      await context.social.connect(context.carol).register("carol");
      return context;
    }

    // Les adresses mentionnées par une transaction, dans l'ordre des événements.
    async function mentionedUsers(
      social: Awaited<ReturnType<typeof mentionsFixture>>["social"],
      tx: { wait: () => Promise<unknown> },
    ): Promise<string[]> {
      const receipt = (await tx.wait()) as { logs: { topics: readonly string[]; data: string }[] };
      return receipt.logs
        .map((log) => social.interface.parseLog(log))
        .filter((event) => event?.name === "Mentioned")
        .map((event) => event!.args.user as string);
    }

    describe("checks", function () {
      it("Should accept 3 mentions", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("@bob @carol @nobody");

        expect(await mentionedUsers(social, tx)).to.deep.equal([bob.address, carol.address]);
      });

      it("Should revert with more than 3 mentions, unknown pseudos included", async function () {
        const { social, alice } = await networkHelpers.loadFixture(mentionsFixture);

        await expect(social.connect(alice).createPost("@bob @carol @nobody @ghost"))
          .to.be.revertedWithCustomError(social, "TooManyMentions")
          .withArgs(4n);
      });

      it("Should not count a duplicated mention twice in the limit", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("@bob @Bob @BOB @carol @nobody");

        expect(await mentionedUsers(social, tx)).to.deep.equal([bob.address, carol.address]);
      });

      it("Should not count ignored mentions in the limit", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social
          .connect(alice)
          .createPost(`@bob @carol @nobody a@b @ @bobé @${"a".repeat(13)}`);

        expect(await mentionedUsers(social, tx)).to.deep.equal([bob.address, carol.address]);
      });
    });

    describe("effects", function () {
      it("Should emit Mentioned with the post id and the mentioned author", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(mentionsFixture);

        await expect(social.connect(alice).createPost("gm @bob"))
          .to.emit(social, "Mentioned")
          .withArgs(0n, bob.address);
      });

      it("Should ignore the case of the pseudo", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("gm @BoB");

        expect(await mentionedUsers(social, tx)).to.deep.equal([bob.address]);
      });

      it("Should emit one event per mentioned author, in order of appearance", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("@carol then @bob, again @Carol");

        expect(await mentionedUsers(social, tx)).to.deep.equal([carol.address, bob.address]);
      });

      it("Should emit nothing for a pseudo nobody owns", async function () {
        const { social, alice } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("hello @nobody");

        expect(await mentionedUsers(social, tx)).to.deep.equal([]);
      });

      it("Should find mentions at the start, after a new line and before punctuation", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("@bob\n(@carol), @alice!");

        expect(await mentionedUsers(social, tx)).to.deep.equal([
          bob.address,
          carol.address,
          alice.address,
        ]);
      });

      it("Should ignore what is not a mention", async function () {
        const { social, alice } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social
          .connect(alice)
          .createPost(`mail bob@carol.com @ @@bob @bobé @${"bob".repeat(5)}`);

        expect(await mentionedUsers(social, tx)).to.deep.equal([]);
      });

      it("Should accept a mention of 12 characters", async function () {
        const { social, owner, alice } = await networkHelpers.loadFixture(mentionsFixture);
        await social.connect(owner).register("a".repeat(12));

        const tx = await social.connect(alice).createPost(`@${"A".repeat(12)}`);

        expect(await mentionedUsers(social, tx)).to.deep.equal([owner.address]);
      });

      it("Should emit Mentioned for a reply", async function () {
        const { social, alice, bob, carol } = await networkHelpers.loadFixture(mentionsFixture);
        await social.connect(alice).createPost("hello");

        await expect(social.connect(bob).replyToPost(0, "cc @carol"))
          .to.emit(social, "Mentioned")
          .withArgs(1n, carol.address);
      });

      it("Should handle hashtags and mentions in the same post", async function () {
        const { social, alice, bob } = await networkHelpers.loadFixture(mentionsFixture);

        const tx = await social.connect(alice).createPost("#web3 with @bob #base");

        expect(await mentionedUsers(social, tx)).to.deep.equal([bob.address]);
        expect(await social.getHashtags(0, 10)).to.deep.equal(["web3", "base"]);
      });

      it("Should report the gas used by createPost with mentions", async function () {
        const { social, alice } = await networkHelpers.loadFixture(mentionsFixture);

        await social.connect(alice).createPost("warm up the author counter");
        const plain = await (await social.connect(alice).createPost("gm everyone")).wait();
        const one = await (await social.connect(alice).createPost("gm @bob")).wait();
        const three = await (await social.connect(alice).createPost("gm @bob @carol @nobody")).wait();

        console.log(
          `      gas: no mention ${plain!.gasUsed}, 1 mention ${one!.gasUsed}, ` +
            `3 mentions (1 unknown) ${three!.gasUsed}`,
        );
      });
    });
  });
});
