(function () {
  const core = window.ToolCore;
  const state = { left: null, right: null, report: null };
  const limit = Number(document.body.dataset.limit || 0);

  function fillMaps(side, header) {
    const guess = core.guessColumns(header || []);
    ["article", "price", "stock", "name"].forEach((role) => {
      const select = document.querySelector("#" + side + "-" + role);
      select.innerHTML = "";
      const blank = document.createElement("option");
      blank.value = "";
      blank.textContent = role === "stock" || role === "name" ? "не использовать" : "не выбран";
      select.appendChild(blank);
      (header || []).forEach((name, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = name || "столбец " + (index + 1);
        if (guess[role] === index) option.selected = true;
        select.appendChild(option);
      });
    });
  }

  function columns(side) {
    const read = (role) => {
      const value = document.querySelector("#" + side + "-" + role).value;
      return value === "" ? undefined : Number(value);
    };
    return { article: read("article"), price: read("price"), stock: read("stock"), name: read("name") };
  }

  async function readFile(file) {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const name = file.name.toLowerCase();
    if (name.endsWith(".xlsx")) {
      const book = XLSX.read(bytes, { type: "array", cellFormula: false, cellHTML: false });
      const sheet = book.Sheets[book.SheetNames[0]];
      if (!sheet) throw new Error("в книге нет листа");
      return { matrix: XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: "" }), kind: "xlsx" };
    }
    if (!name.endsWith(".csv") && !name.endsWith(".txt")) throw new Error("нужен CSV или XLSX");
    const decoded = core.decodeBytes(bytes);
    return { matrix: core.parseCsv(decoded.text), kind: decoded.encoding };
  }

  async function take(side, file) {
    const box = document.querySelector("#files");
    try {
      state[side] = await readFile(file);
      state.report = null;
      fillMaps(side, state[side].matrix[0]);
      box.textContent = (state.left ? "первый файл прочитан" : "первый файл не выбран") + ". " + (state.right ? "второй файл прочитан" : "второй файл не выбран") + ".";
      if (state.left && state.right) run();
    } catch (error) {
      state[side] = null;
      state.report = null;
      document.querySelector("#summary").textContent = "";
      document.querySelector("#result").textContent = "";
      box.textContent = "Файл не прочитан: " + error.message + " Предыдущий отчёт очищен.";
    }
  }

  function wire(id, side) {
    const input = document.querySelector(id);
    const zone = input.parentElement;
    input.addEventListener("change", () => { if (input.files[0]) take(side, input.files[0]); });
    zone.addEventListener("dragover", (event) => { event.preventDefault(); zone.classList.add("hot"); });
    zone.addEventListener("dragleave", () => zone.classList.remove("hot"));
    zone.addEventListener("drop", (event) => {
      event.preventDefault();
      zone.classList.remove("hot");
      if (event.dataTransfer.files[0]) take(side, event.dataTransfer.files[0]);
    });
  }

  function run() {
    if (!state.left || !state.right) {
      document.querySelector("#summary").textContent = "Нужны оба файла.";
      return;
    }
    const leftMap = columns("left");
    const rightMap = columns("right");
    if ([leftMap.article, leftMap.price, rightMap.article, rightMap.price].some((item) => item === undefined)) {
      state.report = null;
      document.querySelector("#summary").textContent = "Сравнение не выполнено: у каждого файла выберите свои столбцы артикула и цены.";
      document.querySelector("#result").textContent = "";
      return;
    }
    const left = core.indexTable(state.left.matrix, leftMap, limit);
    const right = core.indexTable(state.right.matrix, rightMap, limit);
    state.report = core.compare(left, right);
    const note = left.truncated || right.truncated ? " Бесплатная версия смотрит только первые " + limit + " строк каждого файла." : "";
    document.querySelector("#summary").textContent = "Изменились: " + state.report.changed.length + ". Новые: " + state.report.added.length + ". Пропали: " + state.report.removed.length + ". Ошибки: " + state.report.errors.length + ". Повторы: " + state.report.duplicates.length + "." + note;
    draw();
  }

  function shown() {
    const mode = document.querySelector("#filter").value;
    if (!state.report) return [];
    const line = (item, kind) => [item.article, item.old_price ?? "—", item.new_price ?? item.price ?? "—", item.delta ?? "", item.percent ?? "", item.old_stock ?? "—", item.new_stock ?? item.stock ?? "—", item.stock_delta ?? ""];
    if (mode === "changed") return state.report.changed.map((item) => line(item));
    if (mode === "added") return state.report.added.map((item) => [item.article, "—", item.price, "", "", "—", item.stock ?? "—", ""]);
    if (mode === "removed") return state.report.removed.map((item) => [item.article, item.price, "—", "", "", item.stock ?? "—", "—", ""]);
    if (mode === "bad") return state.report.errors.filter((item) => item && item.reason).map((item) => [item.article || "строка " + item.line, "", "", "", item.reason, "", "", ""]);
    return state.report.changed.map((item) => line(item))
      .concat(state.report.added.map((item) => [item.article, "—", item.price, "", "", "—", item.stock ?? "—", ""]))
      .concat(state.report.removed.map((item) => [item.article, item.price, "—", "", "", item.stock ?? "—", "—", ""]));
  }

  function draw() {
    const lines = ["<table><tr><th>Артикул</th><th>Цена была</th><th>Цена стала</th><th>₽</th><th>%</th><th>Остаток был</th><th>Остаток стал</th><th>±</th></tr>"];
    const html = (value) => core.safeText(value).replace(/[&<>]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[ch]));
    shown().forEach((row) => { lines.push("<tr>" + row.map((cell) => "<td>" + html(cell) + "</td>").join("") + "</tr>"); });
    lines.push("</table>");
    if (state.report.errors.length || state.report.duplicates.length) {
      lines.push("<p class='warn'>Ошибки и повторы есть в скачиваемом отчёте.</p>");
    }
    document.querySelector("#result").innerHTML = lines.join("");
  }

  function save(name, bytes, type) {
    const blob = new Blob([bytes], { type });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
    URL.revokeObjectURL(link.href);
  }

  document.querySelector("#run").addEventListener("click", run);
  document.querySelector("#filter").addEventListener("change", () => { if (state.report) draw(); });
  document.querySelector("#xlsx").addEventListener("click", () => {
    if (!state.report) return;
    const sheet = XLSX.utils.aoa_to_sheet(core.reportRows(state.report));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Отчёт");
    save("pricesync-report.xlsx", XLSX.write(book, { bookType: "xlsx", type: "array" }), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });
  document.querySelector("#csv").addEventListener("click", () => {
    if (!state.report) return;
    const text = core.toCsv(core.reportRows(state.report));
    save("pricesync-report.csv", text, "text/csv");
  });
  document.querySelector("#again").addEventListener("click", () => {
    state.left = null; state.right = null; state.report = null;
    document.querySelector("#file-left").value = "";
    document.querySelector("#file-right").value = "";
    document.querySelector("#summary").textContent = "";
    document.querySelector("#result").textContent = "";
    document.querySelector("#files").textContent = "";
  });
  wire("#file-left", "left");
  wire("#file-right", "right");
})();
