export function downloadWorkspaceCsv(rows: (string | number)[][], fileName: string) {
  const csv = rows.map(row => row.map(value => {
    const cell = String(value);
    const text = typeof value === "string" && /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(cell) ? "'" + cell : cell;
    return `"${text.replaceAll('"', '""')}"`;
  }).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = fileName;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
