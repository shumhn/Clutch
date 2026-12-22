"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Keypair,
  PublicKey,
  Transaction,
  SystemProgram,
} from "@solana/web3.js";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Check,
  Copy,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trophy,
  UserPlus,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useConnection, useWallet } from "@/components/Providers";
import { USDC_MINT } from "@/lib/consts";
import {
  Match,
  ata,
  hex,
  privateConnection,
  routed,
  send,
  verify,
  type State,
} from "@/lib/clutch-chain";
import { clutchAssets, score } from "@/lib/clutch";
import { CLUTCH_ODDS_V2 } from "@/lib/clutch-odds";
import { completedClutchRedraws, type ClutchRedraw } from "@/lib/clutch-reveal";
import { TIERS, TIER_KEYS, tierByMultiplier } from "@/lib/holo-tokens";
import { playClutchSfx, playFlipSfx, playRipSfx, playWinSfx } from "@/lib/sfx";
import { HoloCard } from "@/components/holo/HoloCard";
import {
  ClutchHeroStage,
  TearableFoilPack,
} from "@/components/holo/ClutchPack";
import { ConfettiBurst } from "@/components/holo/ConfettiBurst";
import { ClutchReveal } from "@/components/holo/ClutchReveal";
import { RaritySplash } from "@/components/holo/RaritySplash";
import { usePackOpening } from "@/components/holo/usePackOpening";
import MatchHistory from "@/components/MatchHistory";
import ClutchExplainer from "@/components/ClutchExplainer";
import WhyMagicBlock from "@/components/WhyMagicBlock";
import QuickMatch, { MatchStage } from "@/components/QuickMatch";
import { SEARCH_MS, type Pairing } from "@/lib/matchmaking";
import { useRouter } from "next/navigation";
import "./clutch.css";

const sessionKey = (id: string, wallet: PublicKey) =>
  `clutch-session-${id}-${wallet}`;
const link = (id: string) => `${location.origin}/clutch/room/${id}`;
const now = () => Math.floor(Date.now() / 1000);
const message = (error: unknown) =>
  String(error instanceof Error ? error.message : error)
    .replace(/token=[^\s]+/g, "token=hidden")
    .slice(0, 240);

// Navigation and bot startup can overlap once Solana confirms the host entry.
// A room reload can safely call the idempotent local endpoint again.
const launches = new Map<string, Promise<void>>();
function launchHouse(id: string, ticket: string) {
  const pending = launches.get(id);
  if (pending) return pending;
  const request = startHouse(id, ticket).finally(() => launches.delete(id));
  launches.set(id, request);
  return request;
}
async function startHouse(id: string, ticket: string) {
  const response = await fetch("/api/clutch-bot", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, ticket }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const result = await response.json().catch(() => ({}));
    throw Error(result.error || "House Bot could not join. Retry or refund your entry.");
  }
}

const PREVIEW_SYMBOLS = [
  "AAPLx",
  "COINx",
  "TSLAx",
  "NVDAx",
  "PLTRx",
  "TSLAx",
  "NVDAx",
] as const;

export default function ClutchExperience({ initialRoomId = "" }: { initialRoomId?: string }) {
  const { connection } = useConnection();
  const wallet = useWallet();
  const who = wallet.publicKey;
  const [id] = useState(initialRoomId);
  const isRoom = !!initialRoomId;
  const [searching, setSearching] = useState(false);
  const [publicHost, setPublicHost] = useState(false);
  const [quickMatchAvailable, setQuickMatchAvailable] = useState(false);
  const hasRemoteBot = Boolean(process.env.NEXT_PUBLIC_QUICK_MATCH_BACKEND);
  const [botOnly, setBotOnly] = useState(hasRemoteBot);
  const hideQuickMatch = publicHost && !hasRemoteBot && !quickMatchAvailable;
  const [sfx, setSfx] = useState(true);
  const router = useRouter();
  const [quickRoom, setQuickRoom] = useState<Pairing | null>(null);
  const [entryStatus, setEntryStatus] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<State | null>(null);
  const [onBase, setOnBase] = useState(false);
  const [status, setStatus] = useState(
    initialRoomId ? "Loading this battle room…" : "Choose a mode to begin.",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [revision, retry] = useState(0);
  const [verified, setVerified] = useState<boolean | null>(null);
  const [tee, setTee] = useState(false);
  const [copied, setCopied] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const [houseAddress, setHouseAddress] = useState("");
  const [splashKey, setSplashKey] = useState<string | null>(null);
  const [confetti, setConfetti] = useState(0);
  const [confettiTone, setConfettiTone] = useState<"win" | "rare" | "clutch">("win");
  const action = useRef("");
  const lastFlip = useRef<string | null>(null);
  const [optimisticRip, setOptimisticRip] = useState<string | null>(null);
  const [pendingClutchRound, setPendingClutchRound] = useState<string | null>(null);
  const [redraws, setRedraws] = useState<ClutchRedraw[]>([]);
  const observedRound = useRef<{ id: string; round: number } | null>(null);

  useEffect(() => {
    const isPublic = !["localhost", "127.0.0.1"].includes(location.hostname);
    setPublicHost(isPublic);
  }, []);

  useEffect(() => {
    if (!who) setSearching(false);
  }, [who]);

  const seat = state && who ? state.players.findIndex((p) => p.equals(who)) : -1;
  const currentAsset =
    state && state.round < 5 ? clutchAssets[state.assets[state.round]] : null;
  const houseGame = !!state && state.players[1]?.toString() === houseAddress;
  const mySeat = seat < 0 ? 0 : seat;
  const rivalSeat = mySeat === 0 ? 1 : 0;
  const roundKey = state?.state === 3 ? `${id}:${state.round}` : null;
  const yourReady = !!(roundKey && state && state.ready & (1 << mySeat));
  const rivalReady = !!(roundKey && state && state.ready & (1 << rivalSeat));
  const confirmed = !!roundKey && state?.phase === 1;
  const youStartedRip = !!roundKey && optimisticRip === roundKey;
  const { showCards, youRipping, rivalRipping } = usePackOpening(
    roundKey, confirmed, yourReady || youStartedRip, rivalReady,
  );
  const openingCards = confirmed && !showCards;
  const totals = state ? score(openingCards ? state.cards.slice(0, state.round * 2) : state.cards) : null;
  const myTotal = totals?.totals[mySeat] ?? 0;
  const rivalTotal = totals?.totals[rivalSeat] ?? 0;
  const poolTotal = myTotal + rivalTotal;
  const myPct = poolTotal === 0 ? 50 : Math.round((myTotal / poolTotal) * 100);
  const rivalPct = 100 - myPct;
  const myCardValue =
    state && state.phase === 1 && state.round < 5
      ? state.cards[state.round * 2 + mySeat] ?? 0
      : 0;
  const rivalCardValue =
    state && state.phase === 1 && state.round < 5
      ? state.cards[state.round * 2 + rivalSeat] ?? 0
      : 0;
  const myTier = tierByMultiplier(myCardValue);
  const rivalTier = tierByMultiplier(rivalCardValue);

  useEffect(() => {
    if (!roundKey || !showCards || lastFlip.current === roundKey) return;
    lastFlip.current = roundKey;
    playFlipSfx(sfx, myCardValue >= 5 || rivalCardValue >= 5);
    if (myCardValue >= 5) {
      setSplashKey(roundKey);
      setConfettiTone("rare");
      setConfetti((c) => c + 1);
    }
  }, [roundKey, showCards, myCardValue, rivalCardValue, sfx]);

  useEffect(() => {
    if (!state) return;
    const previous = observedRound.current;
    if (!previous || previous.id !== id) {
      observedRound.current = { id, round: state.round };
      return;
    }
    if (state.round <= previous.round) return;
    observedRound.current = { id, round: state.round };
    const completed = completedClutchRedraws(state, previous.round);
    if (!completed.length) return;
    setRedraws(completed);
    playClutchSfx(sfx);
    if (completed.some(({ before, after }) => after > before)) {
      setConfettiTone("clutch");
      setConfetti((c) => c + 1);
    }
  }, [id, state, sfx]);

  useEffect(() => {
    if (state?.state === 5 && totals && totals.winner !== null) {
      playWinSfx(sfx);
      setConfettiTone("win");
      setConfetti((c) => c + 1);
    }
  }, [state?.state, totals?.winner, sfx]);

  const session = (room: State) => {
    if (!who) return null;
    const player = room.players.findIndex((p) => p.equals(who));
    if (player < 0) return null;
    try {
      const raw = localStorage.getItem(sessionKey(id, who));
      if (!raw) return null;
      const key = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(raw)));
      return key.publicKey.equals(room.sessions[player]) ? key : null;
    } catch {
      return null;
    }
  };
  const record = (name: string, signature: string, matchId = id) => {
    const key = `clutch-receipts-${matchId}`;
    const next = {
      ...JSON.parse(localStorage.getItem(key) || "{}"),
      [name]: signature,
    };
    localStorage.setItem(key, JSON.stringify(next));
  };
  async function walletTx(tx: Transaction, name: string, matchId = id) {
    const info = await wallet.sendTransaction(tx, connection);
    record(name, info.signature, matchId);
    const result = await connection.confirmTransaction(info, "confirmed");
    if (result.value.err) throw Error(`${name} failed on Solana.`);
  }

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (initialRoomId) {
      const saved = sessionStorage.getItem("quick-room-" + initialRoomId);
      if (saved) setQuickRoom(JSON.parse(saved));
    }
    const matchId = params.get("match") || "";
    if (!isRoom && /^[a-f0-9]{32}$/.test(matchId)) {
      location.replace(`/clutch/room/${matchId}`);
      return;
    }
    if (matchId && !/^[a-f0-9]{32}$/.test(matchId))
      setError("Invalid Clutch link.");
    setLoaded(true);
  }, [isRoom, initialRoomId]);
  useEffect(() => {
    fetch("/api/clutch-bot", { cache: "no-store" })
      .then((response) => response.json())
      .then((data) => {
        setHouseAddress(data.address || "");
        setBotOnly(hasRemoteBot || Boolean(data.botOnly));
        setQuickMatchAvailable(Boolean(data.quickMatch && data.enabled));
      })
      .catch(() => {});
  }, [hasRemoteBot]);
  useEffect(() => {
    if (!who) return;
    const ids = JSON.parse(
      localStorage.getItem(`clutch-games-${who}`) || "[]",
    ) as string[];
    setRecent(ids.filter((v) => /^[a-f0-9]{32}$/.test(v)).slice(0, 5));
  }, [who, id]);
  useEffect(() => {
    action.current = "";
  }, [id, state?.round, state?.phase]);

  // Only a deliberate Quick match click can join the queue. Restoring a
  // connected wallet on load must never start a match or submit an entry.
  async function startQuickMatch() {
    if (hideQuickMatch || isRoom || !loaded || busy || wallet.connecting) return;
    setEntryStatus("");
    setError("");
    try {
      if (!who) await wallet.connect("Guest");
      setSearching(true);
    } catch (e) {
      setError(message(e));
    }
  }

  function challengeFriend() {
    if (publicHost && !who) {
      setError("Connect a funded devnet wallet to invite a friend.");
      return;
    }
    void openOrJoin();
  }

  async function openOrJoin(pair?: Pairing) {
    setError("");
    setBusy(true);
    try {
      if (!who) {
        await wallet.connect("Guest");
        return false;
      }
      if (pair) setEntryStatus("Checking your devnet balance…");
      const [genesis, balance, lamports] = await Promise.all([
        connection.getGenesisHash(),
        connection.getTokenAccountBalance(ata(who, USDC_MINT)).catch(() => null),
        connection.getBalance(who),
      ]);
      if (genesis !== "EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG")
        throw Error("Switch your wallet to Solana devnet.");
      if (!balance || BigInt(balance.value.amount) < 5_000_000n)
        throw Error(publicHost
          ? "On-chain matches need a wallet with 5 Clutch mock USDC. Try the wallet-free live demo."
          : "You need 5 mock USDC. Switch to a funded devnet wallet.");
      if (lamports < 50_000_000)
        throw Error("You need at least 0.05 devnet SOL for rent and a session.");
      const matchId =
        id ||
        pair?.match ||
        hex(Array.from(crypto.getRandomValues(new Uint8Array(16))));
      const match = new Match(connection, matchId);
      const key = Keypair.generate();
      if (pair || id) void privateConnection(key).catch(() => {});
      localStorage.setItem(
        sessionKey(matchId, who),
        JSON.stringify(Array.from(key.secretKey)),
      );
      if (pair) setEntryStatus(wallet.walletName === "Guest wallet"
        ? "Opening your room on Solana devnet…" : "Approve the entry in your wallet to open the room.");
      await walletTx(
        await match.enroll(who, key.publicKey, !!id, 35_000_000),
        id ? "Join" : "Open",
        matchId,
      );
      if (!id) {
        const saved = JSON.parse(
          localStorage.getItem(`clutch-games-${who}`) || "[]",
        ) as string[];
        localStorage.setItem(
          `clutch-games-${who}`,
          JSON.stringify(
            [matchId, ...saved.filter((x) => x !== matchId)].slice(0, 10),
          ),
        );
        if (pair?.bot) {
          const ticket = sessionStorage.getItem("house-bot-" + matchId);
          if (ticket) void launchHouse(matchId, ticket).catch(() => {}); // Room retries on failure.
        }
        if (pair) setEntryStatus("Entry confirmed. Entering the room…");
        router.push(`/clutch/room/${matchId}`);
        return true;
      }
      retry((n) => n + 1);
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function enterQuickMatch(pair: Pairing, ticket: string) {
    sessionStorage.setItem("quick-room-" + pair.match, JSON.stringify(pair));
    if (pair.bot) sessionStorage.setItem("house-bot-" + pair.match, ticket);
    if (pair.host) {
      const opened = await openOrJoin(pair);
      // A submitted entry may still land after an RPC timeout. Keep its bot seat.
      return opened || !!localStorage.getItem("clutch-receipts-" + pair.match);
    }
    setEntryStatus("Entering your rival’s room…");
    router.push(`/clutch/room/${pair.match}`);
    return true;
  }

  async function refund() {
    if (!state || !who) return;
    setBusy(true);
    setError("");
    try {
      await walletTx(await new Match(connection, id).refund(state, who), "Refund");
      retry((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function claimNext() {
    if (!state || state.state !== 4 || !who) return;
    setBusy(true);
    setError("");
    try {
      const index = [0, 1, 2, 3, 4].find((i) => !(state.paid & (1 << i)));
      if (index === undefined) return;
      const tx = await new Match(connection, id).payout(state, who, index);
      if (tx) await walletTx(tx, `Payout ${index + 1}`);
      retry((n) => n + 1);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  async function play(kind: "scratch" | "keep" | "clutch") {
    if (!state || seat < 0 || !id) return;
    const key = session(state);
    if (!key) {
      setError(
        "Your session key is in the browser where you joined. Reopen that browser.",
      );
      return;
    }
    const marker = `${kind}:${state.round}`;
    if (busy || action.current === marker) return;
    setBusy(true);
    setError("");
    action.current = marker;
    try {
      if (kind === "scratch") {
        setOptimisticRip(roundKey);
        playRipSfx(sfx);
      }
      if (kind === "clutch") setPendingClutchRound(roundKey);
      const er = await privateConnection(key);
      const match = new Match(connection, id);
      const sig =
        kind === "scratch"
          ? await match.scratch(er, key, state.round)
          : await match.choose(er, key, state.round, kind === "clutch");
      record(`${kind} ${state.round + 1}`, sig);
      retry((n) => n + 1);
    } catch (e) {
      action.current = "";
      if (kind === "scratch") setOptimisticRip(null);
      if (kind === "clutch") setPendingClutchRound(null);
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!loaded || !id) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let privateRpc:
      | Awaited<ReturnType<typeof privateConnection>>
      | undefined;
    let acted = "";
    let settlement = "";
    let fallbackAt = 0;
    const match = new Match(connection, id);
    const run = async () => {
      let wait = 900;
      try {
        const base = await match.read();
        if (stopped) return;
        if (!base) {
          setStatus("Waiting for host to open the pack…");
          return;
        }
        let room: State;
        if (base === "delegated") {
          setOnBase(false);
          if (!privateRpc) {
            setStatus("Securing both packs with MagicBlock…");
            const stored = who && localStorage.getItem(sessionKey(id, who));
            const key = stored
              ? Keypair.fromSecretKey(Uint8Array.from(JSON.parse(stored)))
              : Keypair.generate();
            const [roomReady, deckReady, rpc] = await Promise.all([
              routed(match.room), routed(match.deck), privateConnection(key),
            ]);
            if (stopped || !roomReady || !deckReady) return;
            privateRpc = rpc;
            setTee(true);
          }
          const read = await match.read(privateRpc);
          if (!read || read === "delegated") return;
          room = read;
        } else {
          privateRpc = undefined;
          setOnBase(true);
          room = base;
        }
        if (stopped) return;
        setState(room);
        if (room.state < 3) wait = 450;
        const player = who ? room.players.findIndex((p) => p.equals(who)) : -1;
        const key = session(room);
        const late = now() > room.deadline.toNumber();
        const doOnce = async (tag: string, fn: () => Promise<string>) => {
          if (acted === tag) return;
          acted = tag;
          try {
            record(tag, await fn());
          } catch (e) {
            acted = "";
            throw e;
          }
        };
        if (room.state === 0)
          setStatus(
            late
              ? "Invite expired. Refund your entry."
              : player === 0
                ? sessionStorage.getItem("house-bot-" + id)
                  ? "House Bot is confirming its entry…"
                  : quickRoom ? "Waiting for your rival to confirm entry…" : "Invite a friend to join this pack."
                : "Join this pack to play.",
          );
        if (room.state === 0 && player === 0) {
          const ticket = sessionStorage.getItem("house-bot-" + id);
          if (ticket && !late && acted !== "launch-bot") {
            await launchHouse(id, ticket);
            acted = "launch-bot";
          }
        } else if (room.state === 1) {
          setStatus(privateRpc ? "Requesting the MagicBlock shuffle…" : "Both entries confirmed. Securing the deck…");
          if (
            key &&
            !late &&
            base !== "delegated" &&
            !sessionStorage.getItem("house-bot-" + id)
          )
            await doOnce("delegate", () => match.route(key));
        } else if (room.state === 2) setStatus("MagicBlock VRF is shuffling the cards…");
        else if (room.state === 3) {
          if (room.phase === 0)
            setStatus(`Round ${room.round + 1} · both players rip side by side`);
          else
            setStatus(
              `Round ${room.round + 1} · both choices lock before the next reveal`,
            );
          if (key && privateRpc && room.phase === 0 && late)
            await doOnce(`timeout-scratch-${room.round}`, () =>
              match.scratch(privateRpc!, key, room.round),
            );
          if (key && privateRpc && room.phase === 1 && late)
            await doOnce(`timeout-choice-${room.round}`, () =>
              match.choose(privateRpc!, key, room.round, false),
            );
        } else if (room.state === 4 || room.state === 5) {
          setVerified(await verify(room));
          if (room.state === 4) {
            setStatus(
              base !== "delegated"
                ? "VRF verified. Distributing each stock prize…"
                : "Committing the result to Solana…",
            );
            // Let the funded bot submit first. Take over if it stops advancing.
            const progress = (base === "delegated" ? "commit" : "pay") + room.paid;
            if (progress !== settlement) {
              settlement = progress;
              fallbackAt = Date.now() + 5500;
            }
            if (room.players[1].toString() === houseAddress && player === 0 && Date.now() < fallbackAt) {
              setError("");
              return;
            }
            if (key && privateRpc && base === "delegated")
              await doOnce("finish", () => match.finish(privateRpc!, key));
            if (base !== "delegated" && key && player >= 0) {
              const index = [0, 1, 2, 3, 4].find(
                (i) => !(room.paid & (1 << i)),
              );
              if (index !== undefined) {
                const tx = await match.payout(room, key.publicKey, index);
                if (tx)
                  await doOnce(`payout-${index}`, () =>
                    send(connection, tx, key),
                  );
              }
            }
          } else setStatus("All five stock prizes settled on Solana devnet.");
        } else if (room.state === 6)
          setStatus("The draw expired. Refund both entries.");
        else if (room.state === 7) setStatus("Entries refunded.");
        if ((room.state === 5 || room.state === 7) && key && who) {
          const remaining = await connection.getBalance(key.publicKey);
          if (remaining > 6000)
            await doOnce("return-session", () =>
              send(
                connection,
                new Transaction().add(
                  SystemProgram.transfer({
                    fromPubkey: key.publicKey,
                    toPubkey: who,
                    lamports: remaining - 5000,
                  }),
                ),
                key,
              ),
            );
          else localStorage.removeItem(sessionKey(id, who));
        }
        if (room.state === 1 && key && privateRpc && !late)
          await doOnce("shuffle", () => match.shuffle(privateRpc!, key));
        setError("");
      } catch (e) {
        privateRpc = undefined;
        setTee(false);
        setError(message(e));
        wait = 2500;
      } finally {
        if (!stopped) timer = setTimeout(run, wait);
      }
    };
    run();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id, loaded, who, connection, revision, quickRoom, houseAddress]);

  const joinable =
    state?.state === 0 && seat < 0 && now() < state.deadline.toNumber();
  const refundable =
    state &&
    onBase &&
    (state.state === 6 ||
      (state.state === 0 &&
        (seat === 0 || now() >= state.deadline.toNumber())) ||
      (state.state === 1 && now() >= state.deadline.toNumber()));
  const choiceReady =
    state && seat >= 0 && !!(state.choiceReady & (1 << seat));
  const clutchPending = !!roundKey && pendingClutchRound === roundKey;
  const used = !!(state && state.clutchUsed & (1 << mySeat));
  const rivalUsed = !!(state && state.clutchUsed & (1 << rivalSeat));

  if (!isRoom && searching && who && !hideQuickMatch) {
    return <QuickMatch key={who.toString()} player={who.toString()} botOnly={botOnly}
      status={entryStatus} error={error} onMatch={enterQuickMatch}
      onCancel={() => { setError(""); setSearching(false); }} />;
  }

  if (quickRoom && who && (!state || state.state < 3) && !error &&
      !(state && now() >= state.deadline.toNumber())) {
    return (
      <MatchStage player={who.toString()} bot={quickRoom.bot} rival={quickRoom.rival}
        status={status} step={tee && !onBase ? 4 : !state || (state.state === 0 && onBase) ? 2 : 3}
        warmup={!joinable}>
        {joinable ? (
          <button className="button-primary" disabled={busy} onClick={() => void openOrJoin()}>
            {busy ? "Confirming entry…" : "Join battle"} <ArrowRight size={16} />
          </button>
        ) : refundable ? (
          <button className="button-secondary" disabled={busy} onClick={refund}>
            Cancel and refund
          </button>
        ) : (
          <Link href="/clutch" className="button-secondary"><ArrowLeft size={15} /> Lobby</Link>
        )}
      </MatchStage>
    );
  }

  return (
    <div className="space-y-16 sm:space-y-20">
      <ConfettiBurst burstKey={confetti} tone={confettiTone} />
      {redraws.length > 0 && (
        <ClutchReveal
          key={`${id}-clutch-${redraws[redraws.length - 1].round}`}
          redraws={redraws}
          sfx={sfx}
          labels={seat === 0 ? ["You", houseGame ? "House Bot" : "Rival"]
            : seat === 1 ? ["Rival", "You"] : ["Player 1", houseGame ? "House Bot" : "Player 2"]}
        />
      )}

      {splashKey === roundKey && splashKey && currentAsset && showCards && (
        <RaritySplash
          rarity={myTier.key}
          symbol={currentAsset.symbol}
          mult={`${myCardValue}×`}
          onClose={() => setSplashKey(null)}
        />
      )}

      {/* ---------- FLIPPED HERO (PACKS LEFT, COPY/CTA RIGHT) OR LIVE ARENA ---------- */}
      {!isRoom ? (
        <section className="grid grid-cols-1 items-center gap-10 py-6 sm:py-10 lg:grid-cols-[0.94fr_1.06fr] lg:gap-12">
          {/* LEFT: Dual floating foil packs with soft studio spotlights */}
          <div className="fade-up order-2 lg:order-1">
            <ClutchHeroStage />
          </div>

          {/* RIGHT: Display headline and controls */}
          <div className="fade-up order-1 flex min-w-0 flex-col items-start [animation-delay:70ms] [container-type:inline-size] lg:order-2">
            <div className="flex items-center gap-4 opacity-90" aria-label="Built with Solana and MagicBlock">
              <img src="/brand/solana.svg" alt="Solana" className="h-5 w-5 rounded-full" />
              <img src="/brand/magicblock-wordmark.svg" alt="MagicBlock" className="h-4 w-auto" />
            </div>

            <h1 className="display mt-5 text-[min(7.4cqi,46px)] leading-[1.12] text-[var(--color-fg)]">
              <span className="block whitespace-nowrap">ONE CLUTCH</span>
              <span className="mt-1.5 block whitespace-nowrap text-[var(--color-accent)]">CAN FLIP</span>
              <span className="mt-1.5 block whitespace-nowrap">THE MATCH.</span>
            </h1>

            <p className="subhead mt-5 max-w-[460px] text-[17px] leading-[1.45] text-[#cbd5e1] sm:text-[19px]">
              Battle a rival over five rounds. Keep the stock cards you pull, or use your one Clutch to swap a card for a hidden draw that could change the whole game.
            </p>

            <div className="cl-play-actions mt-7">
              <Link href="/clutch/demo" className="button-primary">
                <Play size={14} className="fill-current" aria-hidden="true" />
                Try live demo
              </Link>
              {!hideQuickMatch && (
                <button
                  type="button"
                  className="button-secondary"
                  disabled={busy || !loaded || wallet.connecting}
                  onClick={startQuickMatch}
                >
                  Quick match <ArrowRight size={16} aria-hidden="true" />
                </button>
              )}
            </div>

            <p className="mt-3 text-sm text-slate-300" role="status">
              {wallet.connecting ? "Connecting your wallet…"
                : hideQuickMatch ? "Play five rounds without a wallet."
                : botOnly ? "Play the House Bot on Solana devnet."
                : `No player in ${SEARCH_MS / 1000}s? The House Bot steps in.`}
            </p>
            <button
              type="button"
              className="mt-3 inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-300 transition-colors hover:text-cyan-300 disabled:opacity-50"
              disabled={busy || !loaded || wallet.connecting}
              onClick={challengeFriend}
            >
              <UserPlus size={16} />
              {busy ? "Preparing invite…" : "Challenge a friend"}
              <ArrowRight size={14} />
            </button>
            <p className="num mt-1 text-[11px] leading-relaxed text-slate-400">
              Devnet entry · 5 mock USDC + 0.035 SOL session funding
            </p>
            {error && <p role="alert" className="mt-3 text-sm text-[#ff927a]">{error}</p>}
            {recent.length > 0 && (
              <div className="num mt-4 flex flex-wrap items-center gap-2 text-[11px] text-[#94a3b8]">
                <span>Resume:</span>
                {recent.slice(0, 3).map((matchId) => (
                  <Link key={matchId} href={`/clutch/room/${matchId}`} className="text-[#22d3ee] hover:underline">
                    {matchId.slice(-6)} ↗
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>
      ) : (
        /* ---------- REAL ON-CHAIN SIMULTANEOUS BATTLE ---------- */
        <section className="mesh overflow-hidden rounded-[28px] border border-white/10 px-5 py-7 sm:px-9 sm:py-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href="/clutch"
              className="glass inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium text-white hover:bg-white/[0.12]"
            >
              <ArrowLeft size={13} /> Lobby
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSfx((v) => !v)}
                aria-label={sfx ? "Mute sound effects" : "Enable sound effects"}
                className="glass inline-flex h-8 w-8 items-center justify-center rounded-full text-white/80 hover:bg-white/[0.12] hover:text-white"
              >
                {sfx ? <Volume2 size={14} /> : <VolumeX size={14} />}
              </button>
              <span className="num inline-flex items-center gap-1.5 rounded-full bg-[#00F5A0] px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-[#022014] shadow-[0_0_20px_-6px_#00F5A0]">
                <span className="pulse-dot h-1.5 w-1.5 rounded-full bg-[#022014]" />
                {tee && !onBase
                  ? "Private TEE rollup"
                  : onBase
                    ? "Solana devnet"
                    : "Connecting…"}
              </span>
            </div>
          </div>

          <div className="mt-6 text-center">
            <h1 className="display text-[28px] text-white sm:text-[42px]">
              {showCards
                ? "Keep or Clutch"
                : openingCards ? "Opening"
                : state?.state === 3
                  ? `Round ${state.round + 1}`
                  : state?.state === 7
                    ? "Refunded"
                  : state?.state === 5
                    ? totals?.winner === seat && seat >= 0
                      ? "Victory"
                      : totals?.winner === null
                        ? "Dead heat"
                        : "Settled"
                    : "Dealing"}
            </h1>
            <p className="subhead mt-2 text-lg text-white/85" aria-live="polite">
              {openingCards ? "Both packs are open. Revealing the cards…" : status}
            </p>
          </div>

          <div className="mx-auto mt-7 grid max-w-[620px] grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-2xl border border-white/10 bg-[#070b12]/80 px-4 py-4 text-center" aria-label="Battle score" aria-live="polite">
            <div>
              <div className="num text-[10px] font-bold uppercase tracking-[0.16em] text-[#22d3ee]">{seat < 0 ? "Player 1" : "You"}</div>
              <div className="score-pop num mt-1 text-4xl font-bold text-white">{myTotal}</div>
            </div>
            <div>
              <div className="num text-[10px] uppercase tracking-widest text-[#64748b]">{state?.state === 5 ? "Final" : `Round ${state?.state === 3 ? state.round + 1 : 1}/5`}</div>
              <div className="display mt-1 text-lg text-[#94a3b8]">VS</div>
            </div>
            <div>
              <div className="num text-[10px] font-bold uppercase tracking-[0.16em] text-[#ff6b4a]">{houseGame ? "House bot" : seat < 0 ? "Player 2" : "Rival"}</div>
              <div className="score-pop num mt-1 text-4xl font-bold text-white">{rivalTotal}</div>
            </div>
          </div>

          {joinable && (
            <div className="mt-6 flex flex-col items-center gap-2">
              <button className="button-primary" disabled={busy || !loaded} onClick={() => void openOrJoin()}>
                {busy ? "Confirming entry…" : !who ? "Connect to join" : "Join battle"} <ArrowRight size={16} />
              </button>
              <span className="num text-xs text-[#94a3b8]">5 mock USDC entry · Solana devnet</span>
            </div>
          )}

          {state?.state === 0 && seat === 0 && !quickRoom && (
            <div className="surface mx-auto mt-7 max-w-lg p-5">
              <label
                htmlFor="invite-url"
                className="block text-xs font-medium text-[#94a3b8]"
              >
                Share this link with a friend
              </label>
              <div className="mt-2 flex h-11 items-center overflow-hidden rounded-full border border-white/10 bg-[#070b12] pl-4 pr-1">
                <input
                  id="invite-url"
                  readOnly
                  value={link(id)}
                  onFocus={(e) => e.target.select()}
                  className="num min-w-0 flex-1 bg-transparent text-xs text-white outline-none"
                />
                <button
                  onClick={async () => {
                    await navigator.clipboard.writeText(link(id));
                    setCopied(true);
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#22d3ee] px-4 text-xs font-bold text-[#03151c] hover:bg-[#67e8f9]"
                >
                  {copied ? <Check size={13} /> : <Copy size={13} />}
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[#64748b]">
                Localhost links open only on this computer. Use HTTPS for another
                device.
              </p>
            </div>
          )}

          {state?.state === 7 && <MatchHistory key={id} id={id} state={state} />}
          {state && state.state >= 3 && state.state <= 5 && (
            <>
              <div className="mx-auto mt-7 max-w-2xl space-y-4">
                <div className="grid grid-cols-5 gap-2">
                  {Array.from({ length: 5 }, (_, i) => {
                    const revealed =
                      i < state.round || (showCards && i === state.round);
                    const active = state.state === 3 && i === state.round;
                    const done = i < state.round || state.state === 5;
                    const clutched =
                      state.clutchAt[0] === i || state.clutchAt[1] === i;
                    return (
                      <div
                        key={i}
                        className={`rounded-2xl border px-2 py-2.5 text-center ${
                          active
                            ? "border-[#22d3ee]/60 bg-[#22d3ee]/10"
                            : done
                              ? "border-white/10 bg-white/[0.05]"
                              : "border-white/[0.06] bg-white/[0.02]"
                        }`}
                      >
                        <div className="num flex items-center justify-center gap-1 text-[10px] text-[#94a3b8]">
                          <span className={active ? "text-[#22d3ee]" : ""}>
                            R{i + 1}
                          </span>
                          {clutched && (
                            <span className="rounded bg-[#ff6b4a]/25 px-1 text-[8px] font-bold text-[#ff6b4a]">
                              C
                            </span>
                          )}
                        </div>
                        <div
                          className={`mt-0.5 truncate text-xs font-semibold ${
                            revealed ? "text-white" : "text-[#64748b]"
                          }`}
                        >
                          {revealed
                            ? clutchAssets[state.assets[i]]?.symbol
                            : "Sealed"}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Live Lead Bar */}
                <div>
                  <div className="num mb-1.5 flex items-center justify-between text-[11px] font-semibold">
                    <span className="text-[#22d3ee]">
                      {seat < 0 ? "P1" : "You"} · {myPct}%
                    </span>
                    <span className="text-[#64748b]">
                      {myTotal === rivalTotal
                        ? "Even"
                        : myTotal > rivalTotal
                          ? `Lead +${myTotal - rivalTotal}`
                          : `Behind -${rivalTotal - myTotal}`}
                    </span>
                    <span className="text-[#ff6b4a]">
                      {houseGame ? "Bot" : seat < 0 ? "P2" : "Rival"} · {rivalPct}%
                    </span>
                  </div>
                  <div className="cl-lead-track flex">
                    <div className="cl-lead-you" style={{ width: `${myPct}%` }} />
                    <div className="cl-lead-rival" style={{ width: `${rivalPct}%` }} />
                  </div>
                </div>
              </div>

              {state.state === 3 && (
                <>
                  <div className="mx-auto mt-7 grid max-w-[900px] grid-cols-1 items-stretch gap-4 sm:grid-cols-[1fr_auto_1fr] sm:gap-5">
                    <div className="cl-lane-you flex flex-col items-center p-5 sm:p-6">
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="num rounded-full bg-[#22d3ee] px-2.5 py-0.5 text-[11px] font-bold text-[#03151c]">
                          {seat < 0 ? "P1" : "YOU"}
                        </span>
                        <span className="num text-[10px] font-semibold text-[#94a3b8]">
                          {used ? "CLUTCH SPENT" : "1 CLUTCH"}
                        </span>
                      </div>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span
                          key={`ly-${myTotal}`}
                          className="score-pop num text-4xl font-semibold text-white"
                        >
                          {myTotal}
                        </span>
                        <span className="num text-xs text-[#64748b]">pts</span>
                      </div>

                      <div className="mt-4 flex flex-1 flex-col items-center justify-center py-2">
                        {!showCards ? (
                          <TearableFoilPack
                            key={`you-${roundKey}`}
                            side="you"
                            roundLabel={`ROUND ${state.round + 1}`}
                            busy={busy}
                            ready={yourReady}
                            ripping={youRipping}
                            interactive={seat >= 0 && !youRipping && !yourReady}
                            onRip={() => play("scratch")}
                          />
                        ) : (
                          <div key={`you-card-${roundKey}`} className="flipin">
                            <HoloCard
                              symbol={currentAsset?.symbol || "NVDAx"}
                              rarity={myTier.key}
                              mult={`${myCardValue}×`}
                              subtitle={myTier.label}
                              metaLeft={`Round ${state.round + 1}`}
                              metaRight={myTier.odds}
                              tilt={0.3 + state.round * 0.08}
                              width={212}
                            />
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="relative flex items-center justify-center py-1 sm:flex-col sm:py-6">
                      <div
                        aria-hidden="true"
                        className="hidden h-full w-px sm:block"
                        style={{
                          background:
                            "linear-gradient(180deg, transparent, rgba(34,211,238,0.4) 30%, rgba(255,107,74,0.4) 70%, transparent)",
                        }}
                      />
                      <span className="cl-vs-badge num rounded-full px-3 py-1 text-xs font-bold text-white sm:absolute">
                        VS
                      </span>
                    </div>

                    <div className="cl-lane-rival flex flex-col items-center p-5 sm:p-6">
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="num inline-flex items-center gap-1 rounded-full bg-[#ff6b4a] px-2.5 py-0.5 text-[11px] font-bold text-[#1a0702]">
                          {houseGame && <Bot size={12} />}
                          {houseGame ? "BOT" : seat < 0 ? "P2" : "RIVAL"}
                        </span>
                        <span className="num text-[10px] font-semibold text-[#94a3b8]">
                          {rivalUsed ? "CLUTCH SPENT" : "1 CLUTCH"}
                        </span>
                      </div>
                      <div className="mt-3 flex items-baseline gap-1.5">
                        <span
                          key={`lr-${rivalTotal}`}
                          className="score-pop num text-4xl font-semibold text-white"
                        >
                          {rivalTotal}
                        </span>
                        <span className="num text-xs text-[#64748b]">pts</span>
                      </div>

                      <div className="mt-4 flex flex-1 flex-col items-center justify-center py-2">
                        {!showCards ? (
                          <TearableFoilPack
                            key={`rival-${roundKey}`}
                            side="rival"
                            roundLabel={`ROUND ${state.round + 1}`}
                            ready={rivalReady}
                            ripping={rivalRipping}
                          />
                        ) : (
                          <div
                            key={`rival-card-${roundKey}`}
                            className="flipin"
                            style={{ animationDelay: "90ms" }}
                          >
                            <HoloCard
                              symbol={currentAsset?.symbol || "NVDAx"}
                              rarity={rivalTier.key}
                              mult={`${rivalCardValue}×`}
                              subtitle={rivalTier.label}
                              metaLeft={`Round ${state.round + 1}`}
                              metaRight={rivalTier.odds}
                              tilt={0.62 - state.round * 0.08}
                              width={212}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-3">
                    {state.phase === 0 && seat >= 0 && !yourReady && (
                      <button
                        className="button-primary h-12 px-7"
                        disabled={busy}
                        onClick={() => play("scratch")}
                      >
                        <Sparkles size={16} />
                        {busy ? "Confirming rip…" : "Rip & scratch card"}
                      </button>
                    )}
                    {state.phase === 0 && yourReady && (
                      <p className="glass num rounded-full px-4 py-2 text-xs text-[#22d3ee]">
                        Torn &amp; locked · waiting for rival…
                      </p>
                    )}
                    {showCards && seat >= 0 && !choiceReady && (
                      <div className="grid w-full grid-cols-2 gap-3">
                        <button
                          type="button"
                          className="cl-btn-keep"
                          disabled={busy || clutchPending}
                          onClick={() => play("keep")}
                        >
                          <span className="text-[15px] font-bold">
                            Keep {myCardValue}×
                          </span>
                          <span className="num text-[11px] opacity-70">
                            Lock card
                          </span>
                        </button>
                        <button
                          type="button"
                          className="cl-btn-clutch"
                          disabled={busy || used || clutchPending}
                          onClick={() => play("clutch")}
                        >
                          <span className="inline-flex items-center gap-1.5 text-[15px] font-bold">
                            <RotateCcw size={14} />
                            {clutchPending ? "Locking…" : used ? "Spent" : "Clutch"}
                          </span>
                          <span className="num text-[11px] opacity-75">
                            {used ? "One per match" : state.clutchUsed & CLUTCH_ODDS_V2 ? "25% chance of 0×" : "Secret redraw"}
                          </span>
                        </button>
                      </div>
                    )}
                    {showCards && choiceReady && (
                      <p className="glass num rounded-full px-4 py-2 text-xs text-[#ff6b4a]">
                        {clutchPending ? "Clutch locked · waiting for rival’s choice…" : "Choice locked · revealing both together…"}
                      </p>
                    )}
                  </div>
                </>
              )}

              {state.state === 5 && totals && (
                <div className="surface mx-auto mt-8 max-w-xl p-8 text-center">
                  <span className="glass mx-auto grid h-12 w-12 place-items-center rounded-full text-[#22d3ee]">
                    <Trophy size={22} />
                  </span>
                  <div className="num my-4 text-6xl font-semibold">
                    <span className="text-[#22d3ee]">{totals.totals[0]}</span>
                    <span className="mx-3 text-[#64748b]">:</span>
                    <span className="text-[#ff6b4a]">{totals.totals[1]}</span>
                  </div>
                  {verified === true && (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#34d399]">
                      <ShieldCheck size={14} /> All 20 VRF draws verified
                    </p>
                  )}

                  <div className="mt-7 border-t border-white/[0.08] text-left">
                    <div className="num grid grid-cols-2 border-b border-white/[0.08] py-2.5 text-[10px] uppercase tracking-[0.12em]">
                      <span className="text-[#22d3ee]">Player one</span>
                      <span className="text-right text-[#ff6b4a]">
                        Player two
                      </span>
                    </div>
                    {totals.awards.map((award, round) => {
                      const asset = clutchAssets[state.assets[round]];
                      return (
                        <div
                          key={round}
                          className="num grid grid-cols-2 border-b border-white/[0.08] py-2.5 text-xs last:border-b-0"
                        >
                          <span>
                            {((award[0] * asset.units) / 1e8).toLocaleString(
                              "en-US",
                              { maximumFractionDigits: 6 },
                            )}{" "}
                            <span className="text-[#64748b]">
                              {asset.symbol}
                            </span>
                          </span>
                          <span className="text-right">
                            {((award[1] * asset.units) / 1e8).toLocaleString(
                              "en-US",
                              { maximumFractionDigits: 6 },
                            )}{" "}
                            <span className="text-[#64748b]">
                              {asset.symbol}
                            </span>
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <Link href="/clutch" className="button-primary mx-auto mt-7 inline-flex">
                    <RotateCcw size={15} /> Play another battle
                  </Link>
                </div>
              )}

              {state.state === 5 && <MatchHistory key={id} id={id} state={state} />}

              <div className="surface mx-auto mt-8 max-w-xl overflow-hidden">
                {Array.from({ length: 5 }, (_, i) => {
                  const show =
                    i < state.round || (showCards && i === state.round);
                  const clutched =
                    state.clutchAt[0] === i || state.clutchAt[1] === i;
                  return (
                    <div
                      key={i}
                      className="num grid grid-cols-3 border-b border-white/[0.08] px-5 py-3 text-xs last:border-b-0"
                    >
                      <span className="text-[#94a3b8]">
                        0{i + 1}{" "}
                        <span className={show ? "text-white" : "text-[#64748b]"}>
                          {show
                            ? clutchAssets[state.assets[i]]?.symbol
                            : "Sealed"}
                        </span>
                      </span>
                      <span className="text-center font-medium text-white">
                        {show
                          ? `${state.cards[i * 2]}×  :  ${state.cards[i * 2 + 1]}×`
                          : "—  :  —"}
                      </span>
                      <span className="text-right text-[#ff6b4a]">
                        {clutched ? "Clutch" : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* Recoverable actions & errors */}
      {(refundable ||
        (state?.state === 4 && onBase && who && (error || !session(state))) ||
        error) && (
        <div className="space-y-4">
          <div className="flex flex-wrap justify-center gap-3">
            {refundable && (
              <button
                className="button-secondary"
                disabled={busy}
                onClick={refund}
              >
                Cancel and refund
              </button>
            )}
            {state?.state === 4 &&
              onBase &&
              who &&
              (error || !session(state)) && (
                <button
                  className="button-secondary"
                  disabled={busy}
                  onClick={claimNext}
                >
                  Complete next unpaid prize
                </button>
              )}
          </div>
          {error && (
            <div
              className="mx-auto flex max-w-xl items-center justify-between gap-4 rounded-2xl border border-[#ff6b4a]/35 bg-[#ff6b4a]/10 px-4 py-3 text-sm text-white"
              role="alert"
            >
              <span>{error}</span>
              <button
                onClick={() => retry((n) => n + 1)}
                className="shrink-0 font-semibold text-[#ff6b4a] underline"
              >
                Retry
              </button>
            </div>
          )}
        </div>
      )}

      {!isRoom && <>
      <ClutchExplainer />
      <WhyMagicBlock />
      {/* ---------- DRAW ODDS (all 7 HoloCards) ---------- */}
      <section id="odds" className="cl-section-anchor">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="display text-3xl text-white sm:text-4xl">Pull odds</h2>
            <p className="subhead mt-2 text-lg text-[#94a3b8]">
              Initial card odds for both players.
            </p>
          </div>
          <span className="num text-xs text-[#64748b]">Per initial draw</span>
        </div>

        <ul className="cl-odds-shelf flex gap-4 overflow-x-auto pb-2 pt-6 xl:grid xl:grid-cols-7 xl:overflow-visible">
          {TIER_KEYS.map((key, idx) => {
            const tier = TIERS[key];
            const sym = PREVIEW_SYMBOLS[idx];
            return (
              <li
                key={key}
                className="flex flex-none flex-col items-center gap-2.5 transition-transform duration-200 hover:-translate-y-1 xl:min-w-0"
              >
                <HoloCard
                  symbol={sym}
                  rarity={key}
                  mult={`${tier.mult.toLocaleString("en-US")}×`}
                  subtitle={tier.label}
                  metaLeft="Per card"
                  metaRight={tier.odds}
                  tilt={(0.14 + idx * 0.12) % 1}
                  width={156}
                />
                <div className="flex w-[156px] items-baseline justify-between px-0.5">
                  <span className="text-xs font-semibold" style={{ color: tier.color }}>
                    {tier.label} {tier.mult.toLocaleString("en-US")}×
                  </span>
                  <span className="num text-[11px] text-[#64748b]">
                    {tier.odds}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {/* ---------- REDESIGNED RULES (Asymmetric editorial split, NOT 4-card clone) ---------- */}
      <section id="how-it-works" className="cl-section-anchor">
        <div className="grid gap-6 lg:grid-cols-[0.85fr_1.15fr]">
          <div className="mesh flex flex-col justify-between rounded-[26px] border border-white/10 p-7 sm:p-9">
            <div>
              <span className="inline-flex items-center rounded-full bg-[#ff6b4a] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#1a0702]">
                Game rules
              </span>
              <h2 className="display mt-3 text-3xl text-white sm:text-4xl">
                Win both.
              </h2>
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-[#cbd5e1]">
                Every match deals 10 base cards and 10 hidden backups from a
                single VRF seed. Higher total sweeps both packs’ mock stock
                tokens — a tie lets each player keep their own.
              </p>
            </div>
            <div className="mt-8 space-y-3 border-t border-white/10 pt-5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">Higher final total</span>
                <span className="num font-semibold text-[#22d3ee]">
                  100% of both packs
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[#94a3b8]">Exact tie</span>
                <span className="num font-semibold text-white">
                  Keep own pack
                </span>
              </div>
            </div>
          </div>

          <div className="surface divide-y divide-white/[0.08] px-6 sm:px-8">
            {[
              {
                n: "01",
                title: "Stake 5 mock USDC each",
                body: hideQuickMatch
                  ? "The live demo needs no wallet. On-chain friend challenges need two funded devnet wallets; Quick match is unavailable on this deployment."
                  : botOnly
                    ? "Quick match pairs you with the House Bot. You can also invite a friend by link."
                    : "Quick match looks for a player for 2 seconds, then pairs you with the House Bot. You can also invite a friend by link.",
                accent: "text-[#22d3ee]",
              },
              {
                n: "02",
                title: "Rip sealed cards together",
                body: "Both players drag the foil seal to open the same round’s stock card inside MagicBlock’s private TEE rollup.",
                accent: "text-[#34d399]",
              },
              {
                n: "03",
                title: "Call Clutch once to flip it",
                body: "Keep what you pulled, or spend your single Clutch to discard it forever for a secret replacement draw.",
                accent: "text-[#ff6b4a]",
              },
            ].map((step) => (
              <div
                key={step.n}
                className="grid gap-2 py-6 sm:grid-cols-[52px_1fr] sm:items-baseline"
              >
                <span className={`num text-sm font-bold ${step.accent}`}>
                  {step.n}
                </span>
                <div>
                  <h3 className="subhead text-xl text-white">{step.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#94a3b8]">
                    {step.body}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      </>}

    </div>
  );
}
