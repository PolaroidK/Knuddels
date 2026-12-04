"use strict";
const test = require("node:test");

test("Große Listen zeichnen nur sichtbare Zeilen bei voller Scrollhöhe", () => {
const assert = require("node:assert/strict");
const { calculateVirtualRange } = require("../../../src/virtual-list");

const smallList = calculateVirtualRange(80, 300, 410, 41, 10, 80);
assert.deepEqual(smallList, { start: 0, end: 80, top: 0, bottom: 0 });

const middle = calculateVirtualRange(1000, 10250, 410, 41, 10, 80);
assert.equal(middle.start, 240);
assert.equal(middle.end, 270);
assert.equal(middle.top + (middle.end - middle.start) * 41 + middle.bottom, 41000);
assert.ok(middle.end - middle.start < 40, "nur sichtbare Titel und der kleine Scrollpuffer werden gebaut");

const beginning = calculateVirtualRange(1000, 0, 410, 41, 10, 80);
assert.equal(beginning.start, 0);
assert.equal(beginning.top, 0);

const end = calculateVirtualRange(1000, Number.MAX_SAFE_INTEGER, 410, 41, 10, 80);
assert.equal(end.end, 1000);
assert.equal(end.bottom, 0);
assert.equal(end.top + (end.end - end.start) * 41 + end.bottom, 41000);

console.log(JSON.stringify({
  smallListsRenderFully: true,
  largeListsRenderOnlyVisibleRows: true,
  scrollPaddingPreservesFullHeight: true,
  beginningAndEndClampCorrectly: true,
}, null, 2));
});
