(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ToolCore = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  const ROLES = {
    article: ["артикул", "article", "sku", "код", "code", "штрихкод", "barcode"],
    price: ["цена", "price", "cost", "стоимость"],
    stock: ["остаток", "stock", "qty", "количество", "наличие"],
    name: ["название", "name", "товар", "наименование"],
  };

  function norm(value) {
    return String(value ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function guessColumns(header) {
    const found = {};
    header.forEach((cell, index) => {
      const name = norm(cell);
      Object.keys(ROLES).forEach((role) => {
        if (found[role] === undefined && ROLES[role].includes(name)) found[role] = index;
      });
    });
    return found;
  }

  function money(value) {
    let text = String(value ?? "").replace(/\u00a0/g, " ").trim();
    if (!text) return { ok: false, reason: "пустая цена" };
    text = text.replace(/\s/g, "");
    const lastComma = text.lastIndexOf(",");
    const lastDot = text.lastIndexOf(".");
    if (lastComma >= 0 && lastDot >= 0) text = lastComma > lastDot ? text.replace(/\./g, "").replace(",", ".") : text.replace(/,/g, "");
    else if (lastComma >= 0) text = text.replace(",", ".");
    const number = Number(text);
    if (!Number.isFinite(number)) return { ok: false, reason: "цена не число" };
    if (number < 0) return { ok: false, reason: "отрицательная цена", value: number };
    return { ok: true, value: number };
  }

  function stock(value) {
    const text = String(value ?? "").trim();
    if (!text) return null;
    const parsed = money(text);
    return parsed.ok || parsed.reason === "отрицательная цена" ? parsed.value : null;
  }

  function detectDelimiter(text) {
    const sample = String(text || "").split(/\r?\n/).slice(0, 20).join("\n");
    const scores = { ";": 0, ",": 0, "\t": 0 };
    let quoted = false;
    for (let i = 0; i < sample.length; i++) {
      const ch = sample[i];
      if (ch === '"') quoted = !quoted;
      else if (!quoted && scores[ch] !== undefined) scores[ch] += 1;
    }
    return Object.entries(scores).sort((a, b) => b[1] - a[1])[0][1] ? Object.entries(scores).sort((a, b) => b[1] - a[1])[0][0] : ",";
  }

  function parseCsv(text, delimiter) {
    const rows = [];
    let row = [];
    let cell = "";
    let quoted = false;
    const src = String(text || "").replace(/^\uFEFF/, "");
    const sep = delimiter || detectDelimiter(src);
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (quoted && ch === '"' && src[i + 1] === '"') { cell += '"'; i++; continue; }
      if (ch === '"') { quoted = !quoted; continue; }
      if (!quoted && ch === sep) { row.push(cell); cell = ""; continue; }
      if (!quoted && (ch === "\n" || ch === "\r")) {
        if (ch === "\r" && src[i + 1] === "\n") i++;
        row.push(cell); rows.push(row); row = []; cell = ""; continue;
      }
      cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((item) => item.some((part) => String(part).trim()));
  }

  function decodeBytes(bytes) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(data);
    if (!utf8.includes("\uFFFD")) return { text: utf8, encoding: "utf-8" };
    return { text: new TextDecoder("windows-1251").decode(data), encoding: "windows-1251" };
  }

  function indexTable(matrix, columns, limit) {
    const article = columns.article;
    const price = columns.price;
    const rows = {};
    const duplicates = [];
    const errors = [];
    if (article === undefined || price === undefined) {
      return { rows, duplicates, errors: ["нужны столбцы артикула и цены"] };
    }
    const body = matrix.slice(1).filter((row) => row.some((cell) => String(cell ?? "").trim()));
    const capped = limit > 0 ? body.slice(0, limit) : body;
    capped.forEach((row, index) => {
      const line = index + 2;
      const code = String(row[article] ?? "").trim();
      if (!code) { errors.push({ line, reason: "пустой артикул" }); return; }
      const amount = money(row[price]);
      if (!amount.ok) { errors.push({ line, article: code, reason: amount.reason }); return; }
      if (rows[code]) { duplicates.push({ line, article: code }); return; }
      rows[code] = {
        article: code,
        name: columns.name === undefined ? "" : String(row[columns.name] ?? "").trim(),
        price: amount.value,
        stock: columns.stock === undefined ? null : stock(row[columns.stock]),
      };
    });
    return { rows, duplicates, errors, truncated: limit > 0 && body.length > limit, seen: capped.length };
  }

  function percent(oldPrice, newPrice) {
    if (!oldPrice) return null;
    return Math.round(((newPrice - oldPrice) / oldPrice) * 1000) / 10;
  }

  function compare(left, right) {
    const changed = [];
    Object.keys(right.rows).forEach((code) => {
      const previous = left.rows[code];
      const item = right.rows[code];
      if (!previous) return;
      if (previous.price === item.price && previous.stock === item.stock) return;
      changed.push({
        article: code,
        name: item.name || previous.name,
        old_price: previous.price,
        new_price: item.price,
        delta: Math.round((item.price - previous.price) * 100) / 100,
        percent: percent(previous.price, item.price),
        old_stock: previous.stock,
        new_stock: item.stock,
        stock_delta: previous.stock === null || item.stock === null ? null : item.stock - previous.stock,
      });
    });
    const added = Object.keys(right.rows).filter((code) => !left.rows[code]).map((code) => right.rows[code]);
    const removed = Object.keys(left.rows).filter((code) => !right.rows[code]).map((code) => left.rows[code]);
    return { changed, added, removed, duplicates: left.duplicates.concat(right.duplicates), errors: left.errors.concat(right.errors) };
  }

  function safeText(value) {
    if (typeof value === "number") return String(value);
    const text = String(value ?? "");
    return /^[=+\-@\t\r]/.test(text) ? "'" + text : text;
  }

  function reportRows(report) {
    const rows = [["Артикул", "Название", "Статус", "Цена была", "Цена стала", "Изменение ₽", "Изменение %", "Остаток был", "Остаток стал", "Изменение остатка"]];
    report.changed.forEach((item) => rows.push([safeText(item.article), safeText(item.name), "изменилась", item.old_price, item.new_price, item.delta, item.percent ?? "", item.old_stock ?? "", item.new_stock ?? "", item.stock_delta ?? ""]));
    report.added.forEach((item) => rows.push([safeText(item.article), safeText(item.name), "новый", "", item.price, "", "", "", item.stock ?? "", ""]));
    report.removed.forEach((item) => rows.push([safeText(item.article), safeText(item.name), "пропал", item.price, "", "", "", item.stock ?? "", "", ""]));
    report.errors.forEach((item) => rows.push([safeText(item.article || ""), "", "ошибка", "", "", "", "", "", "", safeText(item.reason)]));
    report.duplicates.forEach((item) => rows.push([safeText(item.article), "", "повтор", "", "", "", "", "", "", "строка " + item.line]));
    return rows;
  }

  function checkCatalog(matrix, columns) {
    const indexed = indexTable(matrix, columns, 0);
    return { errors: indexed.errors, duplicates: indexed.duplicates, goods: Object.keys(indexed.rows).length };
  }

  function csvCell(value) {
    const text = safeText(value);
    return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function toCsv(rows) {
    return rows.map((row) => row.map(csvCell).join(",")).join("\n");
  }

  return { ROLES, norm, guessColumns, money, detectDelimiter, parseCsv, decodeBytes, indexTable, compare, safeText, reportRows, checkCatalog, percent, toCsv };
});
