"use strict"

const test = require("node:test")
const assert = require("node:assert/strict")
const fs = require("node:fs")
const path = require("node:path")

const root = path.join(__dirname, "..")
const read = (name) => fs.readFileSync(path.join(root, name), "utf8")

test("every NYXIRI-BEGIN block has a matching end", () => {
  const lines = read("Menu.qml").split(/\r?\n/)
  let open = null
  const seen = new Set()
  for (let i = 0; i < lines.length; i++) {
    const begin = lines[i].match(/NYXIRI-BEGIN\s+([A-Za-z0-9_-]+)/)
    const end = lines[i].match(/NYXIRI-END\s+([A-Za-z0-9_-]+)/)
    if (begin) {
      assert.equal(open, null, `nested block at line ${i + 1}: ${begin[1]}`)
      open = { name: begin[1], line: i + 1 }
      seen.add(begin[1])
    } else if (end) {
      assert.ok(open, `unmatched end at line ${i + 1}: ${end[1]}`)
      assert.equal(open.name, end[1], `block ${open.name} closed as ${end[1]}`)
      open = null
    }
  }
  assert.equal(open, null, open ? `unclosed block ${open.name}` : "")
  for (const name of ["nyxiri-menu-core", "nyxiri-open-payload"]) {
    assert.ok(seen.has(name), `missing ${name}`)
  }
})

test("MenuModel.js differs from upstream only by the guard-id sanitization", () => {
  // MenuModel.js is otherwise a pristine upstream copy, but the guard ids
  // are interpolated into a generated bash script (F3), so ids that fail
  // the safe pattern are dropped in guardLine. The test strips exactly
  // that patch and requires everything else to be byte-identical, so an
  // upstream rebase still shows up here as a failure. One Hexciri
  // divergence is stripped the same way: summonAction's regex matches
  // `hexciri-shell shell summon ...` (the forked shell rewrites the
  // stock `omarchy-shell` call), and is mapped back to upstream before
  // the comparison.
  const patch = `// NYXIRI-SECURITY: guard ids are interpolated into the generated bash
// script and echoed back as \`<id>:<tag>:<0|1>\`, parsed by splitting on \`:\`.
// An id carrying \`:\`, a newline, or shell metacharacters could forge
// another row's answer or break out of the echo, so only ids made of
// letters, digits, dot, underscore, and hyphen reach the script. Anything
// else is skipped; its \`when:\` stays at the default (visible), the same
// as a guard that never answered.
var GUARD_ID_PATTERN = /^[A-Za-z0-9._-]+$/

`
  const guard = `  if (!GUARD_ID_PATTERN.test(String(id || ""))) return ""
`
  const filter = `  // guardLine returns "" for ids that fail the safe pattern; drop those
  // instead of leaving blank lines in the script.
  lines = lines.filter(function (line) { return line !== "" })
`
  const model = read("MenuModel.js")
  assert.ok(model.includes(patch), "guard-id pattern block missing from MenuModel.js")
  assert.ok(model.includes(guard), "guard-id check missing from guardLine")
  assert.ok(model.includes(filter), "empty-line filter missing from guardScript")
  const summonHexciri = `  var match = /^hexciri-shell shell summon ([A-Za-z0-9._-]+)(?: '([^']*)')?$/.exec(String(action || ""))\n`
  const summonUpstream = `  var match = /^omarchy-shell shell summon ([A-Za-z0-9._-]+)(?: '([^']*)')?$/.exec(String(action || ""))\n`
  assert.ok(model.includes(summonHexciri), "hexciri-shell summon regex missing from MenuModel.js")
  // Plugin menu rows + declared providers (upstream #22733) are a deliberate
  // Nyxiri/Hexciri feature. Strip exactly that block before the drift check.
  const providerNew = `    // A provider is a shell-defined name ("fonts"), or a row source declared
    // in place (see normalizeProviderSpec), keyed by the entry's own id.
    provider: typeof value.provider === "string" ? value.provider : (normalizeProviderSpec(value.provider) ? "@" + id : ""),
    providerSpec: normalizeProviderSpec(value.provider),
`
  const providerOld = `    provider: value.provider || "",
`
  const mergeNew = `// pluginItems (from pluginMenuRows) sit between the two: a plugin adds to
// the shipped menu, and the user's file can still change or replace its rows.
function mergeMenuSources(defaultItems, userItems, rootLabel, pluginItems) {
  var nextItems = ({})
  var nextOrder = []
  var sources = [defaultItems || [], pluginItems || [], userItems || []]

  for (var s = 0; s < sources.length; s++) {
    var src = sources[s]
    for (var i = 0; i < src.length; i++) {
      var entry = src[i]
      if (!entry || !entry.id) continue
      if (!nextItems[entry.id]) nextOrder.push(entry.id)
      var prior = nextItems[entry.id] || {}
      var merged = {}
      for (var k in prior) merged[k] = prior[k]
      for (var k2 in entry) {
        // A user retitle of a plugin row keeps the plugin's provider unless the
        // user declares one: normalized rows fill absent fields with defaults.
        if (prior.plugin && (k2 === "provider" || k2 === "providerSpec") && !entry[k2]) continue
        merged[k2] = entry[k2]
      }
      merged.id = entry.id
`
  const mergeOld = `function mergeMenuSources(defaultItems, userItems, rootLabel) {
  var nextItems = ({})
  var nextOrder = []
  var sources = [defaultItems || [], userItems || []]

  for (var s = 0; s < sources.length; s++) {
    var src = sources[s]
    for (var i = 0; i < src.length; i++) {
      var entry = src[i]
      if (!entry || !entry.id) continue
      if (!nextItems[entry.id]) nextOrder.push(entry.id)
      var prior = nextItems[entry.id] || {}
      var merged = {}
      for (var k in prior) merged[k] = prior[k]
      for (var k2 in entry) merged[k2] = entry[k2]
      merged.id = entry.id
`
  const exportsAdded = `    normalizeProviderSpec: normalizeProviderSpec,
    withPluginDir: withPluginDir,
    pluginMenuRows: pluginMenuRows,
    routesOf: routesOf,
`
  const cardWidthNew = `// \`configured\` is menu.width in shell.json and \`own\` the width a menu sets for
// its long labels. The setting only widens: labels are written to fit 300.
function cardWidth(configured, own) {
  return Math.max(own || 300, typeof configured === "number" ? configured : 0)
}

`
  const cardWidthExportNew = `    applyTranslations: applyTranslations,\n    cardWidth: cardWidth\n`
  const cardWidthExportOld = `    applyTranslations: applyTranslations\n`
  const pluginStart = model.indexOf("// A provider declared")
  const pluginEnd = model.indexOf("function parseMenuJsonc(raw)")
  assert.ok(pluginStart >= 0 && pluginEnd > pluginStart, "plugin menu helper block missing from MenuModel.js")
  let stripped = model.slice(0, pluginStart) + model.slice(pluginEnd)
  stripped = stripped.replace(providerNew, providerOld).replace(mergeNew, mergeOld).replace(exportsAdded, "")
  stripped = stripped.replace(cardWidthNew, "").replace(cardWidthExportNew, cardWidthExportOld)
  stripped = stripped.replace(patch, "").replace(guard, "").replace(filter, "").replace(summonHexciri, summonUpstream)
  assert.equal(stripped, read("upstream/MenuModel.js"))
})

test("guardScript drops ids that are unsafe in the generated bash", () => {
  const MenuModel = require(path.join(root, "MenuModel.js"))
  const script = MenuModel.guardScript({
    "root.good-row": { when: "true" },
    "bad:id": { when: "true" },
    "evil\nforged:w:1": { when: "true" },
    'evil"; touch /tmp/pwned; echo "': { when: "true" },
  })
  assert.match(script, /good-row:w:1/)
  assert.doesNotMatch(script, /bad:id/)
  assert.doesNotMatch(script, /forged/)
  assert.doesNotMatch(script, /pwned/)
  // A menu of only unsafe ids produces no script at all.
  assert.equal(MenuModel.guardScript({ "bad:id": { when: "true" } }), "")
})

test("manifest is a menu clone with the Nyxiri id", () => {
  const manifest = JSON.parse(read("manifest.json"))
  assert.equal(manifest.id, "pizza.dirty.nyxiri-menu")
  assert.deepEqual(manifest.kinds, ["menu", "bar-widget"])
  assert.equal(manifest.omarchy.clonedFrom, "hexciri.menu")
  assert.equal(manifest.entryPoints.menu, "Menu.qml")
  assert.equal(manifest.entryPoints.barWidget, "BarWidget.qml")
})

test("MenuModel.cardWidth widens from menu.width without shrinking wide menus", () => {
  const MenuModel = require(path.join(root, "MenuModel.js"))
  assert.equal(MenuModel.cardWidth(undefined, 300), 300)
  assert.equal(MenuModel.cardWidth(420, 300), 420)
  assert.equal(MenuModel.cardWidth(420, 520), 520)
  assert.equal(MenuModel.cardWidth("420", 300), 300)
  assert.equal(MenuModel.cardWidth(120, 300), 300)
})

test("the menu card follows shell.json menu.width live", () => {
  const menu = read("Menu.qml")
  assert.match(menu, /NYXIRI-BEGIN nyxiri-menu-width/)
  assert.match(menu, /NYXIRI-END nyxiri-menu-width/)
  assert.match(menu, /readonly property var menuConfig: shell && shell\.shellConfig && shell\.shellConfig\.menu/)
  assert.match(menu, /shell && shell\.menuConfig \? shell\.menuConfig : \(\{\}\)/)
  assert.match(menu, /MenuModel\.cardWidth\(root\.menuConfig\.width/)
})

test("the menu keeps the stock entry points and has no Nyxiri rows", () => {
  const menu = read("Menu.qml")
  assert.match(menu, /property string pendingInitialMenu: "root"/)
  // No Nyxiri submenu: the bat on the bar opens settings now.
  assert.doesNotMatch(menu, /id: "nyxiri"/)
  assert.doesNotMatch(menu, /nyxiriMenuRows/)
  assert.doesNotMatch(menu, /nyxiriItems\(\)/)
  assert.doesNotMatch(menu, /pizza\.dirty\.nyxiri openSettings/)
  assert.match(menu, /interval: root\.hoverDwell/)
  assert.match(menu, /property int hoverDwell: 400/)
})

test("the trigger reads its icon settings and opens pizza.dirty.nyxiri-menu", () => {
  const widget = read("BarWidget.qml")
  assert.match(widget, /moduleName: "pizza\.dirty\.nyxiri-menu"/)
  for (const key of ["iconMode", "glyph", "customGlyph", "iconSource", "wordmark", "tint", "hoverOpen"]) {
    assert.match(widget, new RegExp(`setting\\("${key}"`), key)
  }
  assert.match(widget, /shell toggle pizza\.dirty\.nyxiri-menu/)
  assert.match(widget, /MultiEffect/)
  assert.match(widget, /colorization/)
  assert.match(widget, /wordmarkText\.implicitWidth/)
  // The wordmark renders Shibumi-preview style: uppercased with wide
  // letterspacing, so a typed wordmark reads as a logo, not a label.
  assert.match(widget, /text: root\.wordmark\.toUpperCase\(\)/)
  assert.match(widget, /font\.letterSpacing: 1\.2/)
})

test("the manifest id is pizza.dirty.nyxiri-menu", () => {
  const manifest = JSON.parse(read("manifest.json"))
  assert.equal(manifest.id, "pizza.dirty.nyxiri-menu")
})
