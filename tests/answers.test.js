"use strict"

// Instant answers (Answers.js, port of upstream Omarchy PR #21333): the
// parsing cases that broke while it was built, and a guard that no shipped
// label or app name reads as a question. Adapted from the PR's
// test/shell.d/menu-test.sh: this repo has no menu jsonc to read labels
// from, so the guard runs over a static list instead.
const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")

const root = path.join(__dirname, "..")
const read = (name) => fs.readFileSync(path.join(root, name), "utf8")
const answers = require(path.join(root, "Answers.js"))
const now = new Date(2026, 11, 1, 14, 30)
const value = (q) => {
  const a = answers.answer(q, now, { local: { offset: -300, abbr: "EST" } })
  return a ? a.value : null
}

test("answers read spelled-out operators and keep precedence", () => {
  assert.equal(value("8 plus 3"), 11)
  assert.equal(value("2 + 3 * 4"), 14)
  assert.equal(value("50% -5"), -4.5)
  assert.equal(value("10 % 3"), 1)
  assert.equal(value("(50%) + 50%"), 1)
  assert.equal(value("2000-50"), 1950)
  assert.equal(value("2026-05-03"), null)
})

test("answers convert units", () => {
  assert.equal(value("5 mi in km"), 8.04672)
  assert.equal(value("8oz to cups"), 1)
  assert.equal(answers.answer("8 oz to cups", now, {}).unit, "cup")
})

test("answers count down to holidays and dates", () => {
  assert.equal(value("days between monday and friday"), 4)
  assert.equal(value("days until christmas"), 24)
  for (const q of ["days until constructor", "when is __proto__", "days between __proto__ and friday"])
    assert.equal(answers.answer(q, now, {}), null, `"${q}" is no holiday, and no error`)
  assert.equal(answers.answer("in 99999999 years", now, {}), null)
})

test("time zone answers use the offsets in force, daylight saving included", () => {
  const dst = answers.answer("9am in london", new Date(2026, 6, 15, 12), {
    local: { offset: -240, abbr: "EDT" }, "Europe/London": { offset: 60, abbr: "BST" }
  })
  assert.equal(dst && dst.wall.h, 14)
})

test("no menu label or app name reads as a question", () => {
  const labels = ["4k themes", "5g toggle", "Midnight Commander", "100% scale", "7-Zip",
    "in a dark theme", "aqua-daydream", "hexciri settings", "calculator",
    "brave origin", "spotify", "kitty", "strata", "firefox", "dune", "8"]
  const claimed = labels.filter((label) => answers.answer(label.toLowerCase(), now, {}))
  assert.deepEqual(claimed, [])
})

test("answer providers: the first valid answer wins, and a broken provider is skipped", () => {
  const failed = []
  const providers = [
    { id: "broken", object: { answer() { throw new Error("boom") } } },
    { id: "junk", object: { answer: () => ({ text: 42 }) } },
    { id: "dice", object: { answer: (q) => (q === "roll d6" ? { text: "4", detail: "d6" } : null), pending: (q) => (q === "roll" ? "Dice, like 2d6" : null) } }
  ]
  assert.deepEqual(answers.fromProviders(providers, "roll d6", (p) => failed.push(p.id)),
    { kind: "plugin", source: "dice", text: "4", detail: "d6", copy: "4" })
  assert.deepEqual(failed, ["broken"])
  const getterFailed = []
  assert.equal(answers.fromProviders([{ id: "getter", object: { answer: () => ({ get text() { throw new Error("boom") } }) } }, providers[2]], "roll d6", (p) => getterFailed.push(p.id)).source,
    "dice")
  assert.equal(answers.pendingFromProviders(providers, "roll").text, "Dice, like 2d6")
})

test("Menu.qml wires the answers and the bang in", () => {
  const menu = read("Menu.qml")
  assert.match(menu, /import "Answers\.js" as Answers/)
  assert.match(menu, /import "Bangs\.js" as Bangs/)
  assert.match(menu, /id: answerCard/)
  assert.match(menu, /root\.refreshZoneOffsets\(\)/)
  assert.match(menu, /root\.loadAnswerProviders\(\)/)
  assert.match(menu, /function copyAnswer\(\)/)
  assert.match(menu, /function openBang\(\)/)
  assert.match(menu, /root\.bang && \(event\.key === Qt\.Key_Tab/)
  assert.match(menu, /root\.answer && \(event\.key === Qt\.Key_Tab/)
  assert.match(menu, /id: bangsFile/)
  assert.match(menu, /search-bangs\.json/)
  assert.match(menu, /hexciri-notification-send/)
  assert.doesNotMatch(menu, /omarchy-notification-send/)
})
