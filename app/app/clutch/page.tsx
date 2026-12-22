"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Keypair, PublicKey, Transaction, SystemProgram } from "@solana/web3.js";
import { ArrowLeft, ArrowUpRight, Check, Copy, RotateCcw, ShieldCheck, Sparkles } from "lucide-react";
import { useConnection, useWallet } from "@/components/Providers";
import { USDC_MINT } from "@/lib/consts";
import { Match, PID, ata, hex, privateConnection, routed, send, verify, type State } from "@/lib/clutch-chain";
import { clutchAssets, score } from "@/lib/clutch";
import PairButton from "@/components/PairButton";
import "./clutch.css";
import "./clutch-visual.css";

const sessionKey = (id: string, wallet: PublicKey) => `clutch-session-${id}-${wallet}`;
const link = (id: string) => `${location.origin}/clutch?match=${id}`;
const now = () => Math.floor(Date.now() / 1000);
const message = (error: unknown) => String(error instanceof Error ? error.message : error)
  .replace(/token=[^\s]+/g, "token=hidden").slice(0, 240);
const explorer = (kind: "tx" | "address", value: string) =>
  `https://explorer.solana.com/${kind}/${value}?cluster=devnet`;

export default function Clutch() {
  const { connection } = useConnection();
  const wallet = useWallet();
  const who = wallet.publicKey;
  const [id, setId] = useState("");
  const [mode, setMode] = useState<"friend" | "quick">("friend");
  const [searching, setSearching] = useState(false);
  const [proposed, setProposed] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [onBase, setOnBase] = useState(false);
  const [status, setStatus] = useState("Choose a pack to begin.");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, retry] = useState(0);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [tee, setTee] = useState(false);
  const [copied, setCopied] = useState(false);
  const [uncovered, setUncovered] = useState(false);
  const [rip, setRip] = useState(0);
  const [recent, setRecent] = useState<string[]>([]);
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const [quotes, setQuotes] = useState<Record<string, { usd: number; change24h: number; updatedAt: string }>>({});
  const [houseAddress, setHouseAddress] = useState("");
  const [quoteStatus, setQuoteStatus] = useState("Loading market references…");
  const action = useRef("");
  const ripStart = useRef<number | null>(null);
  const seat = state && who ? state.players.findIndex((p) => p.equals(who)) : -1;
  const currentAsset = state && state.round < 5 ? clutchAssets[state.assets[state.round]] : null;
  const totals = state ? score(state.cards) : null;
  const houseGame = !!state && state.players[1]?.toString() === houseAddress;
  const session = (room: State) => {
    if (!who) return null;
    const player = room.players.findIndex((p) => p.equals(who));
    if (player < 0) return null;
    try {
      const raw = localStorage.getItem(sessionKey(id, who));
      if (!raw) return null;
      const key = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
      return key.publicKey.equals(room.sessions[player]) ? key : null;
    } catch { return null; }
  };
  const record = (name: string, signature: string, matchId = id) => {
    const key = `clutch-receipts-${matchId}`;
    const next = { ...JSON.parse(localStorage.getItem(key) || "{}"), [name]: signature };
    localStorage.setItem(key, JSON.stringify(next));
    setReceipts(next);
  };
  async function walletTx(tx: Transaction, name: string, matchId = id) {
    const info = await wallet.sendTransaction(tx, connection);
    record(name, info.signature, matchId);
    const result = await connection.confirmTransaction(info, "confirmed");
    if (result.value.err) throw Error(`${name} failed on Solana.`);
  }
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get("mode") === "quick") setMode("quick");
    const matchId = params.get("match") || "";
    const openId = params.get("open") || "";
    if (matchId && !/^[a-f0-9]{32}$/.test(matchId)) setError("Invalid Clutch link.");
    else setId(matchId);
    if (/^[a-f0-9]{32}$/.test(openId)) setProposed(openId);
    setLoaded(true);
  }, []);
  useEffect(() => {
    fetch("/api/market-packs", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setQuotes(data.coins || {});
        setQuoteStatus(data.status === "live" ? "CoinGecko market reference · live" : "Market reference unavailable");
      }).catch(() => setQuoteStatus("Market reference unavailable"));
  }, []);
  useEffect(() => {
    fetch("/api/clutch-bot", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => setHouseAddress(data.address || ""))
      .catch(() => {});
  }, []);
  useEffect(() => {
    if (!who) return;
    const ids = JSON.parse(localStorage.getItem(`clutch-games-${who}`) || "[]") as string[];
    setRecent(ids.filter((v) => /^[a-f0-9]{32}$/.test(v)).slice(0, 5));
  }, [who, id]);
  useEffect(() => {
    setUncovered(false);
    setRip(0);
    action.current = "";
  }, [id, state?.round, state?.phase]);

  async function openOrJoin() {
    setError(""); setBusy(true);
    try {
      if (!who) { await wallet.connect(); return; }
      if (await connection.getGenesisHash() !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG")
        throw Error("Switch your wallet to Solana devnet.");
      const balance = await connection.getTokenAccountBalance(ata(who, USDC_MINT)).catch(() => null);
      if (!balance || BigInt(balance.value.amount) < 5_000_000n)
        throw Error("You need 5 mock USDC. Use Get funds above on the local demo.");
      if (await connection.getBalance(who) < 50_000_000)
        throw Error("You need at least 0.05 devnet SOL for rent and a session.");
      const matchId = id || proposed || hex(Array.from(crypto.getRandomValues(new Uint8Array(16))));
      const match = new Match(connection, matchId);
      const key = Keypair.generate();
      localStorage.setItem(sessionKey(matchId, who), JSON.stringify(Array.from(key.secretKey)));
      await walletTx(await match.enroll(who, key.publicKey, !!id, 35_000_000), id ? "Join" : "Open", matchId);
      if (!id) {
        const saved = JSON.parse(localStorage.getItem(`clutch-games-${who}`) || "[]") as string[];
        localStorage.setItem(`clutch-games-${who}`, JSON.stringify([matchId, ...saved.filter((x) => x !== matchId)].slice(0, 10)));
        history.replaceState(null, "", link(matchId));
        setId(matchId);
      }
      retry((n) => n + 1);
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function refund() {
    if (!state || !who) return;
    setBusy(true); setError("");
    try { await walletTx(await new Match(connection, id).refund(state, who), "Refund"); retry((n) => n + 1); }
    catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function claimNext() {
    if (!state || state.state !== 4 || !who) return;
    setBusy(true); setError("");
    try {
      const index = [0, 1, 2, 3, 4].find((i) => !(state.paid & (1 << i)));
      if (index === undefined) return;
      const tx = await new Match(connection, id).payout(state, who, index);
      if (tx) await walletTx(tx, `Payout ${index + 1}`);
      retry((n) => n + 1);
    } catch (e) { setError(message(e)); }
    finally { setBusy(false); }
  }
  async function play(kind: "scratch" | "keep" | "clutch") {
    if (!state || seat < 0 || !id) return;
    const key = session(state);
    if (!key) { setError("Your session key is in the browser where you joined. Reopen that browser."); return; }
    const marker = `${kind}:${state.round}`;
    if (busy || action.current === marker) return;
    setBusy(true); setError(""); action.current = marker;
    try {
      const er = await privateConnection(key);
      const match = new Match(connection, id);
      const sig = kind === "scratch"
        ? await match.scratch(er, key, state.round)
        : await match.choose(er, key, state.round, kind === "clutch");
      record(`${kind} ${state.round + 1}`, sig);
      retry((n) => n + 1);
    } catch (e) { action.current = ""; setError(message(e)); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    if (!loaded || !id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let privateRpc: Awaited<ReturnType<typeof privateConnection>> | undefined;
    let acted = "";
    const match = new Match(connection, id);
    setReceipts(JSON.parse(localStorage.getItem(`clutch-receipts-${id}`) || "{}"));
    const run = async () => {
      let wait = 900;
      try {
        const base = await match.read();
        if (stopped) return;
        if (!base) { setStatus("Waiting for host to open the pack…"); return; }
        let room: State;
        if (base === "delegated") {
          setOnBase(false);
          if (!privateRpc) {
            setStatus("Verifying MagicBlock private validator…");
            if (!(await routed(match.room)) || !(await routed(match.deck))) return;
            const stored = who && localStorage.getItem(sessionKey(id, who));
            const key = stored ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(stored))) : Keypair.generate();
            privateRpc = await privateConnection(key);
            setTee(true);
          }
          const read = await match.read(privateRpc);
          if (!read || read === "delegated") return;
          room = read;
        } else {
          privateRpc = undefined; setOnBase(true); room = base;
        }
        if (stopped) return;
        setState(room);
        const player = who ? room.players.findIndex((p) => p.equals(who)) : -1;
        const key = session(room);
        const late = now() > room.deadline.toNumber();
        const doOnce = async (tag: string, fn: () => Promise<string>) => {
          if (acted === tag) return;
          acted = tag;
          try { record(tag, await fn()); } catch (e) { acted = ""; throw e; }
        };
        if (room.state === 0) setStatus(late ? "Invite expired. Refund your entry." : player === 0 ? sessionStorage.getItem("house-bot-" + id) ? "The funded House bot is joining on devnet…" : "Invite a friend to join this pack." : "Join this pack to play.");
        if (room.state === 0 && player === 0) {
          const ticket = sessionStorage.getItem("house-bot-" + id);
          if (ticket) fetch("/api/clutch-bot", { method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ id, ticket }), signal: AbortSignal.timeout(4500),
          }).catch(() => {});
        }
        else if (room.state === 1) {
          setStatus("Both players funded. Moving the sealed deck to MagicBlock…");
          if (key && !late && base !== "delegated" && !sessionStorage.getItem("house-bot-" + id))
            await doOnce("delegate", () => match.route(key));
        } else if (room.state === 2) setStatus("Waiting for MagicBlock VRF…");
        else if (room.state === 3) {
          if (room.phase === 0) setStatus(`Round ${room.round + 1} · rip and scratch your sealed card`);
          else setStatus(`Round ${room.round + 1} · both choices lock before the next reveal`);
          if (key && privateRpc && room.phase === 0 && late)
            await doOnce(`timeout-scratch-${room.round}`, () => match.scratch(privateRpc!, key, room.round));
          if (key && privateRpc && room.phase === 1 && late)
            await doOnce(`timeout-choice-${room.round}`, () => match.choose(privateRpc!, key, room.round, false));
        } else if (room.state === 4 || room.state === 5) {
          setVerified(await verify(room));
          if (room.state === 4) {
            setStatus(base !== "delegated" ? "VRF verified. Distributing each stock prize…" : "Committing the result to Solana…");
            if (key && privateRpc && base === "delegated")
              await doOnce("finish", () => match.finish(privateRpc!, key));
            if (base !== "delegated" && key && player >= 0) {
              const index = [0, 1, 2, 3, 4].find((i) => !(room.paid & (1 << i)));
              if (index !== undefined) {
                const tx = await match.payout(room, key.publicKey, index);
                if (tx) await doOnce(`payout-${index}`, () => send(connection, tx, key));
              }
            }
          } else setStatus("All five stock prizes settled on Solana devnet.");
        } else if (room.state === 6) setStatus("The draw expired. Refund both entries.");
        else if (room.state === 7) setStatus("Entries refunded.");
        if ((room.state === 5 || room.state === 7) && key && who) {
          const remaining = await connection.getBalance(key.publicKey);
          if (remaining > 6000) await doOnce("return-session", () => send(connection,
            new Transaction().add(SystemProgram.transfer({
              fromPubkey: key.publicKey, toPubkey: who, lamports: remaining - 5000,
            })), key));
          else localStorage.removeItem(sessionKey(id, who));
        }
        if (room.state === 1 && key && privateRpc && !late)
          await doOnce("shuffle", () => match.shuffle(privateRpc!, key));
        setError("");
      } catch (e) {
        privateRpc = undefined; setTee(false); setError(message(e)); wait = 2500;
      } finally { if (!stopped) timer = setTimeout(run, wait); }
    };
    run();
    return () => { stopped = true; clearTimeout(timer); };
  }, [id, loaded, who, connection, revision]);

  const joinable = state?.state === 0 && seat < 0 && now() < state.deadline.toNumber();
  const refundable = state && onBase && (state.state === 6 ||
    (state.state === 0 && (seat === 0 || now() >= state.deadline.toNumber())) ||
    (state.state === 1 && now() >= state.deadline.toNumber()));
  const yourReady = state && seat >= 0 && !!(state.ready & (1 << seat));
  const choiceReady = state && seat >= 0 && !!(state.choiceReady & (1 << seat));
  const used = state && seat >= 0 && !!(state.clutchUsed & (1 << seat));
  return <main className="cl page-container">
    <div className="cl-top"><span><Sparkles size={15}/> CLUTCH / MAIN GAME</span>{id ? <Link href="/clutch"><ArrowLeft size={16}/> Clutch lobby</Link> : <span>FIVE ROUNDS · ONE CLUTCH</span>}</div>
    {!id || joinable ? <section className="cl-hero">
      <div><div className="cl-eyebrow">ONE CHANCE CHANGES EVERYTHING</div>
        <h1>Rip. Reveal.<br/><em>Risk it.</em></h1>
        <p>Five secret stock cards. One Clutch per player. Keep your revealed card, or give it up forever for a new sealed draw. Higher total takes every card; a tie keeps each player’s own cards.</p>
        <div className="cl-mode"><button className={mode === "friend" ? "selected" : ""} onClick={() => setMode("friend")}>Challenge a friend</button><button className={mode === "quick" ? "selected" : ""} onClick={() => setMode("quick")}>Quick match</button></div>
        <div className="cl-buttons"><button className="cl-primary" disabled={busy || !loaded || (mode === "quick" && !proposed && !id && !!who)} onClick={openOrJoin}>{busy ? "Confirming…" : !who ? "Connect wallet" : joinable ? "Join for 5 mock USDC" : mode === "quick" && !proposed ? "Finding your rival…" : mode === "quick" ? "Open matched pack · 5 mock USDC" : "Challenge a friend · 5 mock USDC"}<ArrowUpRight size={19}/></button>{mode === "quick" && who && !id && !proposed && <PairButton player={who.toString()} autoStart onSearch={setSearching}/>}</div>
        {mode === "quick" && <p className="cl-quick-note">{searching ? "Looking for a person. After eight seconds, the funded House bot can join." : "A person gets first chance to match. The funded House bot joins if nobody appears."}</p>}
        <div className="cl-hint">MagicBlock private deck + VRF · devnet mock tokens only · 0.035 devnet SOL session budget, returned when finished</div>
      </div>
      <div className="cl-stage" aria-label="Clutch Packs foil pack with Tesla and Nvidia stock pack artwork">
        <div className="cl-stage-orbit orbit-one"/><div className="cl-stage-orbit orbit-two"/>
        <div className="cl-stage-light"/>
        <div className="cl-stage-sleeve sleeve-tsla"><img src="/clutch-art/tsla-foil.png" alt="" draggable={false}/></div>
        <div className="cl-stage-sleeve sleeve-nvda"><img src="/clutch-art/nvda-foil.png" alt="" draggable={false}/></div>
        <div className="cl-stage-pack">
          <div className="cl-stage-crimp top-crimp"/><div className="cl-stage-crimp bottom-crimp"/>
          <div className="cl-stage-frame">
            <div className="cl-stage-serial"><span>CLUTCH / SERIES 01</span><span>05 CARDS</span></div>
            <div className="cl-stage-emblem"><span>✦</span><strong>1</strong><span>✦</span></div>
            <div className="cl-stage-wordmark">CLUTCH<br/><em>PACKS</em></div>
            <div className="cl-stage-stocks">AAPLx <i/> TSLAx <i/> NVDAx <i/> COINx <i/> PLTRx</div>
            <div className="cl-stage-rule">ONE REPLACEMENT. NO TAKEBACKS.</div>
          </div>
          <div className="cl-stage-seal"><span>TEAR HERE</span><b>↗</b></div>
        </div>
        <div className="cl-stage-caption"><span>THE MARKET IS SEALED</span><span>VRF DRAWS · DEVNET</span></div>
      </div>
    </section> : <section className="cl-game">
      <div className="cl-game-top"><span>{state?.state === 5 ? "MATCH COMPLETE" : state?.state === 0 ? "WAITING FOR RIVAL" : `ROUND ${Math.min((state?.round || 0) + 1, 5)} / 05`}</span><span>{tee && !onBase ? "◉ PRIVATE DRAW" : onBase ? "◉ SOLANA DEVNET" : "◉ CONNECTING"}</span></div>
      <h1>{state?.state === 3 && state.phase === 1 ? "One decision." : state?.state === 3 ? "The next card is hidden." : state?.state === 5 ? totals?.winner === seat && seat >= 0 ? "The pack is yours." : "Battle settled." : "The pack is opening."}</h1>
      <p className="cl-status" aria-live="polite">{status}</p>
      {state?.state === 0 && seat === 0 && <div className="cl-invite"><span>Send this link to a friend with another wallet</span><div><input readOnly value={link(id)} onFocus={(e) => e.target.select()}/><button onClick={async () => { await navigator.clipboard.writeText(link(id)); setCopied(true); }}>{copied ? <Check/> : <Copy/>}{copied ? "Copied" : "Copy"}</button></div><small>Localhost links open only on this computer. Use a public HTTPS URL to invite another device.</small></div>}
      {state && state.state >= 3 && state.state <= 5 && <>
        <div className="cl-progress">{Array.from({length:5}, (_, i) => <div key={i} className={i < state.round ? "done" : i === state.round ? "active" : ""}><b>0{i + 1}</b><span>{i < state.round || state.phase === 1 && i === state.round ? clutchAssets[state.assets[i]]?.symbol : "SEALED"}</span></div>)}</div>
        {state.state === 3 && <div className="cl-table">
          <div className="cl-player"><span>{seat < 0 ? "PLAYER ONE · SPECTATING" : "YOU"}</span><strong>{totals?.totals[seat < 0 ? 0 : seat] ?? 0}<small> pts</small></strong></div>
          <div className="cl-card-area"><div className="cl-rip-line">{state.phase === 1 ? currentAsset?.symbol : "SEALED STOCK"} <span> / </span> CARD {String(state.round + 1).padStart(2, "0")}</div>
            <div className={`cl-card ${state.phase === 1 ? "revealed" : uncovered ? "opened" : ""} ${state.phase === 1 && state.cards[state.round * 2 + Math.max(seat, 0)] >= 5 ? "rare" : ""} ${busy && state.phase === 0 ? "processing" : ""}`}
              onPointerDown={(event) => { if (state.phase === 0) { ripStart.current = event.clientX; event.currentTarget.setPointerCapture(event.pointerId); } }}
              onPointerMove={(event) => { if (ripStart.current === null || state.phase !== 0) return; const width = event.currentTarget.getBoundingClientRect().width; const next = Math.min(100, Math.max(rip, 100 * (event.clientX - ripStart.current) / width)); setRip(next); if (next >= 55) setUncovered(true); }}
              onPointerUp={() => { ripStart.current = null; }}
              onPointerCancel={() => { ripStart.current = null; }}>
              <div className="cl-card-inner">
                <div className="cl-card-top"><span>CLUTCH / STOCK CARD</span><span>0{state.round + 1} / 05</span></div>
                <div className="cl-card-halo"><span>{state.phase === 1 ? currentAsset?.symbol.replace("x", "") : "?"}</span></div>
                <div className="cl-card-identity"><span>{state.phase === 1 ? currentAsset?.symbol : "HIDDEN DRAW"}</span><strong>{state.phase === 1 ? `${state.cards[state.round * 2 + Math.max(seat,0)]}×` : "SEALED"}</strong><small>{state.phase === 1 ? "YOUR REVEALED CARD" : "OUTCOME STAYS HIDDEN UNTIL BOTH SCRATCH"}</small></div>
                <div className="cl-card-bottom"><span>CLUTCH PACKS</span><span>✦ VRF DRAW ✦</span></div>
              </div>
              {state.phase === 0 && <div className="cl-foil" style={{ transform: `translate3d(${rip * 1.15}%, ${-rip / 10}px, 0) rotate(${rip / 7}deg)` }}>
                <div className="cl-foil-crimp"/><div className="cl-foil-head"><span>CLUTCH</span><span>ROUND 0{state.round + 1}</span></div>
                <div className="cl-foil-crest">✦<strong>1</strong>✦</div><div className="cl-foil-name">CLUTCH<br/>PACKS</div>
                <div className="cl-foil-tear"><span>DRAG TO TEAR</span><b>→</b></div><div className="cl-foil-foot">FIVE DRAWS · ONE CHANCE</div>
                <div className="cl-foil-crimp bottom"/>
              </div>}
            </div>
            {state.phase === 0 && seat >= 0 && !yourReady && <p className="cl-rip-help">Drag the foil away, then confirm your on-chain scratch.</p>}
            {state.phase === 0 && seat >= 0 && !yourReady && <button className="cl-primary" disabled={busy} onClick={() => play("scratch")}>{uncovered ? "Scratch my card" : "Rip & scratch card"}<ArrowUpRight size={18}/></button>}
            {state.phase === 0 && yourReady && <div className="cl-locked">Your card is locked. Waiting for the other scratch…</div>}
            {state.phase === 1 && seat >= 0 && !choiceReady && <div className="cl-choice"><button disabled={busy} onClick={() => play("keep")}>Keep {state.cards[state.round * 2 + seat]}×<small>Lock this card</small></button><button disabled={busy || !!used} onClick={() => play("clutch")}><RotateCcw size={22}/> {used ? "Clutch spent" : "CLUTCH"}<small>{used ? "One use per match" : "Throw this card away for a secret replacement"}</small></button></div>}
            {state.phase === 1 && choiceReady && <div className="cl-locked">Choice locked. Both decisions reveal together.</div>}
          </div><div className="cl-player right"><span>{houseGame ? "FUNDED HOUSE BOT" : seat < 0 ? "PLAYER TWO" : "RIVAL"}</span><strong>{totals?.totals[seat === 0 || seat < 0 ? 1 : 0] ?? 0}<small> pts</small></strong></div>
        </div>}
        <div className="cl-history">{Array.from({length:5}, (_, i) => <div key={i}><span>0{i+1} / {i < state.round || state.phase === 1 && i === state.round ? clutchAssets[state.assets[i]]?.symbol : "UNKNOWN"}</span><span>{i < state.round || state.phase === 1 && i === state.round ? `${state.cards[i*2]}×  :  ${state.cards[i*2+1]}×` : "—  :  —"}</span><span>{state.clutchAt[0] === i || state.clutchAt[1] === i ? "CLUTCH" : ""}</span></div>)}</div>
      </>}
      {state?.state === 5 && <div className="cl-result"><div>{totals?.winner === null ? "TIE GAME" : houseGame && totals?.winner === 1 ? "HOUSE BOT WON" : seat < 0 ? `PLAYER ${totals?.winner === 0 ? "ONE" : "TWO"} WON` : totals?.winner === seat ? "YOU WON" : "RIVAL WON"}</div><strong>{totals?.totals[0]} <span>:</span> {totals?.totals[1]}</strong><p>Five stock prizes settled to wallet token accounts.</p>{verified === true && <span className="cl-verified"><ShieldCheck size={18}/> All 20 VRF draws and five stock positions verified</span>}</div>}
      {state?.state === 5 && totals && <div className="cl-prizes"><div><span>PAID TO PLAYER ONE</span><span>PAID TO PLAYER TWO</span></div>{totals.awards.map((award, round) => { const asset = clutchAssets[state.assets[round]]; return <div key={round}><span>{((award[0] * asset.units) / 1e8).toLocaleString("en-US", { maximumFractionDigits: 6 })} {asset.symbol}</span><span>{((award[1] * asset.units) / 1e8).toLocaleString("en-US", { maximumFractionDigits: 6 })} {asset.symbol}</span></div>; })}</div>}
    </section>}
    {refundable && <button className="cl-secondary" disabled={busy} onClick={refund}>Cancel and refund</button>}
    {state?.state === 4 && onBase && who && (error || !session(state)) && <button className="cl-secondary" disabled={busy} onClick={claimNext}>Complete next unpaid prize with wallet</button>}
    {error && <div className="cl-error" role="alert">{error} <button onClick={() => retry((n) => n + 1)}>Retry</button></div>}
    <section id="how-it-works" className="cl-guide"><div className="cl-guide-intro"><span>THE CLUTCH GAME</span><h2>Five cards.<br/>One decision.</h2><p>Clutch is a two-player stock pack battle with one risky replacement per player.</p></div><div className="cl-guide-steps"><div><b>01 / ENTER</b><h3>Choose your rival</h3><p>Invite a friend or use Quick match. A person gets first chance; a funded House bot joins if nobody is waiting. Both seats pay 5 devnet mock USDC.</p></div><div><b>02 / REVEAL</b><h3>Open five cards</h3><p>Both players rip and scratch one hidden stock card per round. MagicBlock VRF fixes the outcomes before the first reveal.</p></div><div><b>03 / CLUTCH</b><h3>Risk one card</h3><p>Once per match, discard your revealed card for a secret replacement. After five rounds, the higher score wins both packs’ fixed mock stock-token rewards.</p></div></div></section>
    <section id="odds" className="cl-odds"><span>DRAW ODDS PER CARD</span><div>{[["0×","62%"],["1×","30%"],["2×","5%"],["5×","2%"],["10×","0.9%"],["100×","0.099%"],["1,000×","0.001%"]].map(([tier,chance])=><div key={tier}><strong>{tier}</strong><small>{chance}</small></div>)}</div><p>Clutch uses one fresh replacement drawn by the same VRF seed. CoinGecko prices are public market context; they never change the score or payout.</p></section>
    <section className="cl-proof"><div><b>THE MARKET IS THE STORY</b><p>{quoteStatus}. Market quotes describe the assets. Fixed token rewards and VRF decide the winner.</p></div><div className="cl-quotes">{clutchAssets.map((asset) => { const q = quotes[asset.coinGeckoId]; return <div key={asset.symbol}><span>{asset.symbol}</span><strong>{q ? `$${q.usd.toLocaleString("en-US", { maximumFractionDigits: 2 })}` : "—"}</strong><small className={q?.change24h >= 0 ? "up" : ""}>{q ? `${q.change24h?.toFixed(2)}% 24H` : "QUOTE PENDING"}</small></div>; })}</div></section>
    <section className="cl-footer"><p>One Clutch per player. Cards are selected by MagicBlock VRF, held in a private deck until reveal, then checked against the public commitment before payout.</p>{id && <a href={explorer("address", new Match(connection,id).room.toString())} target="_blank">Match account ↗</a>}<a href={explorer("address", PID.toString())} target="_blank">Clutch program ↗</a>{Object.entries(receipts).map(([name, sig]) => <a key={name} href={explorer("tx", sig)} target="_blank">{name} ↗</a>)}{!id && recent.map((matchId) => <Link key={matchId} href={`/clutch?match=${matchId}`}>Resume {matchId.slice(-6)} ↗</Link>)}</section>
  </main>;
}
