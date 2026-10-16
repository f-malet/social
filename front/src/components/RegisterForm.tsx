"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { tweetchainContract } from "@/config/contract";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { MAX_PSEUDO_LENGTH, PSEUDO_PATTERN } from "@/lib/pseudoRules";

export function RegisterForm() {
  const [pseudo, setPseudo] = useState("");
  const queryClient = useQueryClient();
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  const isValid = PSEUDO_PATTERN.test(pseudo);
  const isBusy = isPending || receipt.isLoading;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid) {
      return;
    }
    mutate({
      ...tweetchainContract,
      functionName: "register",
      args: [pseudo],
    });
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900"
    >
      <label htmlFor="pseudo" className="font-medium text-zinc-950 dark:text-zinc-50">
        Choisis ton pseudo pour t&apos;inscrire
      </label>
      <div className="flex gap-2">
        <input
          id="pseudo"
          value={pseudo}
          onChange={(event) => setPseudo(event.target.value)}
          maxLength={MAX_PSEUDO_LENGTH}
          placeholder="alice"
          autoComplete="off"
          className="flex-1 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700"
        />
        <button
          type="submit"
          disabled={!isValid || isBusy}
          className="rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950"
        >
          {isBusy ? "Inscription…" : "S'inscrire"}
        </button>
      </div>
      <p className="text-xs text-zinc-500">
        1 à {MAX_PSEUDO_LENGTH} caractères : lettres, chiffres et _. La casse est ignorée.
      </p>
      {error ? (
        <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p>
      ) : null}
    </form>
  );
}
