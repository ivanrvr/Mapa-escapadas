import test from "node:test";
import assert from "node:assert/strict";
import { cerca, filtrar, textoIA, trayecto } from "../app/js/logica.js";
import { ESCAPADAS } from "../app/js/ejemplos.js";

const ids = f => filtrar(ESCAPADAS, f).map(e => e.id);
test("trayectos legibles", () => assert.deepEqual([.3, .75, 1, 1.4, 1.99, null].map(trayecto),
  ["A 20 min de casa", "A 45 min de casa", "A 1 h de casa", "A 1 h 25 min de casa", "A 2 h de casa", "En avión"]));
test("filtros combinados", () => {
  assert.deepEqual(ids({ tiempo: "finde", ganas: ["bici"] }), ["oso"]);
  assert.ok(ids({ horas: 1 }).every(i => ESCAPADAS.find(e => e.id === i).horas <= 1));
  assert.deepEqual(ids({ texto: "MUXIA" }), ["faros"]);
  assert.equal(ids({}).length, ESCAPADAS.length);
});
test("cercanas ordenadas y sin ella misma", () => {
  const e = ESCAPADAS.find(x => x.id === "torre"), c = cerca(e, ESCAPADAS);
  assert.ok(c.length && c.every(([, o]) => o !== e) && c.every(([d], i) => !i || d >= c[i - 1][0]));
});
test("texto para la IA", () => {
  const t = textoIA(ESCAPADAS.slice(0, 2), "finde", ESCAPADAS, "Lugo");
  assert.match(t, /saliendo de Lugo/); assert.match(t, /1\. Recomiéndanos una/); assert.doesNotMatch(t, /undefined|null/);
});
