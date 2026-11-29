// The web page: web/index.html loads the compiled version of this file.
import { createMachine, type Machine } from "./do-instructions.ts";
import { ProgramError } from "./error.ts";
import { explainInstructions } from "./explain.ts";
import { decodeShare, encodeShare } from "./share.ts";
import {
  CODE_KIND_TO_TOKEN,
  OP_DESCRIPTIONS,
  type Instruction,
} from "./language.ts";
import { toInstructions } from "./to-instructions.ts";
import { toParsed } from "./to-parsed.ts";

// Written by scripts/build-web.ts from the files in examples/.
type Example = { name: string; source: string; input: string };

// At "Fastest", run for about this long, then let the page redraw and
// handle clicks.
const SLICE_MS = 15;
const STEPS_PER_CHECK = 10_000;
// How often a slower speed wakes up to run its next few steps.
const TICK_MS = 16;
// At this speed or slower, the editor scrolls to follow the current line.
const FOLLOW_SPEED = 20;
// A program printing in an endless loop would otherwise fill the page
// until the tab runs out of memory.
const MAX_OUTPUT_CHARS = 100_000;
// How many cells the machine view shows.
const CELL_WINDOW = 10;
const STORAGE_KEY = "hi-team";

function element<T extends HTMLElement>(id: string): T {
  const found = document.getElementById(id);
  if (!found) throw new Error(`The page has no #${id}`);
  return found as T;
}

const program = element<HTMLTextAreaElement>("program");
const gutter = element<HTMLPreElement>("gutter");
const currentLine = element<HTMLDivElement>("current-line");
const input = element<HTMLTextAreaElement>("input");
const exampleSelect = element<HTMLSelectElement>("example");
const runButton = element<HTMLButtonElement>("run");
const runLabel = element<HTMLSpanElement>("run-label");
const stepButton = element<HTMLButtonElement>("step");
const stopButton = element<HTMLButtonElement>("stop");
const explainButton = element<HTMLButtonElement>("explain");
const speedSelect = element<HTMLSelectElement>("speed");
const machineView = element<HTMLDivElement>("machine");
const nextView = element<HTMLDivElement>("next");
const cellsView = element<HTMLOListElement>("cells");
const output = element<HTMLPreElement>("output");
const status = element<HTMLSpanElement>("status");
const errorButton = element<HTMLButtonElement>("error");
const shortcut = element<HTMLElement>("shortcut");
const shareButton = element<HTMLButtonElement>("share");

const formatSteps = (steps: number) =>
  `${steps.toLocaleString("en-US")} step${steps === 1 ? "" : "s"}`;

// Steps per second; Infinity is "Fastest".
const speed = () => Number(speedSelect.value) || Infinity;

// ---- Program editor -------------------------------------------------------

const lineHeight = () => parseFloat(getComputedStyle(program).lineHeight) || 20;
const paddingTop = () => parseFloat(getComputedStyle(program).paddingTop) || 0;

function updateGutter() {
  const lines = program.value.split("\n").length;
  if (gutter.dataset.lines === String(lines)) return;
  gutter.dataset.lines = String(lines);
  gutter.textContent = Array.from({ length: lines }, (_, i) => i + 1).join("\n");
}

function selectLine(line: number) {
  const lines = program.value.split("\n");
  const start = lines
    .slice(0, line - 1)
    .reduce((offset, text) => offset + text.length + 1, 0);
  const end = start + (lines[line - 1]?.length ?? 0);
  program.focus();
  program.setSelectionRange(start, end);
  program.scrollTop = Math.max(0, (line - 3) * lineHeight());
}

// The highlighted line is drawn behind the textarea, so it has to move when
// the textarea scrolls. `row` is 0-based; undefined hides it.
let highlightedRow: number | undefined;

function positionHighlight() {
  if (highlightedRow === undefined) {
    currentLine.hidden = true;
    return;
  }
  currentLine.hidden = false;
  currentLine.style.top = `${paddingTop() + highlightedRow * lineHeight() - program.scrollTop}px`;
}

function highlightRow(row: number | undefined, { scroll = false } = {}) {
  highlightedRow = row;
  if (row !== undefined && scroll) {
    // Keep the line in view, about a third of the way down.
    const top = row * lineHeight();
    const visible = program.clientHeight - 2 * paddingTop();
    if (top < program.scrollTop || top + lineHeight() > program.scrollTop + visible) {
      program.scrollTop = Math.max(0, top - visible / 3);
    }
  }
  positionHighlight();
}

// ---- Saving between visits ------------------------------------------------

type Saved = { program: string; input: string; speed?: string };

function load(): Saved | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (typeof saved?.program === "string" && typeof saved?.input === "string") {
      return saved;
    }
  } catch {
    // Storage blocked or unreadable: start fresh.
  }
  return undefined;
}

function save() {
  try {
    const saved: Saved = {
      program: program.value,
      input: input.value,
      speed: speedSelect.value,
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
  } catch {
    // Storage blocked (private browsing, for example): nothing to do.
  }
}

// ---- Output ---------------------------------------------------------------

function clearOutput() {
  output.textContent = "";
  status.textContent = "";
  errorButton.hidden = true;
  machineView.hidden = true;
  highlightRow(undefined);
}

function showError(error: unknown) {
  if (error instanceof ProgramError) {
    errorButton.textContent = error.message;
    errorButton.dataset.line = String(error.line);
    errorButton.title = `Show line ${error.line} in the program`;
  } else {
    // A bug in the interpreter, not in the program.
    console.error(error);
    errorButton.textContent = `Something went wrong in the interpreter: ${String(error)}`;
    delete errorButton.dataset.line;
    errorButton.title = "";
  }
  errorButton.hidden = false;
}

function compile(): Instruction[] | undefined {
  try {
    return toInstructions(toParsed(program.value));
  } catch (error) {
    showError(error);
    status.textContent = "Didn't run";
    return undefined;
  }
}

// ---- Machine view ---------------------------------------------------------

const cellItems = Array.from({ length: CELL_WINDOW }, () => {
  const item = document.createElement("li");
  const index = Object.assign(document.createElement("span"), { className: "index" });
  const value = Object.assign(document.createElement("span"), { className: "value" });
  const char = Object.assign(document.createElement("span"), { className: "char" });
  item.append(index, value, char);
  cellsView.append(item);
  return { item, index, value, char };
});

// What print char would show for a cell, where that's readable.
function charLabel(byte: number) {
  if (byte === 10) return "↵";
  if (byte === 32) return "␠";
  if (byte > 32 && byte < 127) return String.fromCharCode(byte);
  return "";
}

type ViewMode = "running" | "paused" | "failed" | "ended";

function renderMachine(machine: Machine, mode: ViewMode) {
  machineView.hidden = false;

  const next = machine.next;
  if (next) {
    const label = { running: "Next", paused: "Next", failed: "Failed at", ended: "Stopped at" }[mode];
    nextView.replaceChildren(
      `${label}: line ${next.row + 1} `,
      Object.assign(document.createElement("code"), {
        textContent: CODE_KIND_TO_TOKEN[next.op],
      }),
      " ",
      Object.assign(document.createElement("span"), {
        className: "muted",
        textContent: OP_DESCRIPTIONS[next.op],
      }),
    );
  } else {
    nextView.textContent = "Reached the end of the program";
  }

  const { cells, pointer } = machine;
  const first = Math.max(0, Math.min(pointer - 4, cells.length - CELL_WINDOW));
  cellItems.forEach(({ item, index, value, char }, offset) => {
    const cell = first + offset;
    const byte = cells[cell] ?? 0;
    item.classList.toggle("current", cell === pointer);
    item.title = cell === pointer ? `Cell ${cell} (the pointer is here)` : `Cell ${cell}`;
    index.textContent = String(cell);
    value.textContent = String(byte);
    char.textContent = charLabel(byte);
  });

  const following = mode === "paused" || mode === "failed" || (mode === "running" && speed() <= FOLLOW_SPEED);
  const showLine = mode === "paused" || mode === "failed" || (mode === "running" && speed() !== Infinity);
  highlightRow(showLine ? next?.row : undefined, { scroll: following });
}

// ---- Running --------------------------------------------------------------

// A program that has started and not yet finished. It is either running or
// paused (after Pause, or between presses of Step).
type Session = { machine: Machine; decoder: TextDecoder; running: boolean };
let session: Session | undefined;
// Bumped whenever a run loop should stop, so an old loop can't carry on
// after Pause and Continue in quick succession.
let loopToken = 0;

function updateControls() {
  const running = session?.running ?? false;
  runLabel.textContent = running ? "Pause" : session ? "Continue" : "Run";
  stepButton.disabled = running;
  stopButton.disabled = !session;
  explainButton.disabled = Boolean(session);
  output.setAttribute("aria-busy", String(running));
}

function begin(): Session | undefined {
  clearOutput();
  const instructions = compile();
  if (!instructions) return undefined;
  // No step limit here: Stop ends endless loops instead.
  session = {
    machine: createMachine(instructions, input.value, Infinity),
    decoder: new TextDecoder(),
    running: false,
  };
  return session;
}

function flush(s: Session) {
  output.append(s.decoder.decode(s.machine.takeOutput(), { stream: true }));
}

function end(s: Session, mode: "ended" | "failed", message: string) {
  if (session !== s) return;
  session = undefined;
  loopToken++;
  flush(s);
  output.append(s.decoder.decode());
  status.textContent = message;
  renderMachine(s.machine, mode);
  updateControls();
}

// Runs up to `count` steps. "more" means the program can keep going.
function advance(s: Session, count: number): "more" | "over" {
  let done: boolean;
  try {
    done = s.machine.run(count);
  } catch (error) {
    showError(error);
    end(s, "failed", `Failed after ${formatSteps(s.machine.steps)}`);
    return "over";
  }
  flush(s);
  if (done) {
    end(s, "ended", `Finished after ${formatSteps(s.machine.steps)}`);
    return "over";
  }
  if ((output.textContent?.length ?? 0) > MAX_OUTPUT_CHARS) {
    end(
      s,
      "ended",
      `Stopped after ${formatSteps(s.machine.steps)}: more than ${MAX_OUTPUT_CHARS.toLocaleString("en-US")} characters of output`,
    );
    return "over";
  }
  return "more";
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Run, or Continue after a pause.
async function play() {
  const s = session ?? begin();
  if (!s) return;
  s.running = true;
  updateControls();
  const token = ++loopToken;

  // At a set speed, steps are owed for the time that has passed. None are
  // owed at first, so the next command shows for a full step before it runs
  // (for a new run, that's the first command).
  let owed = 0;
  let last = performance.now();
  while (session === s && s.running && token === loopToken) {
    const rate = speed();
    let result: "more" | "over";
    if (rate === Infinity) {
      const sliceEnd = performance.now() + SLICE_MS;
      do {
        result = advance(s, STEPS_PER_CHECK);
      } while (result === "more" && performance.now() < sliceEnd);
      owed = 0;
      last = performance.now();
    } else {
      const now = performance.now();
      // Capped at a second's worth, so a tab coming back from the
      // background doesn't race ahead.
      owed = Math.min(owed + ((now - last) * rate) / 1000, Math.max(rate, 1));
      last = now;
      const count = Math.floor(owed);
      owed -= count;
      // run(0) only checks for the end, which an empty program is at already.
      result = count > 0 || s.machine.done ? advance(s, count) : "more";
    }
    if (result === "over") return;

    status.textContent =
      rate === Infinity
        ? `Running… ${formatSteps(s.machine.steps)}`
        : `Running at ${rate.toLocaleString("en-US")}/s… ${formatSteps(s.machine.steps)}`;
    renderMachine(s.machine, "running");
    await delay(rate === Infinity ? 0 : TICK_MS);
  }
}

function pause() {
  const s = session;
  if (!s?.running) return;
  s.running = false;
  loopToken++;
  status.textContent = pausedStatus(s.machine);
  renderMachine(s.machine, "paused");
  updateControls();
}

const pausedStatus = (machine: Machine) =>
  machine.steps === 0
    ? "Paused at the start"
    : `Paused after ${formatSteps(machine.steps)}`;

// The first press starts the program paused on its first command, so you see
// that command before it runs. Each press after that runs one command.
function step() {
  if (session?.running) return;
  let s = session;
  if (!s) {
    s = begin();
    if (!s) return;
    if (advance(s, 0) === "over") return; // An empty program ends at once.
  } else if (advance(s, 1) === "over") {
    return;
  }
  status.textContent = pausedStatus(s.machine);
  renderMachine(s.machine, "paused");
  updateControls();
}

function stop() {
  if (session) {
    end(session, "ended", `Stopped after ${formatSteps(session.machine.steps)}`);
  }
}

function toggleRun() {
  if (session?.running) pause();
  else play();
}

function explain() {
  clearOutput();
  const instructions = compile();
  if (!instructions) return;
  output.textContent = explainInstructions(instructions);
  status.textContent = `${instructions.length} command${instructions.length === 1 ? "" : "s"}`;
}

// ---- Examples -------------------------------------------------------------

let examples: Example[] = [];

function showExample(example: Example) {
  stop();
  forgetShareLink();
  program.value = example.source;
  input.value = example.input;
  program.scrollTop = 0;
  updateGutter();
  clearOutput();
  save();
}

async function loadExamples(): Promise<void> {
  // The build adds ?v=<version> to this script's URL; reuse it so a new
  // deploy never gets yesterday's cached examples.
  const response = await fetch(`examples.json${new URL(import.meta.url).search}`);
  if (!response.ok) throw new Error(`examples.json: ${response.status}`);
  examples = [
    { name: "blank", source: "", input: "" },
    ...((await response.json()) as Example[]),
  ];

  const groups = new Map<string, HTMLElement>();
  for (const [index, example] of examples.entries()) {
    const [group, name] = example.name.includes("/")
      ? example.name.split("/", 2)
      : ["", example.name];
    let parent: HTMLElement = exampleSelect;
    if (group) {
      parent = groups.get(group) ?? exampleSelect.appendChild(
        Object.assign(document.createElement("optgroup"), { label: group }),
      );
      groups.set(group, parent);
    }
    parent.append(new Option(name, String(index)));
  }
}

// ---- Share links ----------------------------------------------------------

// Once the page no longer shows the link's program, drop the "#…" from the
// address, so reloading shows your own (saved) work instead of the link's.
function forgetShareLink() {
  if (location.hash.length > 1) {
    history.replaceState(null, "", location.pathname + location.search);
  }
}

// Opens the program in the address's "#…", if there is one. It isn't saved
// over your own program unless you edit it.
async function openShareLink(): Promise<boolean> {
  let shared;
  try {
    shared = await decodeShare(location.hash);
  } catch (error) {
    console.error(error);
    clearOutput();
    status.textContent = "This link's program couldn't be read";
    forgetShareLink();
    return false;
  }
  if (!shared) return false;

  stop();
  program.value = shared.program;
  input.value = shared.input;
  if ([...speedSelect.options].some((option) => option.value === shared.speed)) {
    speedSelect.value = shared.speed!;
  }
  exampleSelect.value = "";
  program.scrollTop = 0;
  updateGutter();
  clearOutput();
  status.textContent = "Opened from a shared link";
  if (shared.run) play();
  return true;
}

let shareLabelTimer: ReturnType<typeof setTimeout> | undefined;

async function share() {
  const hash = await encodeShare({
    program: program.value,
    input: input.value,
    speed: speed() === Infinity ? undefined : speedSelect.value,
    run: true,
  });
  const url = `${location.origin}${location.pathname}#${hash}`;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    // Clipboard blocked: show the link so it can be copied by hand.
    stop();
    clearOutput();
    output.textContent = url;
    status.textContent = "Copy this link to share the program";
    return;
  }
  shareButton.textContent = "Link copied";
  shareButton.title = `Copied a ${url.length.toLocaleString("en-US")}-character link`;
  clearTimeout(shareLabelTimer);
  shareLabelTimer = setTimeout(() => {
    shareButton.textContent = "Share link";
  }, 2000);
}

// ---- Wiring ---------------------------------------------------------------

runButton.addEventListener("click", toggleRun);
stepButton.addEventListener("click", step);
stopButton.addEventListener("click", stop);
explainButton.addEventListener("click", explain);
shareButton.addEventListener("click", share);
window.addEventListener("hashchange", () => {
  openShareLink();
});
errorButton.addEventListener("click", () => {
  const line = Number(errorButton.dataset.line);
  if (line) selectLine(line);
});

speedSelect.addEventListener("change", () => {
  save();
  if (session) renderMachine(session.machine, session.running ? "running" : "paused");
});

exampleSelect.addEventListener("change", () => {
  const example = examples[Number(exampleSelect.value)];
  if (example) showExample(example);
});

program.addEventListener("input", () => {
  // The running program no longer matches the text, so its line numbers
  // would point at the wrong places.
  if (session) {
    end(session, "ended", `Stopped after ${formatSteps(session.machine.steps)}: the program was edited`);
    highlightRow(undefined);
  }
  forgetShareLink();
  updateGutter();
  save();
});
program.addEventListener("scroll", () => {
  gutter.scrollTop = program.scrollTop;
  positionHighlight();
});
input.addEventListener("input", () => {
  forgetShareLink();
  save();
});

const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
const modifier = isMac ? "⌘" : "Ctrl+";
shortcut.textContent = isMac ? "⌘ Enter" : "Ctrl+Enter";
stepButton.title = `Run one command (${modifier}Shift+Enter)`;

document.addEventListener("keydown", (event) => {
  if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
  event.preventDefault();
  if (event.shiftKey) step();
  else toggleRun();
});

const saved = load();
if (saved) {
  program.value = saved.program;
  input.value = saved.input;
  if ([...speedSelect.options].some((option) => option.value === saved.speed)) {
    speedSelect.value = saved.speed!;
  }
}
updateGutter();
updateControls();

async function start() {
  const [examplesLoaded, openedLink] = await Promise.all([
    loadExamples().then(
      () => true,
      (error) => {
        console.error(error);
        exampleSelect.disabled = true;
        exampleSelect.title = "The examples couldn't be loaded";
        return false;
      },
    ),
    openShareLink(),
  ]);
  // A first visit with no link starts with hello.
  const hello = examples.findIndex((example) => example.name === "hello");
  if (examplesLoaded && !saved && !openedLink && examples[hello]) {
    exampleSelect.value = String(hello);
    showExample(examples[hello]);
  }
}
start();
