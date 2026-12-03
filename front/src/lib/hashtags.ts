// Règles des hashtags, identiques à celles du contrat Social (_extractHashtags) : un « # » en début
// de texte ou après un caractère qui n'est ni [A-Za-z0-9_] ni « # », suivi de [A-Za-z0-9_] avec
// au moins une lettre. Un hashtag collé à un caractère non ASCII (#café) est ignoré. Le nom est
// mis en minuscules ; il sert de clé dans le contrat (getHashtagPosts).

export const MAX_HASHTAGS_PER_POST = 5;
export const MAX_HASHTAG_LENGTH = 32;

export type ContentPart = { text: string; name?: string };

const WORD_CHAR = /[A-Za-z0-9_]/;
const LETTER = /[A-Za-z]/;
const NAME_PATTERN = /^[a-z0-9_]*[a-z][a-z0-9_]*$/;

function isNonAscii(char: string | undefined): boolean {
  return char !== undefined && char.charCodeAt(0) >= 0x80;
}

// Découpe le texte en morceaux : du texte simple, ou un hashtag (text tel qu'écrit, name normalisé).
export function splitHashtags(content: string): ContentPart[] {
  const parts: ContentPart[] = [];
  let plainStart = 0;
  let i = 0;

  while (i < content.length) {
    const previous = content[i - 1];
    const isStart =
      content[i] === "#" && (i === 0 || (!WORD_CHAR.test(previous) && previous !== "#"));
    if (!isStart) {
      i++;
      continue;
    }

    let end = i + 1;
    while (end < content.length && WORD_CHAR.test(content[end])) {
      end++;
    }
    const body = content.slice(i + 1, end);
    const isHashtag = body.length > 0 && LETTER.test(body) && !isNonAscii(content[end]);
    if (isHashtag) {
      if (i > plainStart) {
        parts.push({ text: content.slice(plainStart, i) });
      }
      parts.push({ text: content.slice(i, end), name: body.toLowerCase() });
      plainStart = end;
    }
    i = end;
  }

  if (plainStart < content.length) {
    parts.push({ text: content.slice(plainStart) });
  }
  return parts;
}

// Les hashtags distincts d'un texte, et ce que le contrat refuserait.
export function checkHashtags(content: string): {
  names: string[];
  tooMany: boolean;
  tooLong: boolean;
} {
  const tagged = splitHashtags(content).filter((part) => part.name !== undefined);
  const names = [...new Set(tagged.map((part) => part.name as string))];
  return {
    names,
    tooMany: names.length > MAX_HASHTAGS_PER_POST,
    tooLong: names.some((name) => name.length > MAX_HASHTAG_LENGTH),
  };
}

// Un nom de hashtag tel qu'utilisé dans l'URL /tag/<nom>, déjà mis en minuscules.
export function isValidHashtagName(name: string): boolean {
  return name.length <= MAX_HASHTAG_LENGTH && NAME_PATTERN.test(name);
}
