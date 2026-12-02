(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.OliviaCommerce = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function bestOffers(suppliers, previous) {
    const codes = [];
    const seen = {};
    (suppliers || []).forEach((supplier) => {
      Object.keys((supplier && supplier.rows) || {}).forEach((code) => {
        if (!seen[code]) {
          seen[code] = true;
          codes.push(code);
        }
      });
    });
    return codes.map((code) => {
      const options = [];
      (suppliers || []).forEach((supplier) => {
        const item = supplier.rows[code];
        if (!item || item.stock === 0) return;
        options.push({
          supplier: supplier.name,
          name: item.name,
          price: item.price,
          stock: item.stock,
        });
      });
      options.sort((left, right) => left.price - right.price || left.supplier.localeCompare(right.supplier, "ru"));
      const prior = previous && Object.prototype.hasOwnProperty.call(previous, code) ? previous[code] : null;
      if (!options.length) {
        return { article: code, status: "нет в наличии", previous: prior, delta: null };
      }
      const best = options[0];
      return {
        article: code,
        status: "есть",
        name: best.name,
        supplier: best.supplier,
        price: best.price,
        stock: best.stock,
        alternatives: options.length - 1,
        previous: prior,
        delta: prior === null ? null : Math.round((best.price - prior) * 100) / 100,
      };
    });
  }

  return { bestOffers };
});
