// Change only the addressed XML parts. Untouched media, styles and relationships travel intact.
import { strFromU8, strToU8, zipSync, unzipSync, type Unzipped } from "fflate";
import { toBase64, fromBase64 } from "./model";
export const formats = { docx: "Word", xlsx: "Excel", pdf: "PDF", txt: "Text", md: "Markdown", csv: "CSV" };
export type Format = keyof typeof formats;
export const mime = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
};
export function fileType(name: string) {
  const ext = name.split(".").pop()?.toLowerCase();
  return ext && Object.hasOwn(formats, ext) ? (ext as Format) : null;
}
export function encode(type: Format, bytes: Uint8Array) {
  return JSON.stringify({ format: "drive.office.v1", type, data: toBase64(new Uint8Array(bytes).buffer) });
}
export function decode(body: string) {
  if (body.startsWith('{"format":"drive.office.v1",')) {
    const { type, data } = JSON.parse(body);
    if (!Object.hasOwn(formats, type) || typeof data !== "string") throw Error("Unknown document.");
    return { type: type as Format, bytes: fromBase64(data) };
  }
  return { type: "txt" as const, bytes: strToU8(body) };
}
const ns = "http://schemas.openxmlformats.org/";
const word = ns + "wordprocessingml/2006/main",
  excel = ns + "spreadsheetml/2006/main",
  rel = ns + "officeDocument/2006/relationships";
const header = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function xml(src: string) {
  if (/<!DOCTYPE|<!ENTITY/i.test(src)) throw Error("Unsupported document.");
  const doc = new DOMParser().parseFromString(src, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("Invalid document.");
  return doc;
}
function serialize(doc: Document) {
  return strToU8(header + new XMLSerializer().serializeToString(doc.documentElement));
}
function blank(type: "docx" | "xlsx") {
  const parts: Unzipped = {};
  const sheet = type === "xlsx",
    file = sheet ? "xl/workbook.xml" : "word/document.xml";
  const add = (path: string, body: string) => {
    parts[path] = strToU8(header + body);
  };
  const relationships = (name: string, target: string) =>
    '<Relationships xmlns="' +
    ns +
    'package/2006/relationships"><Relationship Id="rId1" Type="' +
    rel +
    "/" +
    name +
    '" Target="' +
    target +
    '"/></Relationships>';
  add("_rels/.rels", relationships("officeDocument", file));
  add(
    "[Content_Types].xml",
    '<Types xmlns="' +
      ns +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/' +
      file +
      '" ContentType="' +
      mime[type] +
      '.main+xml"/>' +
      (sheet
        ? '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'
        : "") +
      "</Types>",
  );
  if (sheet) {
    add(
      file,
      '<workbook xmlns="' +
        excel +
        '" xmlns:r="' +
        rel +
        '"><sheets><sheet name="Sheet 1" sheetId="1" r:id="rId1"/></sheets></workbook>',
    );
    add("xl/_rels/workbook.xml.rels", relationships("worksheet", "worksheets/sheet1.xml"));
    add("xl/worksheets/sheet1.xml", '<worksheet xmlns="' + excel + '"><sheetData/></worksheet>');
  } else
    add(
      file,
      '<w:document xmlns:w="' +
        word +
        '"><w:body><w:p><w:r><w:t/></w:r></w:p><w:sectPr/></w:body></w:document>',
    );
  return parts;
}
function parts(type: "docx" | "xlsx", data?: Uint8Array) {
  if (!data) return blank(type);
  let expanded = 0,
    count = 0;
  const files = unzipSync(data, {
    filter(entry) {
      if (
        ++count > 3000 ||
        (expanded += entry.originalSize) > 32 * 1024 * 1024 ||
        /(^|\/)\.\.(\/|$)|vbaProject\.bin|_xmlsignatures/i.test(entry.name)
      )
        throw Error("This package is read only.");
      return true;
    },
  });
  return files;
}
const elements = (node: Document | Element, space: string, key: string) =>
  Array.from(node.getElementsByTagNameNS(space, key));
export type Block = { text: string; style: "Body" | "Heading" | "Bold" | "Italic" };
export function wordFile(bytes?: Uint8Array) {
  const pkg = parts("docx", bytes),
    path = "word/document.xml",
    doc = xml(strFromU8(pkg[path])),
    body = elements(doc, word, "body")[0];
  if (
    !body ||
    elements(doc, word, "documentProtection").length ||
    (pkg["word/settings.xml"] && strFromU8(pkg["word/settings.xml"]).includes("documentProtection"))
  )
    throw Error("Read only.");
  const paragraphs = elements(body, word, "p").filter((p) => !elements(p, word, "p").length);
  if (paragraphs.length > 2000) throw Error("Large document.");
  const blocks: Block[] = paragraphs.map((p) => ({
    text: elements(p, word, "t")
      .map((t) => t.textContent)
      .join(""),
    style: "Body",
  }));
  return {
    blocks,
    save(input: Block[]) {
      input.forEach(({ text, style }, i) => {
        if (blocks[i]?.text === text && style === blocks[i].style) return;
        const create = (key: string) => doc.createElementNS(word, "w:" + key);
        const p =
          paragraphs[i] ||
          body.insertBefore(
            create("p"),
            elements(body, word, "sectPr").find((el) => el.parentNode === body) || null,
          );
        const texts = elements(p, word, "t");
        // Preserve run boundaries and embedded objects. Rewrite only changed text.
        const nodes = texts.length ? texts : [p.appendChild(create("r")).appendChild(create("t"))];
        let pos = 0;
        nodes.forEach((node, j) => {
          const end = j === nodes.length - 1 ? text.length : pos + (node.textContent?.length || 0);
          node.textContent = text.slice(pos, end);
          pos = end;
          node.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        });
        if (style !== "Body")
          for (const run of elements(p, word, "r")) {
            const prop = elements(run, word, "rPr")[0] || run.insertBefore(create("rPr"), run.firstChild);
            for (const attr of style === "Heading" ? ["b", "sz"] : style === "Bold" ? ["b"] : ["i"]) {
              const el = elements(prop, word, attr)[0] || prop.appendChild(create(attr));
              el.setAttributeNS(word, "w:val", attr === "sz" ? "36" : "1");
            }
          }
      });
      pkg[path] = serialize(doc);
      return zipSync(pkg, { level: 3 });
    },
  };
}
export function letter(col: number): string {
  return (col > 26 ? letter(Math.floor((col - 1) / 26)) : "") + String.fromCharCode(65 + ((col - 1) % 26));
}
function position(ref: string) {
  const match = /^([A-Z]+)(\d+)$/.exec(ref);
  if (!match) throw Error("Unsupported cell.");
  return { col: [...match[1]].reduce((n, c) => 26 * n + c.charCodeAt(0) - 64, 0), row: Number(match[2]) };
}
export function workbook(bytes?: Uint8Array) {
  const pkg = parts("xlsx", bytes);
  const read = (path: string) => xml(strFromU8(pkg[path]));
  const book = read("xl/workbook.xml");
  const relationships = elements(
    read("xl/_rels/workbook.xml.rels"),
    ns + "package/2006/relationships",
    "Relationship",
  );
  const strings = pkg["xl/sharedStrings.xml"]
    ? elements(read("xl/sharedStrings.xml"), excel, "si").map((si) =>
        elements(si, excel, "t")
          .map((t) => t.textContent)
          .join(""),
      )
    : [];
  const sheets = elements(book, excel, "sheet")
    .filter((s) => !s.hasAttribute("state") || s.getAttribute("state") === "visible")
    .map((sheet) => {
      const id = sheet.getAttributeNS(rel, "id");
      const target = relationships.find((r) => r.getAttribute("Id") === id)?.getAttribute("Target") || "";
      const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
      const doc = read(path),
        table = elements(doc, excel, "sheetData")[0];
      if (!table || elements(doc, excel, "sheetProtection").length) throw Error("Protected sheet.");
      const cells: Record<string, string> = {};
      let rows = 12,
        cols = 6;
      for (const c of elements(table, excel, "c")) {
        const ref = c.getAttribute("r")!,
          { row, col } = position(ref);
        rows = Math.max(rows, row);
        cols = Math.max(cols, col);
        const value = elements(c, excel, "v")[0]?.textContent || "",
          f = elements(c, excel, "f")[0];
        cells[ref] = f
          ? "=" + f.textContent
          : c.getAttribute("t") === "s"
            ? strings[Number(value)] || ""
            : c.getAttribute("t") === "inlineStr"
              ? elements(c, excel, "t")
                  .map((t) => t.textContent)
                  .join("")
              : value;
      }
      return { name: sheet.getAttribute("name") || "Sheet", doc, table, path, rows, cols, cells };
    });
  if (!sheets.length) throw Error("Missing sheet.");
  return {
    sheets,
    save(changes: Record<string, string>[]) {
      sheets.forEach(({ doc, table, path, cells }, i) => {
        const create = (tag: string) => doc.createElementNS(excel, tag);
        const rows = new Map(elements(table, excel, "row").map((r) => [Number(r.getAttribute("r")), r]));
        for (const [ref, value] of Object.entries(changes[i])) {
          if ((cells[ref] ?? "") === value) continue;
          const { row, col } = position(ref);
          let r = rows.get(row);
          if (!r) {
            const after = Array.from(table.children).find((el) => Number(el.getAttribute("r")) > row);
            r = table.insertBefore(create("row"), after || null);
            r.setAttribute("r", String(row));
            rows.set(row, r);
          }
          const list = elements(r, excel, "c");
          const c =
            list.find((el) => el.getAttribute("r") === ref) ||
            r.insertBefore(create("c"), list.find((el) => position(el.getAttribute("r")!).col > col) || null);
          c.setAttribute("r", ref);
          if (elements(c, excel, "f").some((el) => el.hasAttribute("t")))
            throw Error("Grouped formulas must be edited in Excel.");
          c.replaceChildren();
          if (value.startsWith("=")) {
            if (!/^=(SUM|MAX|MIN|AVERAGE|COUNT)\([A-Z]+\d+:[A-Z]+\d+\)$|^=[A-Z\d .+\-*/()]+$/i.test(value))
              throw Error("Use arithmetic or a simple range formula.");
            c.removeAttribute("t");
            c.appendChild(create("f")).textContent = value.slice(1);
          } else if (/^-?(0|[1-9]\d{0,13})(\.\d+)?$/.test(value)) {
            c.setAttribute("t", "n");
            c.appendChild(create("v")).textContent = value;
          } else {
            c.setAttribute("t", "inlineStr");
            c.appendChild(create("is")).appendChild(create("t")).textContent = value;
          }
        }
        elements(doc, excel, "dimension")[0]?.remove();
        pkg[path] = serialize(doc);
      });
      const calc =
        elements(book, excel, "calcPr")[0] ||
        book.documentElement.appendChild(book.createElementNS(excel, "calcPr"));
      calc.setAttribute("fullCalcOnLoad", "1");
      pkg["xl/workbook.xml"] = serialize(book);
      return zipSync(pkg, { level: 3 });
    },
  };
}
