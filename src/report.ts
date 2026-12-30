import fs from "node:fs";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import nodemailer from "nodemailer";
import type { Report } from "./news.ts";

const font = (kind: string) => {
  const file = [`/usr/share/fonts/truetype/noto/NotoSans-${kind}.ttf`, `/usr/share/fonts/truetype/liberation/LiberationSans-${kind}.ttf`].find((f) => fs.existsSync(f));
  return file ?? (kind === "Bold" ? "Helvetica-Bold" : "Helvetica");
};
const ink = "#1d2a26", soft = "#5d6b66", green = "#1f6b52", line = "#d5ddd9";

/** Send a finished document with its files. */
export async function sendFiles(title: string, text: string, files: { filename: string; content: Buffer }[]) {
  if (!emailReady) throw new Error("Email is not set up yet. Fill in the email lines in the .env file, then restart.");
  await mailer().sendMail({ from: SMTP_USER, to: EMAIL_TO, subject: title, text, attachments: files });
}

/** Draw the report on at most 2 A4 pages. Returns how many stories did not fit. */
export async function renderPdf(report: Report): Promise<{ pdf: Buffer; left: number }> {
  const margin = 44, qrMax = 100;
  const doc = new PDFDocument({ size: "A4", margin, info: { Title: `${report.title ?? "AI news"}, ${report.date}` } });
  const chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const finished = new Promise<void>((resolve) => doc.on("end", () => resolve()));
  doc.registerFont("text", font("Regular")).registerFont("bold", font("Bold"));

  const width = doc.page.width - margin * 2, textWidth = width - qrMax - 16, bottom = doc.page.height - margin;
  doc.font("bold").fontSize(23).fillColor(ink).text(report.title ?? "Your AI news", margin, margin);
  doc.font("text").fontSize(10).fillColor(soft).text(`${report.date}. Scan a code to read the full story.`);
  doc.moveDown(0.6).fontSize(11).fillColor(ink).text(report.intro, { width, lineGap: 2 });

  let y = doc.y + 14, page = 1, topic = "", left = 0;
  for (const s of report.stories) {
    const qr = s.url.length > 150 ? qrMax : 78; // Long links make dense codes, so print them bigger.
    const newTopic = s.topic !== topic;
    const parts: [string, number, string, string][] = [
      ["bold", 12, ink, s.title],
      ["text", 8.5, soft, s.source],
      ["text", 10, ink, s.what ?? "Headline only. Scan the code for the full story."],
      ...(s.why ? [["text", 10, green, `Why it matters: ${s.why}`] as [string, number, string, string]] : []),
    ];
    const textHeight = parts.reduce((h, [f, size, , t]) => h + doc.font(f).fontSize(size).heightOfString(t, { width: textWidth, lineGap: 1 }) + 3, 0);
    const height = Math.max(textHeight, qr) + (newTopic ? 24 : 0);
    if (y + height > bottom) {
      if (page === 2) { left++; continue; }
      doc.addPage(); page++; y = margin;
    }
    if (newTopic) {
      doc.moveTo(margin, y).lineTo(margin + width, y).lineWidth(0.7).strokeColor(line).stroke();
      doc.font("bold").fontSize(10).fillColor(green).text(s.topic, margin, y + 6, { width });
      y += 24; topic = s.topic;
    }
    const png = await QRCode.toBuffer(s.url, { errorCorrectionLevel: "L", margin: 2, width: 500 });
    doc.image(png, margin + width - qr, y, { width: qr, link: s.url } as PDFKit.Mixins.ImageOption);
    let ty = y;
    for (const [f, size, color, t] of parts) {
      doc.font(f).fontSize(size).fillColor(color).text(t, margin, ty, { width: textWidth, lineGap: 1 });
      ty = doc.y + 3;
    }
    y = Math.max(ty, y + qr) + 12;
  }
  doc.end();
  await finished;
  return { pdf: Buffer.concat(chunks), left };
}

/** Turn a finished text into a clean PDF, with headings, lists, links and page numbers. */
export async function renderDoc(md: string): Promise<Buffer> {
  const margin = 56, doc = new PDFDocument({ size: "A4", margin, bufferPages: true, info: { Title: md.match(/^# (.+)/m)?.[1] ?? "Report" } }), chunks: Buffer[] = [];
  doc.on("data", (c: Buffer) => chunks.push(c));
  const finished = new Promise<void>((resolve) => doc.on("end", () => resolve()));
  doc.registerFont("text", font("Regular")).registerFont("bold", font("Bold"));
  const width = doc.page.width - margin * 2;
  /** One line that can hold bold parts and links. */
  const rich = (text: string, x: number, size = 10.5) => {
    const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https?:[^\s)]+\))/).filter(Boolean);
    doc.fontSize(size); doc.x = x;
    parts.forEach((p, i) => {
      const link = p.match(/^\[([^\]]+)\]\((.+)\)$/), bold = p.startsWith("**"), more = { continued: i < parts.length - 1, lineGap: 2.5, width: width - (x - margin), link: null as unknown as string, underline: false };
      if (link) doc.font("text").fillColor(green).text(link[1]!, { ...more, link: link[2]!, underline: true }); else doc.font(bold ? "bold" : "text").fillColor(ink).text(bold ? p.slice(2, -2) : p, more);
    });
  };
  for (const raw of md.split("\n")) {
    const l = raw.trim(), h = l.match(/^(#{1,4}) (.+)/), item = l.match(/^([-*]|\d+\.) (.+)/);
    if (!l) continue;
    if (h) {
      const size = [0, 21, 14.5, 12, 11][h[1]!.length]!;
      if (doc.y > doc.page.height - margin - 80) doc.addPage();
      doc.moveDown(h[1]!.length === 1 ? 0.2 : 0.8);
      if (h[1]!.length === 2) { doc.moveTo(margin, doc.y - 4).lineTo(margin + width, doc.y - 4).lineWidth(0.6).strokeColor(line).stroke(); }
      doc.font("bold").fontSize(size).fillColor(h[1]!.length === 2 ? green : ink).text(h[2]!.replace(/\*\*/g, ""), margin, doc.y, { width, lineGap: 1 }).moveDown(0.3);
    } else if (item) {
      if (doc.y > doc.page.height - margin - 28) doc.addPage();
      const y = doc.y; doc.font("text").fontSize(10.5).fillColor(green).text(/\d/.test(item[1]!) ? item[1]! : "•", margin, y, { width: 22, lineBreak: false }); doc.y = y; rich(item[2]!, margin + 20); doc.moveDown(0.25);
    } else { rich(l.replace(/^\|/, "").replace(/\|/g, "  "), margin); doc.moveDown(0.45); }
  }
  const { count } = doc.bufferedPageRange();
  for (let i = 0; i < count; i++) { doc.switchToPage(i); doc.page.margins.bottom = 0; doc.font("text").fontSize(8.5).fillColor(soft).text(`agents.workspace    ${i + 1} / ${count}`, margin, doc.page.height - 36, { width, align: "right" }); }
  doc.end(); await finished;
  return Buffer.concat(chunks);
}

const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, EMAIL_TO } = process.env;
export const emailReady = Boolean(SMTP_HOST && SMTP_USER && SMTP_PASS && EMAIL_TO);

/** A short note from an agent when nobody is in the office. */
export async function sendNote(from: string, subject: string, body: string) {
  await mailer().sendMail({ from: { name: `${from} at the office`, address: SMTP_USER! }, to: EMAIL_TO, subject, text: body });
}

function mailer() {
  const port = Number(SMTP_PORT || 465);
  return nodemailer.createTransport({ host: SMTP_HOST, port, secure: port === 465, requireTLS: port !== 465, auth: { user: SMTP_USER, pass: SMTP_PASS } });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export async function sendReport(report: Report, pdf: Buffer) {
  if (!emailReady) throw new Error("Email is not set up yet. Fill in the email lines in the .env file, then restart.");
  await mailer().sendMail({
    from: SMTP_USER, to: EMAIL_TO, subject: `${report.title ?? "AI news"}, ${report.date}`,
    text: `${report.intro}\n\n${report.stories.map((s) => `${s.title}\n${s.what ?? ""}\n${s.url}`).join("\n\n")}`,
    html: `<div style="font-family:sans-serif;max-width:600px;color:${ink}"><p>${esc(report.intro)}</p>${report.stories.map((s) => `<h3 style="margin-bottom:4px"><a style="color:${green}" href="${esc(s.url)}">${esc(s.title)}</a></h3><p style="margin-top:0">${esc(s.what ?? "Headline only.")}</p>`).join("")}<p>The printable version with QR codes is attached.</p></div>`,
    attachments: [{ filename: `news-${new Date().toLocaleDateString("en-CA")}.pdf`, content: pdf }],
  });
}
