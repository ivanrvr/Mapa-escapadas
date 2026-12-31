import test from "node:test";
import assert from "node:assert/strict";
import { adaptar, aplicarOp, cerca, edadNinos, elDia, encaja, esNueva, filtrar, textoIA, trayecto } from "../app/js/logica.js";
import { ESCAPADAS } from "./ejemplos.js";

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

const parada = (nombre, lat, lon, minutos, mas = {}) => ({ clave: nombre, nombre, municipio: "Ribadeo", region: "Lugo", pais: "ES", lat, lon, minutos, minutos_aprox: false, confianza: "alta", ...mas });
const entrada = (paradas, mas = {}) => ({ codigo: "ABCDE12345", titulo: "T", formato: "sitio", tipos: ["naturaleza", "playa"], paradas, duracion: {}, estimado: { horas: 3 }, ruta: {}, ninos: {}, ...mas });
const casa = { casa: { lat: 43.33, lon: -8.32 } };
test("del índice a la ficha", () => {
  const e = adaptar(entrada([parada("A", 43.5, -7, 80), parada("B", 43.6, -7.1, 90)], { formato: "ruta", fecha_reel: "2026-03-01", ruta: { km: 7.5, dificultad: "facil" }, ninos: { apto: false, edad_minima: 12 } }), casa);
  assert.equal(e.horas, 80 / 60); assert.equal(e.zona, "Ribadeo, Lugo"); assert.equal(e.fecha, "marzo de 2026"); assert.equal(e.tipos[0], "playa");
  assert.equal(e.dato, "7,5 km · dificultad fácil"); assert.match(e.ninos, /A partir de 12 años/); assert.equal(e.dura, "Unas 3 h");
});
test("sitios sin situar, lejanos y corregidos", () => {
  assert.equal(adaptar(entrada([parada("A", null, null, null)]), casa).horas, undefined);
  assert.equal(adaptar(entrada([parada("A", 35, 136, null)]), casa).horas, null);
  const e = adaptar(entrada([parada("A", null, null, null, { confianza: "dudosa" })]), casa, { A: { lat: 43.4, lon: -8 } });
  assert.equal(e.paradas[0][3].confianza, "corregida"); assert.ok(e.aprox && e.horas > 0 && e.horas < 1);
  assert.equal(adaptar(entrada([]), casa).zona, "Sin sitio claro");
  assert.deepEqual(filtrar([e], { ninos: true }), []);
});
test("para qué escapada sirve", () => {
  assert.deepEqual(encaja(.5, .5, false), ["dia"]); assert.deepEqual(encaja(3, 2, false), ["finde", "puente"]);
  assert.deepEqual(encaja(null, 5, false), ["varios"]); assert.deepEqual(encaja(1, 3, true), ["dia", "finde", "puente"]);
  for (const h of [undefined, null, .2, 2, 5, 9]) for (const d of [null, .5, 1, 2, 3, 7]) assert.ok(encaja(h, d, false).length);
});
test("los cambios se suman a lo que ya había", () => assert.deepEqual([{ clave: "x", valor: { nota: "b" } }].reduce(aplicarOp, { x: { apetece: true }, y: {} }), { x: { apetece: true, nota: "b" }, y: {} }));
test("la edad de los niños avanza sola y manda en el filtro", () => {
  const ninos = { edades: [3, 7], en: "2020-06" };
  assert.deepEqual(["2020-06-20", "2021-05-20", "2021-06-20", "2025-07-01"].map(f => edadNinos({ ninos }, new Date(f))), [3, 3, 4, 8]);
  assert.equal(edadNinos({}), null);
  const con = min => adaptar(entrada([parada("A", 43.5, -7, 80)], { ninos: { apto: true, edad_minima: min } }), { ...casa, ninos: { edades: [5] } });
  assert.deepEqual([null, 5, 6].map(m => con(m).apto), [true, true, false]);
  assert.match(con(6).ninos, /mejor más adelante/); assert.match(textoIA([con(5)], "", [], "Lugo", 5), /con niños de 5 años/);
});
test("Baleares es en avión", () => {
  assert.equal(adaptar(entrada([parada("Palma", 39.57, 2.65, null)]), casa).horas, null);
  assert.ok(adaptar(entrada([parada("Valencia", 39.47, -0.38, null)]), casa).horas > 3);
});
test("novedades: dos semanas, sin contar la carga inicial", () => {
  const c = { novedades_desde: "2027-01-01" }, en = (a, h) => esNueva(a, c, new Date(h));
  assert.deepEqual([en("2027-01-03", "2027-01-03T18:00"), en("2027-01-03", "2027-01-16T18:00"), en("2027-01-03", "2027-01-17T10:00"), en("2026-12-31", "2027-01-02T10:00"), esNueva("2027-01-03", {}), en(null, "2027-01-03")], [true, true, false, false, false, false]);
  assert.equal(elDia("2027-01-03"), "el domingo 3 de enero");
});
test("poco conocida", () => {
  const e = adaptar(entrada([], { joya: { es: true, motivo: "Casi nadie va." } }), casa);
  assert.ok(e.joya); assert.equal(e.porque, "Casi nadie va."); assert.equal(adaptar(entrada([]), casa).joya, false);
});
