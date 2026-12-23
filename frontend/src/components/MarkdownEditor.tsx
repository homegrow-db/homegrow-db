import { useId, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import Markdown from "react-markdown";
import { Bold, Italic, Heading2, List, ListOrdered, Quote, Link2, Code, Eye, Pencil } from "lucide-react";

const tools = {
  bold: Bold, italic: Italic, heading: Heading2, bullets: List,
  numbers: ListOrdered, quote: Quote, link: Link2, code: Code,
};
type Tool = keyof typeof tools;

export function MarkdownText({ value }: { value: string }) {
  return (
    <div className="markdown-body">
      <Markdown components={{
        img: ({ alt }) => <>{alt}</>,
        a: ({ href, children }) => href && /^(https?:\/\/|mailto:)/i.test(href)
          ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
          : <>{children}</>,
      }}>{value}</Markdown>
    </div>
  );
}

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}

export function MarkdownEditor({ label, value, onChange, placeholder }: Props) {
  const { t } = useTranslation();
  const id = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);

  function format(tool: Tool) {
    const field = input.current;
    if (!field) return;
    let { selectionStart: start, selectionEnd: end } = field;
    let replacement: string;
    let offset = 0;
    let length: number;
    if (tool === "heading" || tool === "bullets" || tool === "numbers" || tool === "quote") {
      start = value.slice(0, start).lastIndexOf("\n") + 1;
      if (end > start && value[end - 1] === "\n") end--;
      const newline = value.indexOf("\n", end);
      end = newline < 0 ? value.length : newline;
      const lines = (value.slice(start, end) || t("markdown.text")).split("\n");
      const prefix = (i: number) => ({ heading: "## ", bullets: "- ", numbers: `${i + 1}. `, quote: "> " })[tool];
      const remove = lines.every((line, i) => line.startsWith(prefix(i)));
      replacement = lines.map((line, i) => remove ? line.slice(prefix(i).length) : prefix(i) + line).join("\n");
      offset = remove ? 0 : prefix(0).length;
      length = replacement.length - offset;
    } else {
      const text = value.slice(start, end) || t("markdown.text");
      const marker = { bold: "**", italic: "_", code: "`", link: "[" }[tool];
      const suffix = tool === "link" ? "](https://)" : marker;
      const remove = value.slice(0, start).endsWith(marker) && value.slice(end).startsWith(suffix);
      if (remove) {
        start -= marker.length;
        end += suffix.length;
      }
      replacement = remove ? text : marker + text + suffix;
      offset = remove ? 0 : marker.length;
      length = text.length;
      if (!remove && tool === "link") {
        offset += text.length + 2;
        length = "https://".length;
      }
    }
    onChange(value.slice(0, start) + replacement + value.slice(end));
    requestAnimationFrame(() => {
      field.focus();
      field.setSelectionRange(start + offset, start + offset + length);
    });
  }

  return (
    <div className="markdown-editor">
      <label className="label" htmlFor={id}>{label}</label>
      <div className="markdown-tools" role="group" aria-label={t("markdown.format")}>
        {!preview && (Object.keys(tools) as Tool[]).map(tool => {
          const Icon = tools[tool];
          const title = t(`markdown.${tool}`);
          return <button key={tool} type="button" className="btn-icon" title={title} aria-label={title}
            onMouseDown={e => e.preventDefault()} onClick={() => format(tool)}><Icon size={17} /></button>;
        })}
        <button type="button" className="btn-icon markdown-switch" onClick={() => setPreview(!preview)}>
          {preview ? <Pencil size={16} /> : <Eye size={16} />}
          {t(preview ? "markdown.edit" : "markdown.preview")}
        </button>
      </div>
      {preview ? <div className="markdown-preview" id={id}>
        <MarkdownText value={value || t("markdown.empty")} />
      </div> : <textarea id={id} className="textarea" rows={4} ref={input} value={value}
        placeholder={placeholder} onChange={e => onChange(e.target.value)}
        onKeyDown={e => {
          if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
          const key = e.key.toLowerCase();
          if (key === "b" || key === "i" || key === "k") {
            e.preventDefault();
            format(key === "b" ? "bold" : key === "i" ? "italic" : "link");
          }
        }} />}
    </div>
  );
}
