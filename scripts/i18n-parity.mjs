// @ts-check
/**
 * ICU-argument and rich-tag parity of one message across locales (core
 * WUI-23): the German source and its translation must name the same
 * arguments with the same type (`{count, plural, …}`, `{name}`) and the same
 * rich tags (`<b>…</b>`), or the translation renders a raw placeholder or
 * drops a link. A small reader of the ICU MessageFormat syntax next-intl
 * uses; no dependency.
 */

const SELECT_TYPES = new Set(["plural", "selectordinal", "select"]);
const TAG_RE = /^<(\/?)([A-Za-z][\w-]*)\s*(\/?)>/;
const QUOTABLE = new Set(["{", "}", "#", "<", ">", "|"]);

/**
 * @typedef {{ args: Set<string>, tags: Set<string>, errors: string[] }} Shape
 */

/**
 * The arguments (`name:type`, type empty for a plain `{name}`) and rich tags
 * of a message, with what could not be read.
 * @param {string} text
 * @returns {Shape}
 */
export function messageShape(text) {
  /** @type {Shape} */
  const shape = { args: new Set(), tags: new Set(), errors: [] };
  /** Opening tags; one counts once its closing tag is seen too. */
  const opened = new Set();
  let at = 0;

  /** @param {string} message */
  const fail = (message) => {
    shape.errors.push(`${message} at ${String(at)}`);
    at = text.length;
  };

  const skipSpace = () => {
    while (at < text.length && /\s/.test(text[at] ?? "")) at += 1;
  };

  /** Reads up to (not including) one of `stops`. @param {string} stops */
  const word = (stops) => {
    const start = at;
    while (at < text.length && !stops.includes(text[at] ?? "")) at += 1;
    return text.slice(start, at).trim();
  };

  /** An argument after its `{`, up to and including its `}`. */
  const argument = () => {
    const name = word(",}");
    if (at >= text.length) return fail(`unclosed argument "${name}"`);
    if (!name) return fail("argument without a name");
    if (text[at] === "}") {
      at += 1;
      shape.args.add(`${name}:`);
      return undefined;
    }
    at += 1; // ","
    const type = word(",}");
    shape.args.add(`${name}:${type}`);
    if (at >= text.length) return fail(`unclosed argument "${name}"`);
    if (text[at] === "}") {
      at += 1;
      return undefined;
    }
    at += 1; // ","
    if (!SELECT_TYPES.has(type)) {
      // A style (`number, ::currency/EUR`): skip to the matching brace.
      let depth = 1;
      while (at < text.length && depth > 0) {
        if (text[at] === "{") depth += 1;
        if (text[at] === "}") depth -= 1;
        at += 1;
      }
      if (depth > 0) fail(`unclosed argument "${name}"`);
      return undefined;
    }
    for (;;) {
      skipSpace();
      if (text[at] === "}") {
        at += 1;
        return undefined;
      }
      const selector = word("{}");
      if (text[at] !== "{" || !selector) {
        return fail(`option of "${name}" without a message`);
      }
      at += 1;
      body(true);
      if (text[at - 1] !== "}") return fail(`unclosed option of "${name}"`);
    }
  };

  /** A `<` in text: a tag, or a plain character. */
  const tagAt = () => {
    const tag = TAG_RE.exec(text.slice(at));
    if (!tag) {
      at += 1;
      return;
    }
    const name = tag[2] ?? "";
    // `</b>` closes a rich tag and `<br/>` stands alone; a lone `<scope>` is
    // text (next-intl would refuse it as a tag).
    if (tag[1] || tag[3]) shape.tags.add(name);
    else opened.add(name);
    at += tag[0].length;
  };

  /** A message body; nested ones end after their closing `}`. @param {boolean} nested */
  const body = (nested) => {
    while (at < text.length) {
      const char = text[at];
      if (char === "'") {
        const next = text[at + 1];
        if (next === "'") {
          at += 2;
        } else if (next !== undefined && QUOTABLE.has(next)) {
          const end = text.indexOf("'", at + 1);
          at = end === -1 ? text.length : end + 1;
        } else {
          at += 1;
        }
      } else if (char === "{") {
        at += 1;
        argument();
      } else if (char === "}") {
        if (!nested) return fail("unmatched }");
        at += 1;
        return undefined;
      } else if (char === "<") {
        tagAt();
      } else {
        at += 1;
      }
    }
    if (nested) fail("unclosed option");
    return undefined;
  };

  body(false);
  for (const name of shape.tags) {
    if (!opened.has(name) && !text.includes(`<${name}/>`)) {
      shape.errors.push(`</${name}> closes no tag`);
    }
  }
  return shape;
}

/**
 * What differs between the source message and a translation, as lines; empty
 * when both name the same arguments and tags.
 * @param {string} source
 * @param {string} translation
 * @returns {string[]}
 */
export function parityProblems(source, translation) {
  const a = messageShape(source);
  const b = messageShape(translation);
  /** @type {string[]} */
  const problems = [...b.errors.map((error) => `cannot be read: ${error}`)];
  /** @param {Set<string>} from @param {Set<string>} to */
  const minus = (from, to) => [...from].filter((item) => !to.has(item)).sort();
  /** @param {string} arg */
  const show = (arg) => {
    const [name, type] = arg.split(":");
    return type ? `{${name ?? ""}, ${type}}` : `{${name ?? ""}}`;
  };
  /** @param {Set<string>} args */
  const byName = (args) =>
    new Map([...args].map((arg) => [arg.split(":")[0] ?? "", arg]));
  const sourceArgs = byName(a.args);
  const translatedArgs = byName(b.args);
  // A translation may drop a plural the source needs (`{count} more`), so
  // the type counts only where both state one.
  const missingArgs = [...sourceArgs]
    .filter(([name]) => !translatedArgs.has(name))
    .map(([, arg]) => arg);
  const extraArgs = [...translatedArgs]
    .filter(([name]) => !sourceArgs.has(name))
    .map(([, arg]) => arg);
  for (const [name, arg] of sourceArgs) {
    const other = translatedArgs.get(name);
    const [, type] = arg.split(":");
    const [, otherType] = (other ?? "").split(":");
    if (other && type && otherType && type !== otherType) {
      problems.push(`has ${show(other)} where the source has ${show(arg)}`);
    }
  }
  const missingTags = minus(a.tags, b.tags);
  const extraTags = minus(b.tags, a.tags);
  if (missingArgs.length > 0) {
    problems.push(`lacks ${missingArgs.map(show).join(", ")}`);
  }
  if (extraArgs.length > 0) {
    problems.push(`adds ${extraArgs.map(show).join(", ")}`);
  }
  if (missingTags.length > 0) {
    problems.push(`lacks <${missingTags.join(">, <")}>`);
  }
  if (extraTags.length > 0) {
    problems.push(`adds <${extraTags.join(">, <")}>`);
  }
  return problems;
}
