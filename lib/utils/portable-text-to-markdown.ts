export interface PortableTextMarkDefinition {
  _key?: string;
  _type?: string;
  href?: string;
}

export interface PortableTextSpan {
  _type?: string;
  text?: string;
  marks?: string[];
}

export interface PortableTextBlock {
  _type?: string;
  style?: string;
  listItem?: "bullet" | "number";
  level?: number;
  children?: PortableTextSpan[];
  markDefs?: PortableTextMarkDefinition[];
}

const headingStyles: Record<string, string> = {
  h1: "#",
  h2: "##",
  h3: "###",
  h4: "####",
  h5: "#####",
  h6: "######",
}

function applyMarks(
  text: string,
  marks: string[] | undefined,
  markDefs: PortableTextMarkDefinition[]
) {
  return (marks ?? []).reduce((result, mark) => {
    if (mark === "strong") return `**${result}**`
    if (mark === "em") return `*${result}*`
    if (mark === "code") return `\`${result}\``

    const link = markDefs.find((definition) => definition._key === mark)
    if (link?._type === "link" && link.href) {
      return `[${result}](${link.href})`
    }

    return result
  }, text)
}

function serializeBlock(block: PortableTextBlock) {
  const text = (block.children ?? [])
    .map((child) =>
      applyMarks(child.text ?? "", child.marks, block.markDefs ?? [])
    )
    .join("")
    .trim()

  if (!text) return ""

  if (block.listItem) {
    const level = Math.max((block.level ?? 1) - 1, 0)
    const indent = "  ".repeat(level)
    const marker = block.listItem === "number" ? "1." : "-"
    return `${indent}${marker} ${text}`
  }

  if (block.style === "blockquote") {
    return `> ${text}`
  }

  const headingPrefix = headingStyles[block.style ?? ""]
  if (headingPrefix) {
    return `${headingPrefix} ${text}`
  }

  return text
}

export function portableTextToMarkdown(
  value: PortableTextBlock[] | null | undefined
) {
  return (value ?? []).map(serializeBlock).filter(Boolean).join("\n\n")
}
