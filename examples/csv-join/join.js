(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OliviaJoin = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function parse(text) {
    return String(text || "").replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim()).map((line) => line.split(","));
  }

  function join(firstText, secondText) {
    const first = parse(firstText);
    const second = parse(secondText);
    if (!first.length) return [];
    const header = first[0];
    const body = first.slice(1);
    if (second.length && second[0].join(",") === header.join(",")) body.push(...second.slice(1));
    else body.push(...second);
    const seen = {};
    const rows = [header];
    body.forEach((row) => {
      if (!row.some((cell) => String(cell).trim())) return;
      const key = row.join("\u0000");
      if (seen[key]) return;
      seen[key] = true;
      rows.push(row);
    });
    return rows;
  }

  return { join };
});
