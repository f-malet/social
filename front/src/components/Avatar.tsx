import type { Address } from "viem";

const AVATAR_STYLES = 6;

const SIZES = {
  sm: "size-8 text-sm",
  md: "size-11 text-lg",
  lg: "size-24 text-4xl",
};

// Pas d'image à héberger : un rond en dégradé avec l'initiale du pseudo. Le dégradé (avatar-1 à
// avatar-6, définis dans le thème) dépend de l'adresse, donc un compte garde toujours le même.
export function Avatar({
  address,
  pseudo,
  size = "md",
}: {
  address: Address;
  pseudo: string;
  size?: keyof typeof SIZES;
}) {
  const style = (parseInt(address.slice(-4), 16) % AVATAR_STYLES) + 1;
  return (
    <span aria-hidden="true" className={`avatar avatar-${style} ${SIZES[size]}`}>
      {pseudo.charAt(0) || "?"}
    </span>
  );
}
