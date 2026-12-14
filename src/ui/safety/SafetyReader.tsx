import { useEffect, useMemo, useState, type ReactNode } from "react";
import { loadChapter } from "./dataBridge";
import {
  parseInline,
  parseMarkdown,
  stripInline,
  type Block,
  type Inline,
} from "./markdown";
import "../../styles/safety.css";

function renderInline(nodes: Inline[], key: string): ReactNode[] {
  return nodes.map((node, index) => {
    const id = `${key}-${index}`;
    if (node.type === "strong")
      return (
        <strong className="bh-md__strong" key={id}>
          {renderInline(node.children, id)}
        </strong>
      );
    if (node.type === "code")
      return (
        <code className="bh-safety-md__inline-code" key={id}>
          {node.text}
        </code>
      );
    if (node.type === "link") {
      const external = !node.href.startsWith("#");
      return (
        <a
          className="bh-md__link"
          key={id}
          href={node.href}
          {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {node.text}
        </a>
      );
    }
    return <span key={id}>{node.text}</span>;
  });
}

function renderBlock(block: Block, key: string): ReactNode {
  if (block.type === "heading") {
    const Tag = block.level === 1 ? "h1" : block.level === 2 ? "h2" : "h3";
    return (
      <Tag
        className={block.level === 3 ? "bh-md__h3" : "bh-md__h2"}
        id={block.id}
        key={key}
      >
        {renderInline(parseInline(block.text), key)}
      </Tag>
    );
  }
  if (block.type === "list") {
    const Tag = block.ordered ? "ol" : "ul";
    return (
      <Tag className="bh-md__list" key={key}>
        {block.items.map((item, index) => (
          <li key={`${key}-${index}`}>{renderInline(parseInline(item), `${key}-${index}`)}</li>
        ))}
      </Tag>
    );
  }
  if (block.type === "table")
    return (
      <div className="bh-table-wrap" key={key}>
        <table className="bh-md__table">
          <thead>
            <tr>
              {block.head.map((cell, index) => (
                <th scope="col" key={`${key}-h-${index}`}>
                  {renderInline(parseInline(cell), `${key}-h-${index}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={`${key}-r-${rowIndex}`}>
                {row.map((cell, cellIndex) => (
                  <td key={`${key}-r-${rowIndex}-${cellIndex}`}>
                    {renderInline(
                      parseInline(cell),
                      `${key}-r-${rowIndex}-${cellIndex}`,
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  if (block.type === "quote")
    return (
      <blockquote className="bh-safety-md__quote" key={key}>
        {renderInline(parseInline(block.text), key)}
      </blockquote>
    );
  if (block.type === "code")
    return (
      <pre className="bh-safety-md__code" key={key}>
        <code>{block.text}</code>
      </pre>
    );
  if (block.type === "rule") return <hr className="bh-safety-md__rule" key={key} />;
  return (
    <p className="bh-md__p" key={key}>
      {renderInline(parseInline(block.text), key)}
    </p>
  );
}

/**
 * 按章懒加载的极简 Markdown 阅读器：每次只取一章，章节各自成为独立异步块。
 * 渲染全程产出 React 元素，不使用 dangerouslySetInnerHTML。
 */
export function SafetyReader({
  chapterId,
  onBack,
}: {
  chapterId: string;
  onBack: () => void;
}) {
  const [source, setSource] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");

  useEffect(() => {
    let alive = true;
    setSource(null);
    setState("loading");
    const pending = loadChapter(chapterId);
    if (!pending) {
      setState("missing");
      return;
    }
    pending.then(
      (text) => {
        if (!alive) return;
        setSource(text);
        setState("ready");
      },
      () => alive && setState("missing"),
    );
    return () => {
      alive = false;
    };
  }, [chapterId]);

  const blocks = useMemo(() => (source ? parseMarkdown(source) : []), [source]);
  const toc = useMemo(
    () =>
      blocks.filter(
        (block): block is Extract<Block, { type: "heading" }> =>
          block.type === "heading" && block.level > 1,
      ),
    [blocks],
  );

  const back = (
    <button className="bh-md__back" onClick={onBack}>
      返回急救速查
    </button>
  );

  if (state === "loading") return <p className="bh-safety-md__status">正在加载章节…</p>;
  if (state === "missing")
    return (
      <div className="bh-md">
        {back}
        <p className="bh-safety-md__status">该章节尚未接入。</p>
      </div>
    );

  return (
    <div className="bh-md">
      {back}
      {toc.length > 0 && (
        <nav className="bh-md__toc" aria-label="章节目录">
          {toc.map((heading) => (
            <a
              className="bh-md__toc-link"
              data-level={heading.level}
              href={`#${heading.id}`}
              key={heading.id}
            >
              {stripInline(heading.text)}
            </a>
          ))}
        </nav>
      )}
      {blocks.map((block, index) => renderBlock(block, `b-${index}`))}
      {back}
    </div>
  );
}
