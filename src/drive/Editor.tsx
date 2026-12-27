import { useEffect, useRef, useState } from "react";
import { Download, Plus, Save } from "lucide-react";
import { download } from "./engine";
import {
  formats,
  decode,
  encode,
  wordFile,
  workbook,
  fileType,
  letter,
  mime,
  type Block,
  type Format,
} from "./office";
import type { Opened } from "./model";

type Props = {
  canDownload?: boolean;
  name: string;
  original?: Opened;
  body?: string;
  edit: boolean;
  currentVersion?: boolean;
  busy: boolean;
  save: (name: string, body: string) => Promise<void>;
  rename?: (name: string) => void;
};
async function prepare(type: Format, bytes?: Uint8Array) {
  if (bytes && bytes.length > 12 * 1024 * 1024) throw Error("Large file.");
  if (type === "docx") return { word: wordFile(bytes) };
  if (type === "xlsx") return { book: workbook(bytes) };
  if (type === "pdf" && bytes) {
    const { PDFDocument, PDFTextField, PDFSignature } = await import("pdf-lib");
    const file = await PDFDocument.load(bytes, { updateMetadata: false });
    const fields = file.getForm().getFields();
    if (fields.some((f) => f instanceof PDFSignature)) throw Error("Signed PDF.");
    return {
      pdf: {
        count: file.getPageCount(),
        fields: fields.flatMap((f) =>
          f instanceof PDFTextField && !f.isReadOnly() ? [{ name: f.getName(), value: f.getText() || "" }] : [],
        ),
      },
    };
  }
  return { text: bytes ? new TextDecoder("utf-8", { fatal: true }).decode(bytes) : "" };
}
async function writePdf(
  bytes: Uint8Array | undefined,
  text: string,
  fields: Record<string, string>,
  page: number,
  left: number,
  top: number,
) {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const pdf = bytes ? await PDFDocument.load(bytes) : await PDFDocument.create();
  for (const [name, value] of Object.entries(fields)) pdf.getForm().getTextField(name).setText(value);
  if (text || !bytes) {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    let p = page ? pdf.getPage(page - 1) : pdf.addPage();
    let y = p.getHeight() - top;
    const print = (value: string) => {
      if (y < 24) {
        p = pdf.addPage();
        y = p.getHeight() - 48;
      }
      p.drawText(value, { x: left, y, size: 12, font });
      y -= 18;
    };
    if (left > p.getWidth() - 24 || y < 24 || top < 12 || left < 0)
      throw Error("Choose a position inside this page.");
    for (const para of text.split("\n")) {
      let line = "";
      for (const token of para.split(/(\s+)/)) {
        if (font.widthOfTextAtSize(line + token, 12) > p.getWidth() - left - 20) {
          print(line);
          line = "";
        }
        for (const c of token) {
          if (font.widthOfTextAtSize(line + c, 12) > p.getWidth() - left - 20) {
            print(line);
            line = "";
          }
          line += c;
        }
      }
      print(line);
    }
  }
  return pdf.save();
}
type Ready = { type: Format; bytes?: Uint8Array; source: Awaited<ReturnType<typeof prepare>> };
export default function Editor(props: Props) {
  const { body, original } = props;
  const [type, choose] = useState<Format>("docx"),
    [ready, set] = useState<Ready>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    let live = true;
    async function load() {
      const input =
        body !== undefined
          ? decode(body)
          : original
            ? { type: fileType(original.name)!, bytes: new Uint8Array(await original.payload.arrayBuffer()) }
            : { type, bytes: undefined };
      const source = await prepare(input.type, input.bytes);
      if (live) set({ ...input, source });
    }
    void load().catch(() => {
      if (live) fail(true);
    });
    return () => {
      live = false;
    };
  }, [type, original, body]);
  if (failed)
    return (
      <p role="alert">This file can’t be edited safely here. Download the original to keep all its contents.</p>
    );
  if (!ready) return <p role="status">Opening document…</p>;
  return (
    <Workspace
      key={ready.type}
      {...props}
      {...ready}
      choose={(t) => {
        set(undefined);
        choose(t);
      }}
    />
  );
}
function Workspace({
  canDownload = true,
  name,
  edit: permitted,
  currentVersion = true,
  busy,
  save,
  rename,
  type,
  bytes,
  source,
  choose,
}: Props & Ready & { choose: (type: Format) => void }) {
  const [text, change] = useState(source.text || ""),
    [blocks, setBlocks] = useState<Block[]>(source.word?.blocks || []);
  const [tab, switchTab] = useState(0),
    [sheets, setSheets] = useState(
      () => source.book?.sheets.map(({ cells, rows, cols }) => ({ cells, rows, cols })) || [],
    );
  const [fields, setFields] = useState<Record<string, string>>({}),
    [page, setPage] = useState(0),
    [left, x] = useState(48),
    [top, y] = useState(54);
  const [pending, work] = useState(false),
    [error, report] = useState(""),
    [dirty, mark] = useState(false);
  // A newer head cannot invalidate work already typed against this predecessor.
  // The original grant still gates editing. Historical opens stay read-only.
  const edit = permitted && (currentVersion || dirty);
  const preview = useRef<HTMLIFrameElement>(null);
  useEffect(() => {
    if (!bytes || type !== "pdf" || !preview.current) return;
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime.pdf }));
    preview.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [type, bytes]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (ev: BeforeUnloadEvent) => {
      ev.preventDefault();
      ev.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const current = sheets[tab];
  const patch = (next: Partial<typeof current>) =>
    setSheets(sheets.map((s, i) => (i === tab ? { ...s, ...next } : s)));
  const update = (index: number, next: Partial<Block>) =>
    setBlocks(blocks.map((b, i) => (i === index ? { ...b, ...next } : b)));
  const title = (name.trim() || "Untitled").replace(/\.(docx|xlsx|pdf|txt|md|csv)$/i, "") + "." + type;
  async function finish(exportOnly: boolean) {
    if (pending || busy) return;
    work(true);
    report("");
    try {
      const data =
        bytes && !dirty
          ? bytes
          : source.word
            ? wordFile(bytes).save(blocks)
            : source.book
              ? workbook(bytes).save(sheets.map((s) => s.cells))
              : type === "pdf"
                ? await writePdf(bytes, text, fields, page, left, top)
                : new TextEncoder().encode(text);
      if (exportOnly) download(new Blob([new Uint8Array(data)], { type: mime[type] }), title);
      else await save(title, encode(type, data));
    } catch (e) {
      report(
        e instanceof Error && /^(Choose a position|Grouped formulas|Use arithmetic)/.test(e.message)
          ? e.message
          : "Could not write this format. Check the text and file settings. Your original is unchanged.",
      );
    } finally {
      work(false);
    }
  }
  return (
    <div className="dv-office" data-dirty={dirty} onChange={() => mark(true)}>
      {rename && (
        <>
          <div className="dv-types">
            {(Object.keys(formats) as Format[]).map((key) => (
              <button
                key={key}
                aria-pressed={type === key}
                onClick={() => {
                  if (key !== type && (!dirty || confirm("Discard this draft and change format?"))) choose(key);
                }}
              >
                {formats[key]}
              </button>
            ))}
          </div>
          <input
            aria-label="Name"
            placeholder="Document name"
            required
            maxLength={140}
            value={name}
            onChange={(ev) => rename(ev.target.value)}
          />
        </>
      )}
      {!rename && (
        <small>
          {formats[type]} · {edit ? "Editing" : "View only"}
        </small>
      )}
      <fieldset disabled={pending || busy}>
        {source.word ? (
          <>
            <div className="dv-page">
              {blocks.map(({ text, style }, i) => (
                <div className="dv-block" key={i}>
                  {edit && (
                    <select
                      aria-label={"Style " + (i + 1)}
                      value={style}
                      onChange={(e) => update(i, { style: e.target.value as Block["style"] })}
                    >
                      {["Body", "Heading", "Bold", "Italic"].map((option) => (
                        <option key={option}>{option}</option>
                      ))}
                    </select>
                  )}
                  <textarea
                    className={"dv-" + style}
                    readOnly={!edit}
                    aria-label={i ? "Paragraph " + (i + 1) : "Document"}
                    placeholder={edit ? "Start writing…" : ""}
                    rows={Math.max(1, text.split("\n").length, Math.ceil(text.length / 44))}
                    value={text}
                    onChange={(ev) => {
                      const lines = ev.target.value.split("\n");
                      setBlocks([
                        ...blocks.slice(0, i),
                        ...lines.map((text, j) => ({ text, style: j ? ("Body" as const) : style })),
                        ...blocks.slice(i + 1),
                      ]);
                    }}
                    onKeyDown={(ev) => {
                      if (ev.key === "Enter" && edit) {
                        const parent = ev.currentTarget.closest(".dv-page");
                        requestAnimationFrame(() => parent?.querySelectorAll("textarea")[i + 1]?.focus());
                      }
                    }}
                  />
                </div>
              ))}
              {edit && (
                <button
                  onClick={() => {
                    setBlocks([...blocks, { text: "", style: "Body" }]);
                    mark(true);
                  }}
                >
                  <Plus size={16} />
                  Paragraph
                </button>
              )}
            </div>
            {bytes && <small>Text view. Images and layout remain in the Word file.</small>}
          </>
        ) : source.book ? (
          <Spreadsheet
            {...{ current, patch, edit, tab, switchTab }}
            names={source.book.sheets.map((s) => s.name)}
          />
        ) : (
          <>
            {source.pdf && (
              <>
                <iframe title="PDF preview" ref={preview} sandbox="allow-scripts" />
                {source.pdf.fields.map((f) => (
                  <label key={f.name}>
                    {f.name}
                    <input
                      readOnly={!edit}
                      value={fields[f.name] ?? f.value}
                      onChange={(ev) => setFields({ ...fields, [f.name]: ev.target.value })}
                    />
                  </label>
                ))}
                {edit && (
                  <div className="dv-types">
                    <select
                      aria-label="Add text to"
                      value={page}
                      onChange={(ev) => setPage(Number(ev.target.value))}
                    >
                      <option value={0}>New page</option>
                      {Array.from({ length: source.pdf.count }, (_, i) => (
                        <option value={i + 1} key={i}>
                          Page {i + 1}
                        </option>
                      ))}
                    </select>
                    <label>
                      Left (pt)
                      <input type="number" min="0" value={left} onChange={(ev) => x(+ev.target.value)} />
                    </label>
                    <label>
                      Top (pt)
                      <input type="number" min="12" value={top} onChange={(ev) => y(+ev.target.value)} />
                    </label>
                  </div>
                )}
              </>
            )}
            {(!source.pdf || edit) && (
              <textarea
                aria-label="Document"
                readOnly={!edit}
                placeholder={source.pdf ? "Add text to this PDF…" : "Start writing…"}
                value={text}
                onChange={(ev) => change(ev.target.value)}
              />
            )}
          </>
        )}
      </fieldset>
      {error && <p role="alert">{error}</p>}
      <div className="dv-tools">
        {canDownload && (
          <button disabled={pending || busy} onClick={() => finish(true)}>
            <Download size={18} />
            {type.toUpperCase()}
          </button>
        )}
        {edit && (
          <button
            className="dv-primary"
            disabled={pending || busy || (!rename && !dirty) || !name.trim()}
            onClick={() => finish(false)}
          >
            <Save />
            {rename ? "Save" : "Save revision"}
          </button>
        )}
      </div>
    </div>
  );
}
type Grid = { cells: Record<string, string>; rows: number; cols: number };
function Spreadsheet({
  current,
  patch,
  edit,
  tab,
  switchTab,
  names,
}: {
  current: Grid;
  patch: (n: Partial<Grid>) => void;
  edit: boolean;
  tab: number;
  switchTab: (n: number) => void;
  names: string[];
}) {
  const [start, jump] = useState(1),
    [first, shift] = useState(1);
  const columns = Array.from({ length: Math.min(16, current.cols - first + 1) }, (_, i) => letter(i + first));
  return (
    <>
      <div className="dv-types">
        {names.map((name, i) => (
          <button
            key={i}
            aria-pressed={i === tab}
            onClick={() => {
              switchTab(i);
              jump(1);
              shift(1);
            }}
          >
            {name}
          </button>
        ))}
      </div>
      <div className="dv-cells">
        <table>
          <thead>
            <tr>
              <th />
              {columns.map((col) => (
                <th key={col}>{col}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: Math.min(40, current.rows - start + 1) }, (_, i) => (
              <tr key={i}>
                <th>{i + start}</th>
                {columns.map((col) => {
                  const ref = col + (i + start);
                  return (
                    <td key={ref}>
                      <input
                        aria-label={ref}
                        readOnly={!edit}
                        value={current.cells[ref] || ""}
                        onChange={(e) => patch({ cells: { ...current.cells, [ref]: e.target.value } })}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="dv-types">
        {start > 1 && <button onClick={() => jump(start - 40)}>Earlier rows</button>}
        {first > 1 && <button onClick={() => shift(first - 16)}>Earlier columns</button>}
        {start + 39 < current.rows ? (
          <button onClick={() => jump(start + 40)}>Next rows</button>
        ) : (
          edit && <button onClick={() => patch({ rows: current.rows + 1 })}>+ Row</button>
        )}
        {first + 15 < current.cols ? (
          <button onClick={() => shift(first + 16)}>Next columns</button>
        ) : (
          edit && <button onClick={() => patch({ cols: current.cols + 1 })}>+ Column</button>
        )}
      </div>
      <small>Enter values or formulas. Excel calculates formulas when opened.</small>
    </>
  );
}
