import { fromMarkdown } from "mdast-util-from-markdown";
import type { Root, RootContent } from "mdast";

// PDF table cells accept plain text. Keep paragraph breaks and list numbering.
function render(node: Root | RootContent): string {
  switch (node.type) {
    case "break": return "\n";
    case "thematicBreak": return "---";
    case "image":
    case "imageReference": return node.alt ?? "";
    case "link": {
      const label = node.children.map(render).join("");
      return label === node.url ? label : `${label} (${node.url})`;
    }
    case "list":
      return node.children.map((item, i) =>
        (node.ordered ? `${(node.start ?? 1) + i}. ` : "- ") + render(item)
      ).join("\n");
    case "root":
    case "blockquote":
    case "listItem": return node.children.map(render).join("\n");
    default:
      if ("value" in node) return node.value;
      return "children" in node ? node.children.map(render).join("") : "";
  }
}

export function markdownToText(value?: string | null) {
  return value ? render(fromMarkdown(value)) : "";
}
