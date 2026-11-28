const SUPERSCRIPTS: Record<string, string> = {
  "0": "\u2070", "1": "\u00B9", "2": "\u00B2", "3": "\u00B3", "4": "\u2074",
  "5": "\u2075", "6": "\u2076", "7": "\u2077", "8": "\u2078", "9": "\u2079",
  "n": "\u207F", "i": "\u2071", "+": "\u207A", "-": "\u207B",
};

const SUBSCRIPTS: Record<string, string> = {
  "0": "\u2080", "1": "\u2081", "2": "\u2082", "3": "\u2083", "4": "\u2084",
  "5": "\u2085", "6": "\u2086", "7": "\u2087", "8": "\u2088", "9": "\u2089",
  "i": "\u1D62", "j": "\u2C7C", "n": "\u2099", "k": "\u2096",
};

export function formatProblemMath(text: string): string {
  let out = text.replace(/\$\$([\s\S]+?)\$\$/g, "$1").replace(/\$([^$\n]+?)\$/g, "$1");
  out = out
    .replace(/\\le\b/g, "\u2264")
    .replace(/\\ge\b/g, "\u2265")
    .replace(/\\neq\b/g, "\u2260")
    .replace(/\\dots\b/g, "\u2026")
    .replace(/\\cdots\b/g, "\u22EF")
    .replace(/\\cdot\b/g, "\u00B7")
    .replace(/\\times\b/g, "\u00D7")
    .replace(/\\infty\b/g, "\u221E")
    .replace(/\\pm\b/g, "\u00B1");

  out = out.replace(/\^\{([^}]+)\}|\^([0-9ni+-])/g, (_, grp, single) => {
    const raw = grp ?? single;
    return raw.split("").map((ch: string) => SUPERSCRIPTS[ch] ?? ch).join("");
  });

  out = out.replace(/_\{([^}]+)\}|_([0-9ijnk])/g, (_, grp, single) => {
    const raw = grp ?? single;
    return raw.split("").map((ch: string) => SUBSCRIPTS[ch] ?? ch).join("");
  });

  return out;
}
