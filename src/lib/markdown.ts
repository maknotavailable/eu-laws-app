import { marked } from "marked";

export interface TocEntry {
  level: number;
  id: string;
  text: string;
}

/** Render markdown to HTML with article anchors, and extract a table of contents */
export function renderMarkdown(md: string): { html: string; toc: TocEntry[] } {
  const toc: TocEntry[] = [];

  const renderer = new marked.Renderer();

  renderer.heading = function ({ tokens, depth }: { tokens: any; depth: number }) {
    const text = this.parser.parseInline(tokens);
    const id = text
      .toLowerCase()
      .replace(/<[^>]*>/g, "")
      .replace(/[^\w\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .trim();

    toc.push({ level: depth, id, text: text.replace(/<[^>]*>/g, "") });

    return `<h${depth} id="${id}">${text}</h${depth}>`;
  };

  const html = marked(md, { renderer }) as string;
  return { html, toc };
}
