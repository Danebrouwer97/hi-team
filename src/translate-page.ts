// The translate page: web/translate.html loads the compiled version of this
// file.
import { encodeShare } from "./share.ts";
import { translate } from "./translate.ts";

const STORAGE_KEY = "hi-team-translate";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  return found as T;
}

const text = element<HTMLTextAreaElement>("text");
const translation = element<HTMLTextAreaElement>("translation");
const count = element<HTMLSpanElement>("count");
const copyButton = element<HTMLButtonElement>("copy");
const openLink = element<HTMLAnchorElement>("open");

// Bumped on every change, so a slow share link for old text can't
// overwrite the link for newer text.
let version = 0;

async function update() {
  const { program, commands } = translate(text.value);
  translation.value = program;
  count.textContent = `${commands.toLocaleString("en-US")} command${commands === 1 ? "" : "s"}`;
  copyButton.disabled = program === "";
  try {
    localStorage.setItem(STORAGE_KEY, text.value);
  } catch {
    // Storage blocked (private browsing, for example): nothing to do.
  }

  const mine = ++version;
  const hash = await encodeShare({ program, input: "", run: true });
  if (mine === version) openLink.href = `./#${hash}`;
}

let copyLabelTimer: ReturnType<typeof setTimeout> | undefined;

async function copy() {
  try {
    await navigator.clipboard.writeText(translation.value);
    copyButton.textContent = "Copied";
  } catch {
    // Clipboard blocked: select the program so it can be copied by hand.
    translation.focus();
    translation.select();
    copyButton.textContent = "Press Ctrl+C or ⌘C to copy";
  }
  clearTimeout(copyLabelTimer);
  copyLabelTimer = setTimeout(() => {
    copyButton.textContent = "Copy program";
  }, 2000);
}

text.addEventListener("input", update);
copyButton.addEventListener("click", copy);

let saved: string | null = null;
try {
  saved = localStorage.getItem(STORAGE_KEY);
} catch {
  // Storage blocked: start with the default.
}
text.value = saved ?? "hi team!\n";
update();
