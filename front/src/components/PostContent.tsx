import Link from "next/link";
import { splitContent } from "@/lib/tags";

const TAG_CLASSES = "font-medium text-sky-600 hover:underline dark:text-sky-400";

// Le texte d'un post, avec les hashtags et les mentions en liens. Le lien garde la casse écrite mais
// vise le nom normalisé : #Web3 mène à /tag/web3, @Alice à /u/alice. Un @pseudo libre mène à
// « Profil introuvable » : vérifier chaque pseudo coûterait une lecture de la chaîne par mention.
export function PostContent({ content }: { content: string }) {
  return (
    <>
      {splitContent(content).map((part, index) => {
        if (part.hashtag !== undefined) {
          return (
            <Link key={index} href={`/tag/${part.hashtag}`} className={TAG_CLASSES}>
              {part.text}
            </Link>
          );
        }
        if (part.mention !== undefined) {
          return (
            <Link key={index} href={`/u/${part.mention}`} className={TAG_CLASSES}>
              {part.text}
            </Link>
          );
        }
        return <span key={index}>{part.text}</span>;
      })}
    </>
  );
}
