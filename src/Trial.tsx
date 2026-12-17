import { useState, useEffect } from "react";
import { api } from "./lib";
export default function Trial({ data }: { data: any }) {
  const [index, select] = useState(0),
    [filter, search] = useState(""),
    [note, setNote] = useState(""),
    [used, setUsed] = useState(data.used),
    [message, status] = useState(""),
    [busy, setBusy] = useState(false);
  const [entries, setEntries] = useState<{ text: string; expires: number }[]>(
    data.entries,
  );
  const table = data.tables[index];
  const rows = table.rows.filter((r: string[]) =>
    r.join(" ").toLowerCase().includes(filter.trim().toLowerCase()),
  );
  useEffect(()=>{
    if(!entries.length)return;
    const timer=setTimeout(()=>{
      const valid=entries.filter(e=>e.expires>Date.now());
      setEntries(valid);
      setUsed(valid.reduce((n,e)=>n+new TextEncoder().encode(e.text).length,0));
    },Math.max(0,Math.min(...entries.map(e=>e.expires))-Date.now()+1));
    return ()=>clearTimeout(timer);
  },[entries]);
  const bytes = new TextEncoder().encode(note).length;
  return (
    <main
      className="page"
      style={{
        maxWidth: 1150,
        margin: "auto",
        height: "100dvh",
        overflow: "auto",
        padding: 18,
      }}
    >
      <div className="data-toolbar">
        <strong>Project Studio · 公开试用 / Guest demo</strong>
        <button
          onClick={async () => {
            await api("/logout", "POST", {});
            location.reload();
          }}
        >
          退出 / Sign out
        </button>
      </div>
      <h2>{data.title}</h2>
      <section className="panel">
        <div className="local-tabs">
          {data.tables.map((t: any, i: number) => (
            <button
              key={i}
              className={index === i ? "active" : ""}
              onClick={() => {
                select(i);
                search("");
              }}
            >
              {t.name}
            </button>
          ))}
        </div>
        <div className="data-toolbar">
          <input
            style={{ maxWidth: 320 }}
            placeholder="筛选示例记录 / Filter"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
          <small>
            {rows.length} / {table.rows.length}
          </small>
        </div>
        <div className="grid-scroll" style={{ maxHeight: "42vh" }}>
          <table className="data-grid">
            <thead>
              <tr>
                {table.headers.map((h: string) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r: string[], i: number) => (
                <tr key={i}>
                  {r.map((v, j) => (
                    <td key={j}>{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="panel">
        <strong>试用记录 / Trial entry · {used} / 1024 B</strong>
        <p>
          每个浏览器独享 1 KB，每条记录保存 7 天。清除 Cookie
          后无法找回。请勿填写个人信息。1 KB per browser · Entries expire after
          7 days.
        </p>
        {entries.map((e, i) => (
          <p
            key={i}
            style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
          >
            {e.text}{" "}
            <small>到期 / Expires {new Date(e.expires).toLocaleString()}</small>
          </p>
        ))}
        <textarea
          value={note}
          maxLength={1024}
          onChange={(e) => setNote(e.target.value)}
          disabled={busy}
        />
        <button
          className="primary"
          disabled={busy || !note.trim() || bytes + used > 1024}
          onClick={async () => {
            setBusy(true);
            try {
              const result = await api("/trial-note", "POST", { text: note });
              setUsed(result.used);
              setEntries(result.entries);
              setNote("");
              status("已保存 / Saved");
            } catch (e) {
              status((e as Error).message);
              setUsed((await api("/bootstrap")).used);
            } finally {
              setBusy(false);
            }
          }}
        >
          追加 / Append
        </button>{" "}
        {note && bytes + " B"} <span role="status">{message}</span>
      </section>
    </main>
  );
}
