import { AVATAR_SIZE_PX } from "@/lib/avatarRules";

// Recadre la photo en carré (au centre) et la réduit en 256 × 256 dans le navigateur, avant l'envoi :
// quelques dizaines de Ko au lieu de plusieurs Mo, et rien d'autre que l'image n'est transmis
// (les métadonnées EXIF, dont la position GPS d'une photo de téléphone, disparaissent).
export async function resizeAvatar(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_SIZE_PX;
  canvas.height = AVATAR_SIZE_PX;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D unavailable");
  }
  context.drawImage(
    bitmap,
    (bitmap.width - side) / 2,
    (bitmap.height - side) / 2,
    side,
    side,
    0,
    0,
    AVATAR_SIZE_PX,
    AVATAR_SIZE_PX,
  );
  bitmap.close();

  // WebP si le navigateur sait l'encoder, sinon toBlob renvoie du PNG (accepté aussi par la route).
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Image encoding failed"))),
      "image/webp",
      0.85,
    );
  });
}
