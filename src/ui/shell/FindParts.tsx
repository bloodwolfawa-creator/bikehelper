import { useMemo, useState } from "react";
import { Search, X } from "lucide-react";
import type { AssemblyPart } from "../../data/assembly";
import { systemNames } from "../../data/catalog";
import type { SystemId } from "../../data/schema";
import { locate, useView } from "../../state";

/**
 * 找件 scopes the running part list; it never becomes a second source of
 * parts. Picking a result reuses the shared `locate`, so the camera, the
 * highlight and the detail panel stay owned by the existing store.
 *
 * `band` is the narrow first-screen strip: the 52px strip holds the field
 * alone and the scope plus results drop over the canvas while it is in use,
 * which the shell reports as a top occlusion.
 */
export function FindParts({
  parts,
  variant,
}: {
  parts: AssemblyPart[];
  variant: "rail" | "band";
}) {
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<SystemId | "">("");
  const [focused, setFocused] = useState(false);
  // Picking a result answers the search, so the band stops covering the
  // canvas until the reader types or focuses the field again.
  const [picked, setPicked] = useState(false);
  const selected = useView((s) => s.selected);
  const systems = useMemo(
    () =>
      (Object.keys(systemNames) as SystemId[]).filter((id) =>
        parts.some((p) => p.systemId === id),
      ),
    [parts],
  );
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return parts.filter(
      (p) =>
        (!scope || p.systemId === scope) &&
        (!q ||
          p.nameZh.toLowerCase().includes(q) ||
          p.nameEn.toLowerCase().includes(q)),
    );
  }, [parts, scope, query]);
  const open = variant === "rail" || ((focused || query.length > 0) && !picked);
  return (
    <section className="u1-find" data-variant={variant} aria-label="找件">
      <div className="u1-find__search">
        <Search />
        <input
          type="search"
          value={query}
          aria-label="搜索零件"
          placeholder="搜索零件"
          onFocus={() => {
            setFocused(true);
            setPicked(false);
          }}
          onBlur={() => setFocused(false)}
          onChange={(e) => {
            setQuery(e.target.value);
            setPicked(false);
          }}
        />
        {query && (
          <button
            type="button"
            className="u1-find__clear"
            aria-label="清空搜索"
            onClick={() => setQuery("")}
          >
            <X />
          </button>
        )}
      </div>
      <div
        className="u1-find__results"
        hidden={!open}
        data-u1-occlusion={variant === "band" ? "top" : undefined}
      >
        <div className="u1-find__scope" role="group" aria-label="系统筛选">
          <button
            type="button"
            aria-pressed={scope === ""}
            onClick={() => setScope("")}
          >
            全车
          </button>
          {systems.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={scope === id}
              onClick={() => setScope(id)}
            >
              {systemNames[id]}
            </button>
          ))}
        </div>
        <p className="u1-find__count mono">
          {results.length} / {parts.length} 个零件
        </p>
        {results.map((p) => (
          <button
            key={p.partId}
            type="button"
            aria-pressed={p.partId === selected}
            onClick={() => {
              locate([p.partId]);
              setPicked(true);
            }}
          >
            <span>{p.nameZh}</span>
            <small>{systemNames[p.systemId]}</small>
          </button>
        ))}
        {!results.length && <p className="note">没有匹配的零件。</p>}
      </div>
    </section>
  );
}
