"use strict"

// Bang searches (Bangs.js): parsing, built-in URLs, user config, and the
// rule that a bang is checked before the instant answers.
const test = require("node:test")
const assert = require("node:assert/strict")
const path = require("node:path")

const root = path.join(__dirname, "..")
const bangs = require(path.join(root, "Bangs.js"))

test("parseBang reads the name and the query", () => {
  assert.deepEqual(bangs.parseBang("!g pacman"), { name: "g", query: "pacman" })
  assert.deepEqual(bangs.parseBang("!G Pacman"), { name: "g", query: "Pacman" })
  assert.deepEqual(bangs.parseBang("!arch"), { name: "arch", query: "" })
  assert.deepEqual(bangs.parseBang("!ddg  "), { name: "ddg", query: "" })
  assert.equal(bangs.parseBang("!"), null)
  assert.equal(bangs.parseBang("! g"), null)
  assert.equal(bangs.parseBang("g pacman"), null)
  assert.equal(bangs.parseBang(""), null)
  // Everything after the name is the query, even another bang word.
  assert.deepEqual(bangs.parseBang("!g pacman !b x"), { name: "g", query: "pacman !b x" })
})

test("built-in bangs open the right engine", () => {
  assert.equal(bangs.bang("!g pacman", {}).url, "https://google.com/search?udm=8&q=pacman")
  assert.equal(bangs.bang("!b pacman", {}).url, "https://search.brave.com/search?q=pacman")
  assert.equal(bangs.bang("!ddg pacman", {}).url, "https://duckduckgo.com/?q=pacman")
  assert.equal(bangs.bang("!yt lofi", {}).url, "https://www.youtube.com/results?search_query=lofi")
  assert.equal(bangs.bang("!arch pacman", {}).url, "https://wiki.archlinux.org/index.php?search=pacman")
  assert.equal(bangs.bang("!arch pacman", {}).label, "Arch Wiki")
  assert.equal(bangs.bang("!arch pacman", {}).detail, 'Search Arch Wiki for "pacman"')
})

test("queries are URL-encoded and a bare bang opens the homepage", () => {
  assert.equal(bangs.bang("!g hello world & friends", {}).url,
    "https://google.com/search?udm=8&q=hello%20world%20%26%20friends")
  assert.equal(bangs.bang("!g", {}).url, "https://google.com/")
  assert.equal(bangs.bang("!yt", {}).url, "https://www.youtube.com/")
  assert.equal(bangs.bang("!g", {}).text, "Google")
  assert.equal(bangs.bang("!g pacman", {}).text, "pacman")
})

test("unknown bangs are not bangs", () => {
  assert.equal(bangs.bang("!zz pacman", {}), null)
  assert.equal(bangs.bang("firefox", {}), null)
})

test("user bangs load, override built-ins, and bad rows are skipped", () => {
  const user = bangs.parseUserBangs(JSON.stringify({
    bangs: {
      r: { url: "https://www.reddit.com/search/?q=%s", label: "Reddit" },
      g: "https://www.google.com/search?q=%s",
      bad: { url: "http://example.com/?q=%s", label: "No HTTP" },
      noquery: { url: "https://example.com/search", label: "No %s" },
      "UPPER": { url: "https://example.com/?q=%s", label: "Lowercased" }
    }
  }))
  assert.equal(bangs.bang("!r cats", user).url, "https://www.reddit.com/search/?q=cats")
  assert.equal(bangs.bang("!r cats", user).label, "Reddit")
  assert.equal(bangs.bang("!g pacman", user).url, "https://www.google.com/search?q=pacman")
  assert.equal(bangs.bang("!bad x", user), null)
  assert.equal(bangs.bang("!noquery x", user), null)
  assert.equal(bangs.bang("!upper x", user).url, "https://example.com/?q=x")
  // A bare top-level map works too; broken JSON means built-ins only.
  assert.equal(bangs.parseUserBangs('{"r": "https://www.reddit.com/search/?q=%s"}').r.url,
    "https://www.reddit.com/search/?q=%s")
  assert.deepEqual(bangs.parseUserBangs("{not json"), {})
  assert.deepEqual(bangs.parseUserBangs(""), {})
  assert.deepEqual(bangs.parseUserBangs("[]"), {})
})
