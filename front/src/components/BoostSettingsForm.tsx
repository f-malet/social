"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { isAddressEqual } from "viem";
import { useAccount, useReadContracts, useWaitForTransactionReceipt, useWriteContract } from "wagmi";
import { boostsContract } from "@/config/boostsContract";
import { useBoostSettings } from "@/hooks/useBoostSettings";
import { formatDuration } from "@/lib/formatDuration";
import { formatTokenAmount } from "@/lib/formatTokenAmount";
import { getContractErrorMessage } from "@/lib/getContractErrorMessage";
import { getReadErrorMessage } from "@/lib/getReadErrorMessage";
import { ONE_SOC } from "@/lib/socPrice";

const INPUT_CLASSES =
  "w-32 rounded-lg border border-zinc-300 bg-transparent px-3 py-2 dark:border-zinc-700";
const BUTTON_CLASSES =
  "rounded-lg bg-zinc-950 px-4 py-2 font-medium text-white disabled:opacity-40 dark:bg-zinc-50 dark:text-zinc-950";
const ONE_HOUR = 3600n;

// Un nombre entier positif, sinon null.
function parseWholeNumber(text: string): bigint | null {
  return /^\d{1,6}$/.test(text.trim()) ? BigInt(text.trim()) : null;
}

type Setting = {
  id: string;
  label: string;
  unit: string;
  // Valeur saisie (en SOC ou en heures) → valeur du contrat (en unités de SOC ou en secondes).
  scale: bigint;
  min: bigint;
  max: bigint;
  current: bigint;
  format: (value: bigint) => string;
  functionName: "setBoostPrice" | "setBoostDuration";
};

// Une transaction par réglage : le prix et la durée se changent indépendamment.
function SettingForm({ setting }: { setting: Setting }) {
  const { chainId } = useAccount();
  const queryClient = useQueryClient();
  const [text, setText] = useState("");
  const { mutate, data: hash, isPending, error } = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash });

  useEffect(() => {
    if (receipt.isSuccess) {
      // Le prix et la durée sont lus par chaque bouton 🚀 : on relit tout.
      queryClient.invalidateQueries();
    }
  }, [receipt.isSuccess, queryClient]);

  const typed = parseWholeNumber(text);
  const value = typed === null ? null : typed * setting.scale;
  const isOutOfRange = value !== null && (value < setting.min || value > setting.max);
  const isBusy = isPending || receipt.isLoading;
  const canSave =
    chainId === boostsContract.chainId &&
    value !== null &&
    !isOutOfRange &&
    value !== setting.current &&
    !isBusy;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSave || value === null) {
      return;
    }
    mutate(
      { ...boostsContract, functionName: setting.functionName, args: [value] },
      { onSuccess: () => setText("") },
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={setting.id} className="w-20 text-sm text-zinc-500">
          {setting.label}
        </label>
        <input
          id={setting.id}
          inputMode="numeric"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={`${setting.min / setting.scale} à ${setting.max / setting.scale}`}
          className={INPUT_CLASSES}
        />
        <span className="text-sm text-zinc-500">{setting.unit}</span>
        <button type="submit" disabled={!canSave} className={BUTTON_CLASSES}>
          {isBusy ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      {text.trim() !== "" && typed === null ? (
        <p className="text-sm text-red-600">Un nombre entier.</p>
      ) : null}
      {isOutOfRange ? (
        <p className="text-sm text-red-600">
          Entre {setting.format(setting.min)} et {setting.format(setting.max)}.
        </p>
      ) : null}
      {error ? <p className="text-sm text-red-600">{getContractErrorMessage(error)}</p> : null}
    </form>
  );
}

// Réglage du prix et de la durée des mises en avant, réservé à l'owner de Boosts.
// Bornes vérifiées ici et par le contrat ; les mises en avant en cours ne changent pas.
export function BoostSettingsForm() {
  const { address } = useAccount();
  const { price, duration, error: settingsError } = useBoostSettings();
  const bounds = useReadContracts({
    contracts: [
      { ...boostsContract, functionName: "MIN_BOOST_PRICE" },
      { ...boostsContract, functionName: "MAX_BOOST_PRICE" },
      { ...boostsContract, functionName: "MIN_BOOST_DURATION" },
      { ...boostsContract, functionName: "MAX_BOOST_DURATION" },
      { ...boostsContract, functionName: "owner" },
    ],
    allowFailure: false,
  });

  if (price === undefined || duration === undefined || bounds.data === undefined) {
    const readError = settingsError ?? bounds.error;
    return readError ? (
      <p className="text-sm text-red-600">{getReadErrorMessage(readError)}</p>
    ) : (
      <p className="text-sm text-zinc-500">Chargement des mises en avant…</p>
    );
  }

  const [minPrice, maxPrice, minDuration, maxDuration, owner] = bounds.data;
  const isOwner = address !== undefined && isAddressEqual(address, owner);
  const formatSoc = (value: bigint) => `${formatTokenAmount(value, 18, 0)} SOC`;

  return (
    <div className="flex flex-col gap-2">
      <h2 className="font-medium text-zinc-950 dark:text-zinc-50">Mises en avant</h2>
      <p className="text-sm text-zinc-500">
        Actuellement <span className="font-semibold">{formatSoc(price)}</span> brûlés pour{" "}
        <span className="font-semibold">{formatDuration(duration)}</span> en tête du fil. Le
        changement ne vaut que pour les mises en avant suivantes.
      </p>
      {isOwner ? (
        <>
          <SettingForm
            setting={{
              id: "boost-price",
              label: "Prix",
              unit: "SOC",
              scale: ONE_SOC,
              min: minPrice,
              max: maxPrice,
              current: price,
              format: formatSoc,
              functionName: "setBoostPrice",
            }}
          />
          <SettingForm
            setting={{
              id: "boost-duration",
              label: "Durée",
              unit: "heures",
              scale: ONE_HOUR,
              min: minDuration,
              max: maxDuration,
              current: duration,
              format: formatDuration,
              functionName: "setBoostDuration",
            }}
          />
        </>
      ) : (
        <p className="text-sm text-zinc-500">Seul le propriétaire du contrat Boosts peut les changer.</p>
      )}
    </div>
  );
}
