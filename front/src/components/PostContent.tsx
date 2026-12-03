import Link from "next/link";
import { splitHashtags } from "@/lib/hashtags";

// Le texte d'un post, avec chaque hashtag en lien vers sa page. Le lien garde la casse écrite
// mais vise le nom normalisé : #Web3 mène à /tag/web3.
export function PostContent({ content }: { content: string }) {
  return (
    <>
      {splitHashtags(content).map((part, index) =>
        part.name === undefined ? (
          <span key={index}>{part.text}</span>
        ) : (
          <Link
            key={index}
            href={`/tag/${part.name}`}
            className="font-medium text-sky-600 hover:underline dark:text-sky-400"
          >
            {part.text}
          </Link>
        ),
      )}
    </>
  );
}
