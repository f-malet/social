"use client";

import { useQueryClient } from "@tanstack/react-query";
import { Camera, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import type { Address } from "viem";
import { useSignMessage, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { socialContract } from "@/config/socialContract";
import { avatarQueryKey, useAvatarCid } from "@/hooks/useAvatarCid";
import { AVATAR_TYPES, buildAvatarMessage } from "@/lib/avatarRules";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { resizeAvatar } from "@/lib/resizeAvatar";

type Step = "idle" | "preparing" | "signing" | "uploading" | "sending";

const STEP_LABELS: Record<Exclude<Step, "idle">, string> = {
  preparing: "Préparation de l'image…",
  signing: "Signature…",
  uploading: "Envoi sur IPFS…",
  sending: "Enregistrement…",
};

// Sur son propre profil : changer ou retirer sa photo. Trois étapes pour une nouvelle photo :
// signer un message (preuve pour la route API), déposer l'image sur IPFS via /api/avatar,
// puis enregistrer son CID dans Social (setAvatar), une transaction.
export function AvatarEditor({ address }: { address: Address }) {
  const [step, setStep] = useState<Step>("idle");
  const [error, setError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();
  const hasAvatar = (useAvatarCid(address).data ?? "") !== "";
  const { signMessageAsync } = useSignMessage();
  const { writeContractAsync, data: hash } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      queryClient.invalidateQueries({ queryKey: avatarQueryKey(address) });
    }
  }, [receipt.isSuccess, queryClient, address]);

  const isBusy = step !== "idle" || receipt.isLoading;

  async function setAvatar(cid: string) {
    setStep("sending");
    await writeContractAsync({ ...socialContract, functionName: "setAvatar", args: [cid] });
  }

  async function upload(file: File) {
    setStep("preparing");
    const image = await resizeAvatar(file);

    setStep("signing");
    const issuedAt = Math.floor(Date.now() / 1000);
    const signature = await signMessageAsync({ message: buildAvatarMessage(address, issuedAt) });

    setStep("uploading");
    const form = new FormData();
    form.append("file", image);
    form.append("address", address);
    form.append("signature", signature);
    form.append("issuedAt", String(issuedAt));
    const response = await fetch("/api/avatar", { method: "POST", body: form });
    const result = (await response.json()) as { cid?: string; error?: string };
    if (!response.ok || !result.cid) {
      throw new Error(result.error ?? "L'envoi de la photo a échoué.");
    }

    await setAvatar(result.cid);
  }

  async function run(action: () => Promise<void>) {
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(getContractErrorMessage(caught as Error));
    } finally {
      setStep("idle");
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Permet de rechoisir le même fichier après une erreur.
    event.target.value = "";
    if (file) {
      run(() => upload(file));
    }
  }

  const status =
    step !== "idle"
      ? STEP_LABELS[step]
      : receipt.isLoading
        ? "Confirmation…"
        : receipt.isSuccess
          ? "Photo enregistrée."
          : null;

  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex flex-wrap gap-2">
        <input
          ref={fileInput}
          type="file"
          accept={AVATAR_TYPES.join(",")}
          onChange={handleFile}
          className="hidden"
        />
        <button
          type="button"
          disabled={isBusy}
          onClick={() => fileInput.current?.click()}
          className="btn-secondary flex items-center gap-2"
        >
          <Camera className="size-4" aria-hidden />
          {hasAvatar ? "Changer la photo" : "Ajouter une photo"}
        </button>
        {hasAvatar ? (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => run(() => setAvatar(""))}
            className="btn-secondary flex items-center gap-2"
          >
            <Trash2 className="size-4" aria-hidden />
            Retirer
          </button>
        ) : null}
      </div>
      {status ? <p className="text-xs text-muted">{status}</p> : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
