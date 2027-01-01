/* Runs a module of static/games/js/wasm/, which tools/blood/build.mjs makes. The bytes come
   inside the script, so the two are never from different versions. A new instance each time:
   a round's memory goes away with the round. DOM-free. */
export async function loadWasm(base64) {
  const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
  const { instance } = await WebAssembly.instantiate(bytes);
  instance.exports.__wasm_call_ctors?.();
  return instance.exports;
}
