"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import {
  checkTags,
  MAX_HASHTAG_LENGTH,
  MAX_HASHTAGS_PER_POST,
  MAX_MENTIONS_PER_POST,
} from "@/lib/tags";
import { MAX_POST_LENGTH } from "@/lib/pseudoRules";

// Sans parentId, publie un post autonome ; avec, une réponse à ce post.
export function ComposeForm({ parentId }: { parentId?: bigint }) {
  const [content, setContent] = useState("");
  const queryClient = useQueryClient();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  const length = [...content].length;
  // Le contrat refuserait ces posts : on bloque avant, pour ne pas faire signer pour rien.
  const tags = checkTags(content);
  const isValid =
    content.trim().length > 0 &&
    length <= MAX_POST_LENGTH &&
    !tags.tooManyHashtags &&
    !tags.hashtagTooLong &&
    !tags.tooManyMentions;
  const isBusy = isPending || receipt.isLoading;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid) {
      return;
    }
    const onSuccess = () => setContent("");
    if (parentId === undefined) {
      mutate({ ...socialContract, functionName: "createPost", args: [content] }, { onSuccess });
    } else {
      mutate(
        { ...socialContract, functionName: "replyToPost", args: [parentId, content] },
        { onSuccess },
      );
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-4"
    >
      <label htmlFor="content" className="sr-only">
        {parentId === undefined ? "Ton post" : "Ta réponse"}
      </label>
      <textarea
        id="content"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        rows={3}
        placeholder={parentId === undefined ? "Quoi de neuf sur la blockchain ?" : "Ta réponse…"}
        className="resize-none rounded-lg border border-line bg-transparent px-3 py-2"
      />
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span
            className={
              length > MAX_POST_LENGTH ? "text-sm text-danger" : "text-sm text-muted"
            }
          >
            {length}/{MAX_POST_LENGTH}
          </span>
          {tags.hashtags.length > 0 ? (
            <span
              className={tags.tooManyHashtags ? "text-sm text-danger" : "text-sm text-muted"}
            >
              {tags.hashtags.length}/{MAX_HASHTAGS_PER_POST} hashtags
            </span>
          ) : null}
          {tags.mentions.length > 0 ? (
            <span
              className={tags.tooManyMentions ? "text-sm text-danger" : "text-sm text-muted"}
            >
              {tags.mentions.length}/{MAX_MENTIONS_PER_POST} mentions
            </span>
          ) : null}
        </div>
        <button
          type="submit"
          disabled={!isValid || isBusy}
          className="btn-primary"
        >
          {isBusy ? "Publication…" : parentId === undefined ? "Publier" : "Répondre"}
        </button>
      </div>
      {tags.tooManyHashtags ? (
        <p className="text-sm text-danger">
          {MAX_HASHTAGS_PER_POST} hashtags au maximum par post.
        </p>
      ) : null}
      {tags.hashtagTooLong ? (
        <p className="text-sm text-danger">
          Un hashtag ne peut pas dépasser {MAX_HASHTAG_LENGTH} caractères.
        </p>
      ) : null}
      {tags.tooManyMentions ? (
        <p className="text-sm text-danger">
          {MAX_MENTIONS_PER_POST} mentions au maximum par post.
        </p>
      ) : null}
      {error ? (
        <p className="text-sm text-danger">{getContractErrorMessage(error)}</p>
      ) : null}
    </form>
  );
}
