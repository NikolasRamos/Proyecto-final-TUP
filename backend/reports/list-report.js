import PDFDocument from "pdfkit";

function csvCell(value) {
  let text = String(value ?? "");
  if (
    typeof value === "string" &&
    /^(?:[\t\r\n]|\s*[-=+@＝＋－＠])/u.test(text)
  ) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}

export function createListCsv({ columns, rows }) {
  const header = columns.map(([label]) => label);
  return (
    "\uFEFF" +
    [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") +
    "\r\n"
  );
}

export function createListPdf({ title, columns, rows }) {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({
      size: "A4",
      layout: "landscape",
      margin: 36,
      info: { Title: title },
    });
    const chunks = [];
    pdf.on("data", (chunk) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    const left = pdf.page.margins.left;
    const top = pdf.page.margins.top;
    const width = pdf.page.width - left - pdf.page.margins.right;
    const bottom = pdf.page.height - pdf.page.margins.bottom;
    const totalWeight = columns.reduce((sum, [, weight]) => sum + weight, 0);
    const widths = columns.map(([, weight]) => (width * weight) / totalWeight);
    const padding = 6;
    let y;
    let page = 0;

    function pdfText(value) {
      return String(value ?? "")
        .replace(/\s+/gu, " ")
        .trim();
    }

    function measure(values) {
      return (
        Math.max(
          ...values.map((value, index) =>
            pdf.heightOfString(pdfText(value), {
              width: widths[index] - padding * 2,
            }),
          ),
        ) +
        padding * 2
      );
    }

    function drawRow(values, height, background, textColor) {
      if (background) pdf.rect(left, y, width, height).fill(background);
      let x = left;
      for (const [index, value] of values.entries()) {
        pdf
          .fillColor(textColor)
          .text(pdfText(value), x + padding, y + padding, {
            width: widths[index] - padding * 2,
          });
        x += widths[index];
      }
      y += height;
    }

    function drawHeading() {
      page++;
      pdf
        .fillColor("#172033")
        .font("Helvetica-Bold")
        .fontSize(21)
        .text(title, left, top);
      pdf
        .fillColor("#526078")
        .font("Helvetica")
        .fontSize(10)
        .text(`${rows.length} registros · Página ${page}`, left, top + 31);
      y = top + 55;
      const labels = columns.map(([label]) => label);
      pdf.font("Helvetica-Bold").fontSize(9);
      drawRow(labels, measure(labels), "#243F9B", "#FFFFFF");
      pdf.font("Helvetica").fontSize(9);
    }

    drawHeading();
    for (const [index, row] of rows.entries()) {
      const height = measure(row);
      if (y + height > bottom) {
        pdf.addPage();
        drawHeading();
      }
      drawRow(row, height, index % 2 === 0 ? "#F1F4FF" : null, "#172033");
    }
    if (!rows.length) {
      pdf
        .fillColor("#526078")
        .fontSize(10)
        .text("No se encontraron registros.", left, y + 12);
    }
    pdf.end();
  });
}
