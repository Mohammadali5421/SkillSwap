function csvCell(value) {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function buildLedgerCsv(entries) {
  const rows = [
    ["date", "type", "amount", "skill", "bookingId"],
    ...entries.map((entry) => [
      new Date(entry.createdAt).toISOString(),
      entry.type,
      entry.amount,
      entry.skill,
      entry.bookingId,
    ]),
  ];
  return rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function downloadLedgerCsv(entries, memberName) {
  const blob = new Blob([buildLedgerCsv(entries)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${memberName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-") || "member"}-skillswap-ledger.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
