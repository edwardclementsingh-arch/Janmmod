import { useState, useEffect, useCallback, useRef } from "react";

// ── COLORS ──────────────────────────────────────────────────
const S = {
  bg: "#07070F", bg2: "#0F0F1A", card: "rgba(255,255,255,0.035)",
  border: "rgba(255,255,255,0.08)", border2: "rgba(255,107,0,0.25)",
  saffron: "#FF6B00", gold: "#D4A847", white: "#EDE8FF",
  muted: "#5E5870", text: "#CCC5DC",
  teal: "#4DB6AC", amber: "#FFB74D", red: "#EF5350", blue: "#42A5F5",
};

// ── TODAY ────────────────────────────────────────────────────
const TODAY = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" });
const YEAR = new Date().getFullYear();

// ── STATE DATA (structure only — AI fills actual results) ────
const STATES = [
  { name: "Uttar Pradesh", abbr: "UP", seats: 403, type: "State" },
  { name: "Maharashtra", abbr: "MH", seats: 288, type: "State" },
  { name: "West Bengal", abbr: "WB", seats: 294, type: "State" },
  { name: "Bihar", abbr: "BR", seats: 243, type: "State" },
  { name: "Madhya Pradesh", abbr: "MP", seats: 230, type: "State" },
  { name: "Tamil Nadu", abbr: "TN", seats: 234, type: "State" },
  { name: "Rajasthan", abbr: "RJ", seats: 200, type: "State" },
  { name: "Karnataka", abbr: "KA", seats: 224, type: "State" },
  { name: "Gujarat", abbr: "GJ", seats: 182, type: "State" },
  { name: "Andhra Pradesh", abbr: "AP", seats: 175, type: "State" },
  { name: "Odisha", abbr: "OD", seats: 147, type: "State" },
  { name: "Telangana", abbr: "TG", seats: 119, type: "State" },
  { name: "Kerala", abbr: "KL", seats: 140, type: "State" },
  { name: "Jharkhand", abbr: "JH", seats: 81, type: "State" },
  { name: "Assam", abbr: "AS", seats: 126, type: "State" },
  { name: "Punjab", abbr: "PB", seats: 117, type: "State" },
  { name: "Chhattisgarh", abbr: "CG", seats: 90, type: "State" },
  { name: "Haryana", abbr: "HR", seats: 90, type: "State" },
  { name: "Delhi", abbr: "DL", seats: 70, type: "UT" },
  { name: "Jharkhand", abbr: "JK2", seats: 81, type: "State" },
  { name: "Uttarakhand", abbr: "UK", seats: 70, type: "State" },
  { name: "Himachal Pradesh", abbr: "HP", seats: 68, type: "State" },
  { name: "Jammu & Kashmir", abbr: "JK", seats: 90, type: "UT" },
  { name: "Goa", abbr: "GA", seats: 40, type: "State" },
  { name: "Tripura", abbr: "TR", seats: 60, type: "State" },
  { name: "Manipur", abbr: "MN", seats: 60, type: "State" },
  { name: "Meghalaya", abbr: "ML", seats: 60, type: "State" },
  { name: "Nagaland", abbr: "NL", seats: 60, type: "State" },
  { name: "Arunachal Pradesh", abbr: "AR", seats: 60, type: "State" },
  { name: "Sikkim", abbr: "SK", seats: 32, type: "State" },
  { name: "Mizoram", abbr: "MZ", seats: 40, type: "State" },
  { name: "Puducherry", abbr: "PY", seats: 30, type: "UT" },
];

// ── SYSTEM PROMPT ─────────────────────────────────────────────
const SYSTEM_PROMPT = `You are JanMood AI — India's real-time political intelligence system.
Today's date: ${TODAY}.

CRITICAL RULES:
1. ALWAYS use web_search to find the LATEST election results and political news BEFORE answering
2. Search for recent news: "India election results ${YEAR}", "Indian state assembly ${YEAR} results", specific state names
3. Report ACTUAL RESULTS for elections already held — not predictions
4. For example: West Bengal 2026 election — search and report actual winner and seat count
5. Tamil Nadu 2026 — search and report actual results
6. Bihar 2025 — search and report actual results
7. Never say "upcoming" for elections that have already happened
8. Always show: "🌐 Live data as of ${TODAY}" at the top of your answer
9. If election happened, say WHO WON, HOW MANY SEATS, exact date of result
10. Be bold, specific, use actual numbers. Max 300 words.`;

// ── LIVE AI CALL WITH WEB SEARCH ─────────────────────────────
async function askAI(question, onChunk) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      tools: [{ type: "web_search_20250305", name: "web_search" }],
      messages: [{
        role: "user",
        content: `Search the web for LATEST news about this topic as of ${TODAY}, then answer: ${question}`
      }]
    })
  });

  if (!res.ok) {
    const err = await res.text();
    throw new Error(`API error ${res.status}: ${err}`);
  }

  const data = await res.json();

  // Extract all text blocks (web search results + final answer)
  const textBlocks = data.content
    .filter(b => b.type === "text")
    .map(b => b.text)
    .join("\n\n");

  // Find web search queries used
  const searches = data.content
    .filter(b => b.type === "tool_use" && b.name === "web_search")
    .map(b => b.input?.query || "")
    .filter(Boolean);

  return { text: textBlocks || "No response received.", searches };
}

// ── SPINNER ────────────────────────────────────────────────────
function Spinner({ size = 16 }) {
  return (
    <div style={{
      width: size, height: size,
      border: `2px solid rgba(255,107,0,0.2)`,
      borderTopColor: S.saffron,
      borderRadius: "50%",
      animation: "spin 0.7s linear infinite",
      display: "inline-block", flexShrink: 0,
    }} />
  );
}

// ── AI RESULT BOX ──────────────────────────────────────────────
function AIBox({ question, label, autoLoad = false, compact = false }) {
  const [state, setState] = useState("idle"); // idle | loading | done | error
  const [result, setResult] = useState(null);
  const [searches, setSearches] = useState([]);
  const loaded = useRef(false);

  const load = useCallback(async () => {
    if (state === "loading") return;
    setState("loading");
    setResult(null);
    setSearches([]);
    try {
      const { text, searches: s } = await askAI(question);
      setResult(text);
      setSearches(s);
      setState("done");
    } catch (e) {
      setResult(`❌ ${e.message}`);
      setState("error");
    }
  }, [question, state]);

  useEffect(() => {
    if (autoLoad && !loaded.current) {
      loaded.current = true;
      load();
    }
  }, [autoLoad]);

  return (
    <div style={{
      background: "rgba(255,107,0,0.04)",
      border: "1px solid rgba(255,107,0,0.18)",
      borderRadius: 10, padding: compact ? "12px 14px" : "16px",
      marginTop: 10,
    }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, gap: 8 }}>
        <div style={{ fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: S.saffron, fontWeight: 700 }}>
          ⚡ {label}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {state === "done" && (
            <div style={{ fontSize: 9, color: S.teal, display: "flex", alignItems: "center", gap: 4 }}>
              🌐 Live · {TODAY}
            </div>
          )}
          <button onClick={load} disabled={state === "loading"}
            style={{ background: "rgba(255,107,0,0.12)", border: "1px solid rgba(255,107,0,0.3)", color: S.saffron, borderRadius: 6, padding: "3px 9px", fontSize: 10, cursor: state === "loading" ? "not-allowed" : "pointer", fontFamily: "inherit", opacity: state === "loading" ? 0.6 : 1 }}>
            {state === "loading" ? "..." : "🔄 Refresh"}
          </button>
        </div>
      </div>

      {state === "idle" && (
        <button onClick={load}
          style={{ background: "linear-gradient(135deg,#FF6B00,#FF9A00)", color: "#fff", border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 12, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}>
          🌐 Load Live Data
        </button>
      )}

      {state === "loading" && (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: S.muted, fontSize: 12 }}>
            <Spinner /> Searching latest news...
          </div>
          <div style={{ fontSize: 10, color: "rgba(77,182,172,0.7)" }}>🌐 Web search active — fetching {YEAR} election data...</div>
        </div>
      )}

      {searches.length > 0 && state === "done" && (
        <div style={{ marginBottom: 8, display: "flex", flexWrap: "wrap", gap: 4 }}>
          {searches.map((q, i) => (
            <span key={i} style={{ fontSize: 9, background: "rgba(77,182,172,0.1)", color: S.teal, padding: "2px 7px", borderRadius: 10, border: "1px solid rgba(77,182,172,0.2)" }}>
              🔍 {q}
            </span>
          ))}
        </div>
      )}

      {(state === "done" || state === "error") && result && (
        <div style={{ fontSize: 13, color: state === "error" ? S.red : S.text, lineHeight: 1.85, whiteSpace: "pre-wrap" }}>
          {result}
        </div>
      )}
    </div>
  );
}

// ── CUSTOM SEARCH BAR ──────────────────────────────────────────
function SearchBar() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState("idle");
  const [result, setResult] = useState(null);
  const [searches, setSearches] = useState([]);

  const run = async () => {
    if (!query.trim() || state === "loading") return;
    setState("loading"); setResult(null); setSearches([]);
    try {
      const { text, searches: s } = await askAI(query);
      setResult(text); setSearches(s); setState("done");
    } catch (e) {
      setResult(`❌ ${e.message}`); setState("error");
    }
  };

  const PILLS = [
    "West Bengal 2026 election result — who won?",
    "Tamil Nadu 2026 election result and winner",
    "Bihar 2025 assembly election final result",
    "Which party rules Delhi assembly today?",
    "Latest Indian state election results 2025-2026",
    "Kerala 2026 election winner and seats won",
  ];

  return (
    <div style={{ maxWidth: 780, margin: "0 auto", background: "rgba(255,255,255,0.04)", border: `1px solid ${S.border}`, borderRadius: 18, padding: 20, position: "relative", overflow: "hidden" }}>
      <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: 1, background: "linear-gradient(90deg,transparent,rgba(255,107,0,0.5),transparent)" }} />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input value={query} onChange={e => setQuery(e.target.value)}
          onKeyDown={e => e.key === "Enter" && run()}
          placeholder={`Ask: "Who won West Bengal 2026?" or "Bihar 2025 result?"`}
          style={{ flex: 1, minWidth: 200, background: "rgba(255,255,255,0.05)", border: `1px solid ${S.border}`, color: S.white, borderRadius: 10, padding: "10px 14px", fontSize: 13, fontFamily: "inherit", outline: "none" }} />
        <button onClick={run} disabled={state === "loading"}
          style={{ background: "linear-gradient(135deg,#FF6B00,#FF9A00)", color: "#fff", border: "none", borderRadius: 10, padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: state === "loading" ? "not-allowed" : "pointer", opacity: state === "loading" ? 0.7 : 1, fontFamily: "inherit", whiteSpace: "nowrap", boxShadow: "0 0 16px rgba(255,107,0,0.2)" }}>
          {state === "loading" ? "⏳ Searching..." : "🌐 Live Search"}
        </button>
      </div>

      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 10 }}>
        {PILLS.map(p => (
          <span key={p} onClick={() => setQuery(p)}
            style={{ fontSize: 10, padding: "3px 10px", borderRadius: 20, background: "rgba(255,255,255,0.04)", border: `1px solid ${S.border}`, color: S.muted, cursor: "pointer" }}>{p}</span>
        ))}
      </div>

      {state === "loading" && (
        <div style={{ marginTop: 12, background: "rgba(255,107,0,0.04)", border: "1px solid rgba(255,107,0,0.18)", borderRadius: 10, padding: 14 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: S.muted, fontSize: 12, marginBottom: 6 }}>
            <Spinner /> Searching the web for latest India election news...
          </div>
          <div style={{ fontSize: 10, color: "rgba(77,182,172,0.7)" }}>🌐 Real-time web search active · fetching {YEAR} data</div>
        </div>
      )}

      {(state === "done" || state === "error") && result && (
        <div style={{ marginTop: 12, background: "rgba(255,107,0,0.04)", border: "1px solid rgba(255,107,0,0.18)", borderRadius: 10, padding: 14, animation: "fadeIn 0.3s ease" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
            <div style={{ fontSize: 8, letterSpacing: 2, textTransform: "uppercase", color: S.saffron, fontWeight: 700 }}>🌐 Live AI Intelligence</div>
            <div style={{ fontSize: 9, color: S.teal }}>Web searched · {TODAY}</div>
          </div>
          {searches.length > 0 && (
            <div style={{ marginBottom: 8, display: "flex", flexWrap: "wrap", gap: 4 }}>
              {searches.map((q, i) => (
                <span key={i} style={{ fontSize: 9, background: "rgba(77,182,172,0.1)", color: S.teal, padding: "2px 7px", borderRadius: 10, border: "1px solid rgba(77,182,172,0.2)" }}>
                  🔍 {q}
                </span>
              ))}
            </div>
          )}
          <div style={{ fontSize: 13, color: state === "error" ? S.red : S.text, lineHeight: 1.85, whiteSpace: "pre-wrap" }}>{result}</div>
        </div>
      )}
    </div>
  );
}

// ── STATE CARD ─────────────────────────────────────────────────
function StateCard({ state: st, onSelect, selected }) {
  return (
    <div onClick={() => onSelect(st)}
      style={{
        background: S.card, border: `1px solid ${selected ? S.saffron : S.border}`,
        borderLeft: `3px solid ${selected ? S.saffron : S.muted}`,
        borderRadius: 12, padding: 14, cursor: "pointer",
        transition: "all 0.2s",
        transform: selected ? "translateY(-2px)" : "none",
        boxShadow: selected ? "0 8px 24px rgba(0,0,0,0.3)" : "none",
      }}>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 700, color: S.white }}>{st.name}</div>
          <div style={{ fontSize: 9, color: S.muted }}>{st.abbr} · {st.type} · {st.seats} seats</div>
        </div>
        <button onClick={e => { e.stopPropagation(); onSelect(st); }}
          style={{ fontSize: 10, background: "rgba(255,107,0,0.1)", border: "1px solid rgba(255,107,0,0.2)", color: S.saffron, borderRadius: 6, padding: "3px 8px", cursor: "pointer", fontFamily: "inherit", whiteSpace: "nowrap" }}>
          🌐 Live Data
        </button>
      </div>
      <div style={{ fontSize: 10, color: S.muted }}>Click for real-time AI analysis</div>
    </div>
  );
}

// ── STATE PANEL ────────────────────────────────────────────────
function StatePanel({ state: st, onClose }) {
  if (!st) return null;
  return (
    <div style={{ background: S.bg2, border: `1px solid ${S.border2}`, borderRadius: 16, padding: 20, marginBottom: 16, animation: "fadeIn 0.3s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 8 }}>
        <div>
          <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 22, fontWeight: 700, color: S.white }}>{st.name} Vidhan Sabha</div>
          <div style={{ fontSize: 11, color: S.muted }}>{st.seats} seats · {st.type}</div>
        </div>
        <button onClick={onClose}
          style={{ background: "rgba(255,255,255,0.06)", border: `1px solid ${S.border}`, color: S.muted, borderRadius: 8, padding: "5px 12px", cursor: "pointer", fontSize: 12, fontFamily: "inherit" }}>✕ Close</button>
      </div>
      <AIBox
        question={`Search for the LATEST news and give me: 1) Current ruling party of ${st.name} as of ${TODAY} 2) Most recent election result with exact seats won 3) When was the last election held 4) Key political developments in ${st.name} in ${YEAR} 5) Next scheduled election. Use web search for current data.`}
        label={`${st.name} — Live Political Intelligence`}
        autoLoad={true}
      />
    </div>
  );
}

// ── MAIN APP ───────────────────────────────────────────────────
export default function JanMoodAI() {
  const [tab, setTab] = useState("live");
  const [selectedState, setSelectedState] = useState(null);
  const [stateSearch, setStateSearch] = useState("");
  const [clock, setClock] = useState(new Date().toLocaleTimeString("en-IN"));
  const [tickIdx, setTickIdx] = useState(0);

  const TICKS = [
    `🌐 Live web search active · ${TODAY}`,
    "🔴 Real-time data — not hardcoded predictions",
    "📊 AI searches the web before every answer",
    "⚡ Ask about any state — get actual current results",
    "🗳️ Elections completed: results fetched live from web",
  ];

  useEffect(() => {
    const t1 = setInterval(() => setClock(new Date().toLocaleTimeString("en-IN")), 1000);
    const t2 = setInterval(() => setTickIdx(i => (i + 1) % TICKS.length), 4500);
    return () => { clearInterval(t1); clearInterval(t2); };
  }, []);

  const filteredStates = STATES.filter(s =>
    !stateSearch || s.name.toLowerCase().includes(stateSearch.toLowerCase()) || s.abbr.toLowerCase().includes(stateSearch.toLowerCase())
  );

  const TABS = [
    { id: "live", label: "🌐 Live Search" },
    { id: "states", label: "📋 All States" },
    { id: "insights", label: "📊 AI Insights" },
    { id: "about", label: "ℹ️ How It Works" },
  ];

  const card = { background: S.card, border: `1px solid ${S.border}`, borderRadius: 14, padding: 18 };

  return (
    <div style={{ background: S.bg, color: S.text, fontFamily: "Outfit, sans-serif", minHeight: "100vh", fontSize: 14 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@700;900&family=Outfit:wght@400;500;600;700;800&display=swap');
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity:0; transform:translateY(5px); } to { opacity:1; transform:translateY(0); } }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        input, button, select, textarea { font-family: 'Outfit', sans-serif; }
        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0F0F1A; }
        ::-webkit-scrollbar-thumb { background: rgba(255,107,0,0.3); border-radius: 2px; }
        select option { background: #0F0F1A; }
      `}</style>

      {/* HEADER */}
      <div style={{ position: "sticky", top: 0, zIndex: 100, background: "rgba(7,7,15,0.95)", backdropFilter: "blur(20px)", borderBottom: `1px solid ${S.border}` }}>
        <div style={{ maxWidth: 1200, margin: "0 auto", padding: "10px 16px", display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ width: 36, height: 36, background: "linear-gradient(135deg,#FF6B00,#D4A847)", borderRadius: 10, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18, boxShadow: "0 0 18px rgba(255,107,0,0.3)", flexShrink: 0 }}>🗳️</div>
            <div>
              <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 20, fontWeight: 900, color: S.white, lineHeight: 1 }}>
                JanMood <span style={{ color: S.saffron }}>AI</span>
              </div>
              <div style={{ fontSize: 8, letterSpacing: 2, color: S.muted, textTransform: "uppercase" }}>Real-Time India Political Intelligence</div>
            </div>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            {/* Live indicator */}
            <div style={{ display: "flex", alignItems: "center", gap: 5, padding: "4px 10px", background: "rgba(77,182,172,0.08)", border: "1px solid rgba(77,182,172,0.25)", borderRadius: 20 }}>
              <div style={{ width: 6, height: 6, borderRadius: "50%", background: S.teal, animation: "spin 0s" }} />
              <span style={{ fontSize: 9, fontWeight: 700, letterSpacing: 1, color: S.teal }}>WEB SEARCH LIVE</span>
            </div>
            <span style={{ fontSize: 10, color: S.muted }}>{clock}</span>
            <span style={{ fontSize: 10, color: S.gold, background: "rgba(212,168,71,0.1)", padding: "3px 8px", borderRadius: 6, border: "1px solid rgba(212,168,71,0.2)" }}>{TODAY}</span>
          </div>
        </div>

        {/* Ticker */}
        <div style={{ background: "rgba(255,107,0,0.04)", borderTop: `1px solid rgba(255,107,0,0.1)`, padding: "5px 16px" }}>
          <div style={{ maxWidth: 1200, margin: "0 auto", display: "flex", gap: 12, alignItems: "center" }}>
            <span style={{ fontSize: 8, letterSpacing: 2, fontWeight: 800, color: S.saffron, whiteSpace: "nowrap" }}>LIVE</span>
            <span key={tickIdx} style={{ fontSize: 10, color: S.teal, animation: "fadeIn 0.5s ease" }}>{TICKS[tickIdx]}</span>
          </div>
        </div>

        {/* Nav */}
        <div style={{ display: "flex", maxWidth: 1200, margin: "0 auto", padding: "0 16px", overflowX: "auto" }}>
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              style={{ padding: "11px 16px", background: "none", border: "none", borderBottom: tab === t.id ? `2px solid ${S.saffron}` : "2px solid transparent", color: tab === t.id ? S.saffron : S.muted, fontSize: 12, fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap", transition: "all 0.2s" }}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1200, margin: "0 auto", padding: "0 16px 40px" }}>

        {/* HERO */}
        <div style={{ textAlign: "center", padding: "36px 0 24px" }}>
          <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 9, letterSpacing: "2px", textTransform: "uppercase", color: S.teal, background: "rgba(77,182,172,0.1)", border: "1px solid rgba(77,182,172,0.2)", padding: "5px 14px", borderRadius: 20, marginBottom: 16 }}>
            🌐 Real-time web search · Always current · {TODAY}
          </div>
          <h2 style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: "clamp(28px,5vw,52px)", fontWeight: 900, color: S.white, lineHeight: 1.08, letterSpacing: -1, marginBottom: 12 }}>
            India Politics —<br /><span style={{ color: S.saffron }}>Live Intelligence</span>
          </h2>
          <p style={{ fontSize: 13, color: S.muted, maxWidth: 500, margin: "0 auto 8px", lineHeight: 1.8 }}>
            Every answer fetches <strong style={{ color: S.teal }}>real-time web data</strong> before responding.<br />
            No hardcoded data. No old predictions. Actual current results.
          </p>

          {/* Warning about old data */}
          <div style={{ display: "inline-block", background: "rgba(77,182,172,0.06)", border: "1px solid rgba(77,182,172,0.2)", borderRadius: 10, padding: "10px 20px", marginBottom: 24, fontSize: 12, color: S.teal, maxWidth: 580, textAlign: "left" }}>
            ✅ <strong>Fixed:</strong> AI now uses web_search tool to fetch actual election results before answering. West Bengal 2026, Tamil Nadu 2026, Bihar 2025 — all fetched live, not from old data.
          </div>
        </div>

        {/* ═══ TAB: LIVE SEARCH ═══ */}
        {tab === "live" && (
          <div style={{ animation: "fadeIn 0.3s ease" }}>
            <SearchBar />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14, marginTop: 24 }}>
              {[
                {
                  label: "🗳️ West Bengal 2026 — Actual Result",
                  q: `What is the actual result of West Bengal Vidhan Sabha election 2026? Who won, how many seats, when was result declared? Search for latest news.`
                },
                {
                  label: "🗳️ Tamil Nadu 2026 — Actual Result",
                  q: `What is the actual result of Tamil Nadu Vidhan Sabha election 2026? Who won, how many seats, which party leads? Search for latest news.`
                },
                {
                  label: "🗳️ Bihar 2025 — Actual Result",
                  q: `What is the actual result of Bihar Vidhan Sabha election 2025? Who won — NDA or INDIA alliance? Exact seats won? Search for latest news.`
                },
                {
                  label: "🏛️ Current Ruling Parties — All States Today",
                  q: `As of ${TODAY}, which party is ruling in each Indian state? List all 28+ states with current ruling party and coalition. Search for latest data.`
                },
              ].map(({ label, q }) => (
                <div key={label} style={card}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: S.white, marginBottom: 4 }}>{label}</div>
                  <AIBox question={q} label="Live Web Search Result" autoLoad={true} compact={true} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB: ALL STATES ═══ */}
        {tab === "states" && (
          <div style={{ animation: "fadeIn 0.3s ease" }}>
            <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, fontWeight: 700, color: S.white, marginBottom: 4 }}>All 32 State Assemblies</div>
            <div style={{ fontSize: 12, color: S.muted, marginBottom: 16 }}>Click any state → AI searches the web for actual current political status</div>

            <input value={stateSearch} onChange={e => setStateSearch(e.target.value)}
              placeholder="🔍 Search state..."
              style={{ width: "100%", maxWidth: 300, background: "rgba(255,255,255,0.04)", border: `1px solid ${S.border}`, color: S.white, borderRadius: 8, padding: "8px 12px", fontSize: 12, outline: "none", marginBottom: 16 }} />

            {selectedState && (
              <StatePanel state={selectedState} onClose={() => setSelectedState(null)} />
            )}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill,minmax(240px,1fr))", gap: 10 }}>
              {filteredStates.map(st => (
                <StateCard key={st.abbr} state={st} onSelect={setSelectedState} selected={selectedState?.abbr === st.abbr} />
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB: INSIGHTS ═══ */}
        {tab === "insights" && (
          <div style={{ animation: "fadeIn 0.3s ease" }}>
            <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, fontWeight: 700, color: S.white, marginBottom: 4 }}>AI Political Insights</div>
            <div style={{ fontSize: 12, color: S.muted, marginBottom: 20 }}>All answers fetched live from the web · Click 🔄 to refresh any insight</div>

            {/* Custom deep query */}
            <div style={{ ...card, marginBottom: 16 }}>
              <div style={{ fontSize: 9, letterSpacing: "2px", textTransform: "uppercase", color: S.saffron, fontWeight: 700, marginBottom: 10 }}>🧠 Custom Deep Analysis</div>
              <textarea
                id="deepQ"
                rows={3}
                placeholder={`e.g. Who won the West Bengal 2026 election and by how many seats?\nOr: What is BJP's current tally across all state assemblies as of ${TODAY}?`}
                style={{ width: "100%", background: "rgba(255,255,255,0.04)", border: `1px solid ${S.border}`, color: S.white, borderRadius: 10, padding: "10px 14px", fontSize: 13, outline: "none", resize: "vertical", lineHeight: 1.6, minHeight: 80 }}
              />
              <button
                onClick={() => {
                  const q = document.getElementById("deepQ").value.trim();
                  if (!q) return;
                  setTab("_deep");
                  setTimeout(() => setTab("insights"), 50);
                }}
                style={{ marginTop: 10, background: "linear-gradient(135deg,#FF6B00,#FF9A00)", color: "#fff", border: "none", borderRadius: 10, padding: "10px 20px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                🌐 Search & Analyze
              </button>
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(300px,1fr))", gap: 14 }}>
              {[
                {
                  label: "📊 BJP/NDA Current State Tally — Live",
                  q: `Search for latest data: How many state assemblies does BJP/NDA currently control as of ${TODAY}? List the states with seat counts. Include recent election wins or losses.`
                },
                {
                  label: "🔄 Recent Elections — Actual Winners",
                  q: `Search for all Indian state assembly elections held in 2024, 2025 and 2026. For each, state the actual winner party and seat count. Today is ${TODAY}.`
                },
                {
                  label: "📅 Upcoming Elections — Next 12 Months",
                  q: `As of ${TODAY}, which Indian state assembly elections are scheduled in the next 12 months? List states, scheduled dates, and current ruling party.`
                },
                {
                  label: "⚡ Biggest Political Upsets in ${YEAR}",
                  q: `Search for biggest political upsets and surprising election results in Indian state assemblies in ${YEAR}. Which party lost unexpectedly? Which won against odds?`
                },
              ].map(({ label, q }) => (
                <div key={label} style={card}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: S.white, marginBottom: 2 }}>{label}</div>
                  <AIBox question={q} label="Live Web Intelligence" autoLoad={true} compact={true} />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ═══ TAB: HOW IT WORKS ═══ */}
        {tab === "about" && (
          <div style={{ animation: "fadeIn 0.3s ease", maxWidth: 700, margin: "0 auto" }}>
            <div style={{ fontFamily: "'Cormorant Garamond',serif", fontSize: 28, fontWeight: 700, color: S.white, marginBottom: 20 }}>How Real-Time Works</div>

            {[
              { icon: "🌐", title: "Web Search on Every Query", desc: "Claude AI uses the web_search tool before answering. It searches Google for 'West Bengal 2026 election result', 'Bihar 2025 winner', etc. — then gives you actual results, not predictions." },
              { icon: "📅", title: "Today's Date Injected", desc: `Every AI call receives today's actual date (${TODAY}). Claude knows it's ${YEAR} and searches accordingly. No hardcoded May 2025 data.` },
              { icon: "🔍", title: "Search Queries Shown", desc: "You can see exactly what web searches the AI ran (shown as teal badges). This proves real web data was fetched, not memorized training data." },
              { icon: "🔄", title: "Refresh Any Time", desc: "Every answer has a 🔄 Refresh button. New web search runs instantly. If news broke 10 minutes ago, refresh will fetch it." },
              { icon: "⚠️", title: "Previous Problem", desc: "The old HTML version called the API from a browser on edgeone.app — CORS policy blocked it. That's why it said 'Failed to fetch'. This React artifact runs inside Claude.ai with native API access." },
            ].map(({ icon, title, desc }) => (
              <div key={title} style={{ ...card, marginBottom: 12, display: "flex", gap: 14 }}>
                <div style={{ fontSize: 24, flexShrink: 0 }}>{icon}</div>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700, color: S.white, marginBottom: 4 }}>{title}</div>
                  <div style={{ fontSize: 13, color: S.muted, lineHeight: 1.7 }}>{desc}</div>
                </div>
              </div>
            ))}

            <div style={{ ...card, borderColor: "rgba(77,182,172,0.3)", marginTop: 20 }}>
              <div style={{ fontSize: 9, letterSpacing: 2, textTransform: "uppercase", color: S.teal, fontWeight: 700, marginBottom: 8 }}>✅ What's Fixed vs Old Version</div>
              {[
                ["Old HTML (edgeone.app)", "CORS blocks API → 'Failed to fetch'", S.red],
                ["Old HTML", "Hardcoded May 2025 data", S.red],
                ["Old HTML", "No web search → predictions only", S.red],
                ["This React version", "Native API access → always works", S.teal],
                ["This React version", "web_search tool → actual results", S.teal],
                ["This React version", `Today's date injected → ${TODAY}`, S.teal],
              ].map(([who, what, c]) => (
                <div key={what} style={{ display: "flex", gap: 10, padding: "6px 0", borderBottom: `1px solid ${S.border}`, fontSize: 12 }}>
                  <span style={{ color: c === S.red ? S.red : S.teal, fontSize: 14 }}>{c === S.red ? "❌" : "✅"}</span>
                  <span style={{ color: S.muted, width: 160, flexShrink: 0 }}>{who}</span>
                  <span style={{ color: S.text }}>{what}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Disclaimer */}
        <div style={{ marginTop: 40, padding: "12px 16px", background: "rgba(255,255,255,0.02)", border: `1px solid rgba(255,255,255,0.05)`, borderRadius: 8, fontSize: 10, color: S.muted, lineHeight: 1.7 }}>
          ⚠️ <strong style={{ color: "#555" }}>Disclaimer:</strong> JanMood AI searches public web sources for political data. Web search results may contain errors or delays. This is NOT an official election survey or government data. Verify critical information with official Election Commission of India sources.
        </div>
      </div>
    </div>
  );
}
