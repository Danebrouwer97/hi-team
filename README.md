# hi-team

hi-team is a tiny esoteric programming language in which every program is
written with just two words: **hi** and **team**.

**[Try it in your browser →](https://danebrouwer97.github.io/hi-team/)**

Capital letters count, so there are really four words (`hi`, `Hi`, `team` and
`Team`). Every command is a pair of them, which gives 16 commands. A program
works on a row of number cells, adding, moving, looping and printing, much
like [Brainfuck](https://en.wikipedia.org/wiki/Brainfuck). All other text is
ignored, so you can write notes right next to the code:

```
team Team  Prints 3 × 10, the long way round.  team Team
hi hi hi hi hi hi      three, in cell 0
team team              repeat until cell 0 is zero:
  hi team Hi hi          add ten to cell 1
  hi Team hi Hi          and count down in cell 0
Team team
hi team Hi Team        print cell 1 as a number
Hi team Hi hi team hi  then a newline
```

This prints `30`.

This repository is an interpreter for hi-team, written in TypeScript. You can
run programs from the terminal with Node.js, or on a web page where you can
write a program, load the examples and run it in the browser.

## Running a program

You need Node.js 22.18 or newer, which runs TypeScript directly, and
[pnpm](https://pnpm.io).

```sh
pnpm install
pnpm start examples/hello.hiteam            # Hello, World!
echo "12 30" | pnpm start examples/add.hiteam   # 42
```

The program reads its input from standard input. Two options help when a
program doesn't do what you expect:

- `--explain` lists each command, the line it's on and what it does, without
  running the program.
- `--debug` also prints each stage (the raw text, the parsed commands and the
  instructions) to stderr.

If something goes wrong, the interpreter prints one line naming the line
number and the words involved, and exits with code 1:

```
Line 1: "hi Team" moved left of cell 0
```

## The language

### Commands

The first word of a pair picks the row and the second word picks the column:

| first word ↓ / second → | `hi`        | `Hi`       | `team`     | `Team`         |
| ----------------------- | ----------- | ---------- | ---------- | -------------- |
| **`hi`**                | +1          | −1         | move right | move left      |
| **`team`**              | print char  | read char  | loop start | comment on/off |
| **`Hi`**                | +10         | −10        | clear cell | print number   |
| **`Team`**              | read number | copy right | loop end   | go to cell 0   |

So `hi hi` adds 1 to the current cell, and `Hi Team` prints it as a number.

### The machine

- **Cells:** a row of cells, each holding 0 to 255, all starting at 0. Going
  past 255 wraps to 0, and going below 0 wraps to 255.
- **Pointer:** points at the current cell and starts at cell 0. The row grows
  to the right as far as the program needs. Moving left of cell 0 is an error.
- **print char** prints the cell as a character (72 prints `H`). **print
  number** prints it as digits (72 prints `72`).
- **read char** reads one byte of input into the cell. Plain characters such
  as `x` are one byte (120). A character such as `é` is two bytes in UTF-8
  (195 and 169), so it takes two reads. At the end of input it reads 0.
- **read number** skips spaces and newlines, then reads a whole number such as
  `42` or `-1` and wraps it to 0–255 (300 becomes 44, −1 becomes 255). At the
  end of input it reads 0. Input that isn't a number is an error.
- **copy right** copies the current cell into the cell to its right. The
  pointer doesn't move.
- **go to cell 0** moves the pointer back to cell 0.
- **clear cell** sets the current cell to 0.
- **Loops:** `team team` … `Team team` repeats the commands between them while
  the current cell isn't 0, like `[` … `]` in Brainfuck. Loops can be nested.

### Words, capitals and comments

- Only the **whole words** `hi` and `team` count. Words that merely contain
  them, like `this` or `teammate`, are ignored like any other text.
  Punctuation next to a word is fine: `(hi hi)` still counts.
- **Capitals must match exactly.** `HI`, `hI` and `TEAM` are not words.
- **Comments:** `team Team` turns comment mode on and the next `team Team`
  turns it off. Everything in between is skipped, even the words hi and team:

  ```
  team Team  Say hi to the team!  team Team
  ```

### Errors

| Problem                                              | Example                     |
| ---------------------------------------------------- | --------------------------- |
| A word left over at the end (an odd number of words) | `hi hi hi`                  |
| A loop start with no loop end                        | `team team`                 |
| A loop end with no loop start                        | `Team team`                 |
| A comment that's never closed                        | `team Team say hi`          |
| Moving left of cell 0                                | `hi Team`                   |
| read number gets something that isn't a number       | `Team hi` with input `abc`  |
| The program runs more than 10 million steps          | `hi hi team team Team team` |

The first four are found before the program runs. The others happen while it
runs. The step limit stops endless loops instead of letting them hang.

## Examples

| File                           | Input   | Output                          |
| ------------------------------ | ------- | ------------------------------- |
| `examples/hello.hiteam`        |         | `Hello, World!`                 |
| `examples/golfed-hello.hiteam` |         | `Hello, World!` in 64 commands  |
| `examples/hi-team.hiteam`      |         | `hi team!`                      |
| `examples/countdown.hiteam`    |         | `10 9 8 7 6 5 4 3 2 1 liftoff!` |
| `examples/add.hiteam`          | `12 30` | `42`                            |
| `examples/echo.hiteam`         | any     | the same text back              |
| `examples/copy.hiteam`         |         | `ABC`                           |
| `examples/multiply.hiteam`     | `6 7`   | `42`                            |

`examples/stray-words.hiteam` and `examples/punctuation.hiteam` show how other
text is ignored, and `examples/errors/` has programs that fail on purpose.

## The web page

The web page has a program editor with line numbers, a box for input, Run,
Step, Stop and Explain buttons, and every program in `examples/`. It has no
step limit: a program runs a few thousand steps at a time so the page stays
responsive, and Stop ends an endless loop. Clicking an error selects the line
it's about.

To watch a program work, pick a slower speed or press Step (⌘/Ctrl+Shift+Enter)
to run one command at a time. Run turns into Pause while a program runs. When
paused or running slowly, the page highlights the line of the next command
and shows the cells around the pointer.

**Share link** copies a link with the program, its input and the speed packed
into it. Opening the link loads the program and runs it, so there's nothing to
copy and paste. The program is compressed and base64-encoded into the part of
the address after `#`, which browsers never send to the server.

**Translate text to hi team** (`translate.html`) turns any text into a
program that prints it, ready to copy and paste or open in the editor. It
works in cell 0 only: for each byte of the text it uses the fewest +10, −10,
+1, −1 and clear cell commands to reach it, then prints it. Each line of the
text becomes one line of the program. The translator is
[translate.ts](src/translate.ts).

To try it locally:

```sh
pnpm web    # builds into site/ and serves it on http://localhost:8000
```

`pnpm build:web` only builds. It copies `web/` into `site/`, writes the
examples to `site/examples.json` and compiles the pages' scripts and the
interpreter to JavaScript in `site/js/` (Pages can't run TypeScript). It
adds a version to the URLs between those files, so a browser never mixes a
new page with old, cached scripts after a deploy.

### Publishing on GitHub Pages

[.github/workflows/pages.yml](.github/workflows/pages.yml) typechecks, tests,
builds and publishes the page on every push to `main`. Before the first push,
open the repository's **Settings → Pages** and set **Source** to **GitHub
Actions**. The page then appears at `https://<your-user>.github.io/hi-team/`
([this repository's page](https://danebrouwer97.github.io/hi-team/)). On a
free account the repository has to be public.

## Development

```sh
pnpm test        # run all tests
pnpm typecheck   # check types with tsc
pnpm dev examples/hello.hiteam   # rerun whenever src/ or examples/ changes
pnpm web         # build and serve the web page
```

The interpreter runs in three stages, each in its own file under `src/`:

1. [to-parsed.ts](src/to-parsed.ts) finds the words, pairs them into
   commands and drops comments.
2. [to-instructions.ts](src/to-instructions.ts) turns the commands into a
   list of instructions and matches up each loop's start and end.
3. [do-instructions.ts](src/do-instructions.ts) runs the instructions. Its
   `createMachine` can run a program in batches of steps, which the web page
   uses to stay responsive.

Three entry points use them: [main.ts](src/main.ts) for the terminal,
[web.ts](src/web.ts) for the web page and
[translate-page.ts](src/translate-page.ts) for the translate page (with
[web/](web/) holding their HTML and CSS). They are the only files that read
input or show output.
