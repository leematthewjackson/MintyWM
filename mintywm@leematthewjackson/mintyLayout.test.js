"use strict";

var ML = require("./mintyLayout.js").MintyLayout;
var failed = 0;

function assert(cond, msg) {
    if (!cond) {
        failed++;
        console.error("FAIL: " + msg);
    }
}

function overlaps(a, b) {
    return a.x < b.x + b.width - 0.5 && a.x + a.width > b.x + 0.5 &&
        a.y < b.y + b.height - 0.5 && a.y + a.height > b.y + 0.5;
}

function inside(cell, area) {
    return cell.x >= area.x - 0.5 && cell.y >= area.y - 0.5 &&
        cell.x + cell.width <= area.x + area.width + 0.5 &&
        cell.y + cell.height <= area.y + area.height + 0.5 &&
        cell.width >= 1 && cell.height >= 1;
}

function audit(label, area, ids, inner, outer) {
    var tree = ML.reconcile(null, ids, { area: area, inner: inner, outer: outer });
    var solved = ML.solve(tree, area, inner, outer, 200, 120, null, ids);
    solved.cells.forEach(function (c, i) {
        assert(inside(c.rect, area), label + " cell " + i + " outside " + JSON.stringify(c.rect));
    });
    for (var i = 0; i < solved.cells.length; i++) {
        for (var j = i + 1; j < solved.cells.length; j++) {
            assert(!overlaps(solved.cells[i].rect, solved.cells[j].rect), label + " overlap " + i + " " + j);
        }
    }
    return { tree: tree, solved: solved };
}

var hd = { x: 0, y: 0, width: 1920, height: 1040 };
[1, 2, 3, 4, 6, 8, 12].forEach(function (n) {
    var ids = [];
    for (var i = 0; i < n; i++) ids.push("w" + i);
    audit("1080 n" + n, hd, ids, 8, 8);
});

var panels = { x: 0, y: 28, width: 1920, height: 1080 - 28 - 48 };
audit("1080 panels", panels, ["a", "b", "c", "d", "e"], 30, 30);
audit("gaps 64", hd, ["a", "b", "c", "d"], 64, 64);
audit("tiny", { x: 10, y: 10, width: 400, height: 80 }, ["a", "b", "c"], 30, 30);

// Resizing a divider keeps tree orientation and its chosen ratio.
var tree = ML.reconcile(null, ["a", "b"], { area: hd, inner: 8, outer: 8 });
var resized = ML.setRatioAt(tree, [], 0.65);
assert(resized.horizontal === tree.horizontal, "resize preserves orientation");
assert(resized.ratio === 0.65, "resize remembers split ratio");
assert(ML.layoutTree(resized, hd, 8, 8).length === 2, "two cells after resize");
assert(ML.reconcile(resized, ["a", "b"], {area: hd}).ratio === 0.65, "ratio persists");
audit("offset monitor", { x: -1920, y: 28, width: 1920, height: 1052 }, ["a","b","c"], 8, 8);
audit("4K monitor", { x: 1920, y: 32, width: 3840, height: 2128 }, ["a","b","c","d"], 8, 8);

// Closing the first leaf keeps the sibling subtree.
var three = ML.reconcile(null, ["a", "b", "c"], { area: hd, inner: 8, outer: 8 });
var rest = ML.removeId(three, "a");
assert(ML.inOrder(rest).indexOf("a") === -1, "removed a");
assert(ML.inOrder(rest).length === 2, "two leaves remain");

// Directional focus.
var cells = ML.layoutTree(three, hd, 8, 8);
var from = cells[0].rect;
var cands = cells.map(function (c) { return { id: c.id, rect: c.rect }; });
var right = ML.focusDirection(from, cands, "right");
assert(right && right !== cells[0].id, "focus right leaves the origin window");

// Clamp a frame that hangs off a 1080p work area.
var clamped = ML.clampOrigin({ x: 1800, y: 900, width: 400, height: 300 }, hd);
assert(clamped.x + clamped.width <= hd.width + 0.5, "clamped right edge");
assert(clamped.y + clamped.height <= hd.height + 0.5, "clamped bottom edge");
var pinned = ML.clampOrigin({ x: 100, y: 100, width: 2000, height: 1200 }, hd);
assert(pinned.x === 0 && pinned.y === 0, "oversized frame pins to the origin");

// Overflow parking stays on screen, and each later window steps down by a title bar.
for (var k = 0; k < 6; k++) {
    var park = ML.cascadeRect(hd, k, 60);
    assert(inside(park, hd), "cascade " + k);
}
var firstPark = ML.cascadeRect(hd, 0, 60);
var nextPark = ML.cascadeRect(hd, 1, 60);
assert(nextPark.y - firstPark.y >= 64 && nextPark.x - firstPark.x >= 64, "cascade shows the next title");

// Minimum sizes drop extras instead of drawing slivers, and gaps shrink first.
var many = [];
for (var m = 0; m < 10; m++) many.push("m" + m);
var bigTree = ML.reconcile(null, many, { area: hd, inner: 48, outer: 48 });
var solved = ML.solve(bigTree, hd, 48, 48, 400, 300, null, many);
assert(solved.cells.length >= 1, "at least one cell");
solved.cells.forEach(function (c) { assert(inside(c.rect, hd), "min-size cell inside"); });
assert(solved.overflow.length + solved.cells.length === 10, "everyone is placed or parked");

// The only available shortcut actions are the nine tiling-specific bindings.
var expected = {
    keyToggleTiling: "<Super><Control>t",
    keyToggleWorkspace: "<Super><Alt>t",
    keyToggleFloat: "<Super>t",
    keyAlwaysFloat: "<Super><Shift>t",
    keyFocusLeft: "<Super><Control>Left",
    keyFocusRight: "<Super><Control>Right",
    keyFocusUp: "<Super><Control>Up",
    keyFocusDown: "<Super><Control>Down",
    keyCheatSheet: "<Super><Control>slash",
};
assert(JSON.stringify(ML.DEFAULT_KEYS) === JSON.stringify(expected), "only tiling shortcuts remain");
assert(ML.KEY_LABELS.length === 9, "status lists nine actions");
var schema = require("./settings-schema.json");
assert(Object.keys(schema).filter(k => schema[k].type === "keybinding").length === 9, "settings list nine actions");
for (const id of Object.keys(expected)) assert(schema[id].default === expected[id], id + " default matches");
assert(schema.innerGap.default === 8 && schema.outerGap.default === 8, "gaps preserved");
assert(schema.borders.default === true && schema.borderWidth.default === 2, "borders preserved");

// Read existing stored trees, ignoring obsolete pseudo flags without losing split geometry.
var dumped = ML.serialize(resized);
dumped.a.p = 1;
var restored = ML.assignLeaves(dumped, ML.inOrder(resized));
assert(restored.horizontal === resized.horizontal, "round trip keeps orientation");
assert(restored.ratio === resized.ratio, "round trip keeps ratio");
assert(ML.inOrder(restored).join() === ML.inOrder(resized).join(), "round trip keeps order");
assert(!Object.hasOwn(restored.a, "pseudo"), "retired pseudo state ignored");
assert(ML.focusDirection({x:0,y:0,width:100,height:100},
    [{id:"down",rect:{x:0,y:200,width:100,height:100}}], "down") === "down", "focus down");
assert(ML.focusDirection({x:0,y:0,width:100,height:100},
    [{id:"left",rect:{x:-200,y:0,width:100,height:100}}], "left") === "left", "focus left");
assert(ML.focusDirection({x:0,y:0,width:100,height:100},
    [{id:"up",rect:{x:0,y:-200,width:100,height:100}}], "up") === "up", "focus up");

if (failed) {
    console.error(failed + " failed");
    process.exit(1);
}
console.log("ok");
