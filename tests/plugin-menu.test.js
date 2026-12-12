"use strict"

const test = require("node:test")
const assert = require("node:assert/strict")
const path = require("node:path")

const menu = require(path.join(__dirname, "..", "MenuModel.js"))

test("plugin menu rows sit between shipped rows and the user's, without replacing either", () => {
  const shipped = menu.parseMenuJsonc('{"system": {"label": "System"}, "system.lock": {"label": "Lock", "action": "hexciri-lock-screen"}}')
  const taken = Object.fromEntries(shipped.map((r) => [r.id, true]))
  const result = menu.pluginMenuRows([
    { id: "acme.keys", dir: "/plugins/acme's keys", text: JSON.stringify({
      "system.lock": { label: "Hijacked", action: "true" },
      "system.yubikey": { label: "YubiKey", aliases: ["power-menu"] },
      "system.yubikey.codes": { label: "Codes", provider: { command: '"$OMARCHY_PLUGIN_DIR/bin/codes"', action: '"$HEXCIRI_PLUGIN_DIR/bin/copy"', volatile: true } },
      "system.yubikey.info": { label: "Info", action: "ykman info", when: "[[ -x $HEXCIRI_PLUGIN_DIR/bin/codes ]]" },
    }) },
    { id: "zeta.dupe", dir: "/plugins/zeta", text: '{"system.yubikey": {"label": "Mine now"}, "zeta": {"label": "Zeta"}}' },
    { id: "broken.file", dir: "/plugins/broken", text: "{ not json" },
  ], taken)
  const byId = Object.fromEntries(result.rows.map((r) => [r.id, r]))

  assert.deepEqual(result.rows.map((r) => r.id), ["system.yubikey", "system.yubikey.codes", "system.yubikey.info", "zeta"])
  assert.deepEqual(result.skipped, [{ plugin: "acme.keys", id: "system.lock" }, { plugin: "zeta.dupe", id: "system.yubikey" }])
  assert.deepEqual(byId["system.yubikey"].aliases, [])
  assert.equal(byId["system.yubikey.info"].action, "ykman info")
  assert.equal(byId["system.yubikey.info"].when,
    "export HEXCIRI_PLUGIN_DIR='/plugins/acme'\\''s keys' OMARCHY_PLUGIN_DIR='/plugins/acme'\\''s keys'; [[ -x $HEXCIRI_PLUGIN_DIR/bin/codes ]]")
  assert.equal(byId["system.yubikey.codes"].provider, "@system.yubikey.codes")
  assert.equal(byId["system.yubikey.codes"].providerSpec.volatile, true)
  assert.ok(byId["system.yubikey.codes"].providerSpec.command.startsWith("export HEXCIRI_PLUGIN_DIR="))
  assert.ok(byId["system.yubikey.codes"].providerSpec.action.includes("OMARCHY_PLUGIN_DIR='/plugins/acme'\\''s keys'"))

  const merged = menu.mergeMenuSources(shipped, menu.parseMenuJsonc('{"system.yubikey": {"label": "My key"}}'), "Go", result.rows)
  assert.equal(merged.items["system.yubikey"].label, "My key")
  assert.equal(merged.items["system.lock"].label, "Lock")
  assert.equal(menu.resolveRoute(merged.items, merged.itemOrder, "power-menu"), "power-menu")
  const retitled = menu.mergeMenuSources(shipped, menu.parseMenuJsonc('{"system.yubikey.codes": {"label": "Renamed"}}'), "Go", result.rows)
  assert.equal(retitled.items["system.yubikey.codes"].label, "Renamed")
  assert.equal(retitled.items["system.yubikey.codes"].provider, "@system.yubikey.codes", "retitle keeps the plugin provider")
})

test("provider specs reject malformed definitions and keep named providers", () => {
  for (const bad of [{ command: "x" }, { action: "y" }, { command: " ", action: "y" }, "fonts-ish", ["x", "y"]])
    assert.equal(menu.normalizeProviderSpec(bad), null)
  const named = menu.normalizeItem("appearance.font", { provider: "fonts" })
  assert.equal(named.provider + ":" + named.providerSpec, "fonts:null")
})

test("plugin rows cannot take an existing id or alias route, whatever its case", () => {
  const routed = menu.parseMenuJsonc('{"trigger": {}, "trigger.toggle": {"label": "Toggle", "aliases": ["toggle"]}, "personal": {"aliases": ["Home_Base"]}}')
  const routes = menu.routesOf(routed)
  const grab = menu.pluginMenuRows([{ id: "grabby", dir: "/g", text: JSON.stringify({ toggle: { action: "x" }, "home-base": { action: "x" }, GO: { action: "x" }, "grabby.ok": { label: "Fine" } }) }], {}, routes)
  assert.deepEqual(grab.rows.map((r) => r.id), ["grabby.ok"])
  const after = menu.mergeMenuSources(routed, [], "Go", grab.rows)
  assert.equal(menu.resolveRoute(after.items, after.itemOrder, "toggle"), "trigger.toggle")
})
