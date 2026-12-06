// Règles des hashtags et des mentions, identiques à celles du contrat Social (_extractTags) : un
// « # » ou un « @ » en début de texte ou après un caractère qui n'est ni [A-Za-z0-9_] ni le même
// symbole, suivi de [A-Za-z0-9_]. Un hashtag contient au moins une lettre ; une mention fait au plus
// 12 caractères, comme un pseudo. Collé à un caractère non ASCII (#café, @bobé), le mot est ignoré.
// Les noms sont mis en minuscules : clé de getHashtagPosts pour un hashtag, pseudo pour une mention.

import { MAX_PSEUDO_LENGTH } from "@/lib/pseudoRules";

export const MAX_HASHTAGS_PER_POST = 5;
export const MAX_HASHTAG_LENGTH = 32;
export const MAX_MENTIONS_PER_POST = 3;

// Du texte simple, ou un hashtag / une mention : text tel qu'écrit, nom normalisé à côté.
export type ContentPart = { text: string; hashtag?: string; mention?: string };

const WORD_CHAR = /[A-Za-z0-9_]/;
const LETTER = /[A-Za-z]/;
const NAME_PATTERN = /^[a-z0-9_]*[a-z][a-z0-9_]*$/;

function isNonAscii(char: string | undefined): boolean {
  return char !== undefined && char.charCodeAt(0) >= 0x80;
}

export function splitContent(content: string): ContentPart[] {
  const parts: ContentPart[] = [];
  let plainStart = 0;
  let i = 0;

  while (i < content.length) {
    const marker = content[i];
    const previous = content[i - 1];
    const isStart =
      (marker === "#" || marker === "@") &&
      (i === 0 || (!WORD_CHAR.test(previous) && previous !== marker));
    if (!isStart) {
      i++;
      continue;
    }

    let end = i + 1;
    while (end < content.length && WORD_CHAR.test(content[end])) {
      end++;
    }
    const body = content.slice(i + 1, end);
    const isWord = body.length > 0 && !isNonAscii(content[end]);
    const isTag =
      isWord && (marker === "#" ? LETTER.test(body) : body.length <= MAX_PSEUDO_LENGTH);
    if (isTag) {
      if (i > plainStart) {
        parts.push({ text: content.slice(plainStart, i) });
      }
      const name = body.toLowerCase();
      parts.push(
        marker === "#"
          ? { text: content.slice(i, end), hashtag: name }
          : { text: content.slice(i, end), mention: name },
      );
      plainStart = end;
    }
    i = end;
  }

  if (plainStart < content.length) {
    parts.push({ text: content.slice(plainStart) });
  }
  return parts;
}

// Les hashtags et mentions distincts d'un texte, et ce que le contrat refuserait. Une mention compte
// dans la limite même si le pseudo n'existe pas, comme dans le contrat.
export function checkTags(content: string): {
  hashtags: string[];
  mentions: string[];
  tooManyHashtags: boolean;
  hashtagTooLong: boolean;
  tooManyMentions: boolean;
} {
  const parts = splitContent(content);
  const hashtags = [...new Set(parts.flatMap((part) => (part.hashtag ? [part.hashtag] : [])))];
  const mentions = [...new Set(parts.flatMap((part) => (part.mention ? [part.mention] : [])))];
  return {
    hashtags,
    mentions,
    tooManyHashtags: hashtags.length > MAX_HASHTAGS_PER_POST,
    hashtagTooLong: hashtags.some((name) => name.length > MAX_HASHTAG_LENGTH),
    tooManyMentions: mentions.length > MAX_MENTIONS_PER_POST,
  };
}

// Un nom de hashtag tel qu'utilisé dans l'URL /tag/<nom>, déjà mis en minuscules.
export function isValidHashtagName(name: string): boolean {
  return name.length <= MAX_HASHTAG_LENGTH && NAME_PATTERN.test(name);
}
