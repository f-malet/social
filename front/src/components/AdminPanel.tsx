"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAddress, zeroAddress } from "viem";
import type { Address } from "viem";
import { useAccount, usePublicClient, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { BoostSettingsForm } from "@/components/BoostSettingsForm";
import { DonationFeeForm } from "@/components/DonationFeeForm";
import { RefreshErrorNotice } from "@/components/RefreshErrorNotice";
import { socialContract } from "@/config/socialContract";
import { useAdmins } from "@/hooks/useAdmins";
import { useIsOwner } from "@/hooks/useIsOwner";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { PSEUDO_PATTERN } from "@/lib/pseudoRules";
import { shortAddress } from "@/lib/shortAddress";

const PANEL_CLASSES =
  "flex flex-col gap-3 rounded-xl border border-line bg-surface p-4";
// Une transaction de gestion des admins : promotion ou retrait, puis relecture de la liste
// et des droits (le bouton « Masquer » dépend de isAdmin).
function useAdminWrite() {
  const queryClient = useQueryClient();
  const { mutate, data: hash, isPending, error, reset } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  return { mutate, error, reset, isBusy: isPending || receipt.isLoading };
}

function PromoteForm() {
  const { chainId } = useAccount();
  const publicClient = usePublicClient({ chainId: socialContract.chainId });
  const [target, setTarget] = useState("");
  const [lookupError, setLookupError] = useState<string | null>(null);
  const { mutate, error, reset, isBusy } = useAdminWrite();

  const value = target.trim();
  const isValid = isAddress(value) || PSEUDO_PATTERN.test(value);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValid || publicClient === undefined) {
      return;
    }
    setLookupError(null);
    reset();
    // Un pseudo est résolu en adresse, sans tenir compte de la casse, comme les profils.
    let user: Address = value as Address;
    if (!isAddress(value)) {
      user = await publicClient.readContract({
        ...socialContract,
        functionName: "getAuthorByPseudo",
        args: [value],
      });
      if (user === zeroAddress) {
        setLookupError(`Aucun compte inscrit avec le pseudo @${value}.`);
        return;
      }
    }
    mutate(
      { ...socialContract, functionName: "promoteAdmin", args: [user] },
      { onSuccess: () => setTarget("") },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-2">
      <h2 className="font-medium text-fg">Ajouter un admin</h2>
      <div className="flex gap-2">
        <label htmlFor="admin-target" className="sr-only">
          Pseudo ou adresse
        </label>
        <input
          id="admin-target"
          value={target}
          onChange={(event) => setTarget(event.target.value)}
          placeholder="Pseudo ou adresse 0x…"
          className="flex-1 input"
        />
        <button
          type="submit"
          disabled={!isValid || isBusy || chainId !== socialContract.chainId}
          className="btn-primary"
        >
          {isBusy ? "Ajout…" : "Promouvoir"}
        </button>
      </div>
      {lookupError ? <p className="text-sm text-danger">{lookupError}</p> : null}
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </form>
  );
}

function RevokeButton({ user }: { user: Address }) {
  const { chainId } = useAccount();
  const { mutate, error, isBusy } = useAdminWrite();

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={isBusy || chainId !== socialContract.chainId}
        onClick={() => mutate({ ...socialContract, functionName: "revokeAdmin", args: [user] })}
        className="rounded-lg border border-line px-2 py-1 text-sm text-muted hover:bg-surface-hover disabled:opacity-40"
      >
        {isBusy ? "Retrait…" : "Retirer"}
      </button>
      {error ? <p className="text-sm text-danger">{getContractErrorMessage(error)}</p> : null}
    </div>
  );
}

function AdminList() {
  const admins = useAdmins();

  if (admins.isPending) {
    return <p className="text-muted">Chargement des admins…</p>;
  }
  if (admins.data === undefined) {
    return <p className="text-danger">{getReadErrorMessage(admins.error)}</p>;
  }

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-medium text-fg">Admins actuels</h2>
      <RefreshErrorNotice error={admins.error} />
      {admins.data.length === 0 ? (
        <p className="text-sm text-muted">Aucun admin.</p>
      ) : (
        <ul className="flex flex-col divide-y divide-line">
          {admins.data.map((admin) => (
            <li key={admin.address} className="flex items-center justify-between gap-3 py-2">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="font-semibold text-fg">
                  {admin.pseudo ? `@${admin.pseudo}` : "(non inscrit)"}
                </span>
                <span className="font-mono text-xs text-muted" title={admin.address}>
                  {shortAddress(admin.address)}
                </span>
                {admin.isOwner ? <span className="text-xs text-muted">propriétaire</span> : null}
              </div>
              <RevokeButton user={admin.address} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Page réservée à l'owner de Social : seul lui peut promouvoir ou retirer des admins.
// Les admins peuvent masquer n'importe quel post.
export function AdminPanel() {
  const { address } = useAccount();
  const { isOwner, isPending } = useIsOwner();

  if (address === undefined) {
    return <p className="text-muted">Connecte le wallet propriétaire pour gérer les admins.</p>;
  }
  if (isPending) {
    return <p className="text-muted">Chargement…</p>;
  }
  if (!isOwner) {
    return <p className="text-muted">Cette page est réservée au propriétaire du contrat.</p>;
  }

  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="text-2xl font-semibold text-fg">Administration</h1>
        <p className="text-sm text-muted">
          Les admins peuvent masquer n&apos;importe quel post. Seul le propriétaire des contrats
          les nomme ou les retire, et règle les paramètres ci-dessous.
        </p>
      </div>
      <div className={PANEL_CLASSES}>
        <AdminList />
      </div>
      <div className={PANEL_CLASSES}>
        <PromoteForm />
      </div>
      <div className={PANEL_CLASSES}>
        <DonationFeeForm />
      </div>
      <div className={PANEL_CLASSES}>
        <BoostSettingsForm />
      </div>
    </section>
  );
}
