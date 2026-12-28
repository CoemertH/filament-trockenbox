// Sucht in einem kopierten Text nach Herstellerangaben. Was nicht sicher erkannt wird, bleibt leer.
window.Hersteller = (() => {
  "use strict";
  const RANGE = "(\\d{2,3})(?:\\s*°?\\s*C?\\s*(?:-|–|—|~|bis|to)\\s*(\\d{2,3}))?\\s*(?:°\\s*C?|℃|Grad|C\\b)";
  const temp = (s, min, max) => {
    for (const m of s.matchAll(new RegExp(RANGE, "gi"))) {
      const a = Number(m[1]), b = m[2] ? Number(m[2]) : 0;
      if (a >= min && a <= max && (!b || (b >= a && b <= max))) return a + (b && b !== a ? "–" + b : "");
    }
    return "";
  };
  const hours = (s) => {
    const m = /(\d{1,2})(?:\s*(?:-|–|—|~|bis|to)\s*(\d{1,2}))?\s*\+?\s*(?:h\b|hrs?\b|hours?\b|std\b|stunden?\b)/i.exec(s);
    return m ? m[1] + (m[2] ? "–" + m[2] : "") : "";
  };
  const DRY = /trock|dry/i, BED = /bett|\bbed\b|heatbed|hot ?bed|druckplatte|build plate|bed temp/i,
    NOZZLE = /düse|nozzle|hot ?end|extru|druck ?temperatur|print(?:ing)? ?temp/i;
  function find(text) {
    const parts = String(text).replace(/\u00a0/g, " ").split(/[\n;|]+|,(?=\s)|\.(?=\s)|\t/).map((s) => s.trim()).filter(Boolean);
    const out = { druck: "", druckbett: "", trocknung: "" };
    let dryT = "", dryH = "";
    parts.forEach((s, i) => {
      const any = (x) => DRY.test(x) || BED.test(x) || NOZZLE.test(x);
      const near = [s]; // In Tabellen steht der Wert oft erst in der nächsten Zeile.
      for (let k = i + 1; k < parts.length && k <= i + 2 && !any(parts[k]); k++) near.push(parts[k]);
      const pick = (f) => { for (const x of near) { const v = f(x); if (v) return v; } return ""; };
      if (DRY.test(s)) { dryT ||= pick((x) => temp(x, 35, 120)); dryH ||= pick(hours); return; }
      if (BED.test(s)) {
        out.druckbett ||= pick((x) => temp(x, 20, 130));
        if (!NOZZLE.test(s)) return;
      }
      if (NOZZLE.test(s)) out.druck ||= pick((x) => temp(x, 150, 350));
    });
    if (out.druck) out.druck += " °C";
    if (out.druckbett) out.druckbett += " °C";
    out.trocknung = [dryT && dryT + " °C", dryH && dryH + (dryH === "1" ? " Stunde" : " Stunden")].filter(Boolean).join(" · ");
    return out;
  }
  // Empfehlung „65 °C · 6 Stunden“ in Zahlen für das Trocknungsformular.
  const drying = (s) => { const first = String(s).split(" / ")[0]; return { temperature: Number(temp(first, 30, 150).split("–")[0]) || "", hours: Number(hours(first).split("–")[0]) || "" }; };
  return { find, drying };
})();
