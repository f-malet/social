"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { tweetchainContract } from "@/config/contract";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { MAX_POST_LENGTH } from "@/lib/pseudoRules";

export function ComposeForm() {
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
  const isValid = content.trim().length > 0 && length <= MAX_POST_LENGTH;
  const isBusy = isPending || receipt.isLoading;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid) {
      return;
    }
    mutate(
      {
        ...tweetchainContract,
        functionName: "createPost",
        args: [content],
      },
      { onSuccess: () => setContent("") },
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <label htmlFor="content" className="sr-only">
        Ton post
      </label>
      <textarea
        id="content"
        value={content}
        onChange={(event) => setContent(event.target.value)}
        rows={3}
        placeholder="Quoi de neuf sur la blockchain ?"
        className="resize-none rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
      />
      <div className="flex items-center justify-between">
        <span
          className={
            length > MAX_POST_LENGTH ? "text-sm text-red-600" : "text-sm text-zinc-500"
          }
        >
          {length}/{MAX_POST_LENGTH}
        </span>
        <button
          type="submit"
          disabled={!isValid || isBusy}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isBusy ? "Publication…" : "Publier"}
        </button>
      </div>
      {error ? (
        <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>
      ) : null}
    </form>
  );
}
