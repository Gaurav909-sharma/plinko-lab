/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState, useRef } from "react";
import { PlinkoBoard, PlinkoBoardRef } from "./components/PlinkoBoard";
import Verifier from "./components/Verifier";
import { getPayoutMultiplier, paytable } from "./lib/paytable";

export default function App() {
  const [activeTab, setActiveTab] = useState<"game" | "verify">("game");

  // Client configuration inputs
  const [clientSeed, setClientSeed] = useState("lucky-spin");
  const [betCents, setBetCents] = useState(100);
  const [dropColumn, setDropColumn] = useState(6);
  const [muted, setMuted] = useState(false);

  // Active round state tracking
  const [roundId, setRoundId] = useState<string | null>(null);
  const [commitHex, setCommitHex] = useState<string>("");
  const [nonce, setNonce] = useState<string>("");
  const [serverSeed, setServerSeed] = useState<string | null>(null);
  const [payoutAmount, setPayoutAmount] = useState<number | null>(null);
  const [isCommitLoading, setIsCommitLoading] = useState(false);

  // Simulation variables from server
  const [path, setPath] = useState<any[]>([]);
  const [binIndex, setBinIndex] = useState<number | null>(null);
  const [outcomePegMapHash, setOutcomePegMapHash] = useState<string>("");
  const [animating, setAnimating] = useState(false);

  // Game log histories
  const [recentRounds, setRecentRounds] = useState<any[]>([]);
  const [landingHistory, setLandingHistory] = useState<number[]>([]);

  // Sound and graphics easter eggs states
  const [debugGrid, setDebugGrid] = useState(false);
  const [tiltAngle, setTiltAngle] = useState(0);
  const [dungeonTheme, setDungeonTheme] = useState(false);

  // Typed key buffer for Open Sesame
  const [keyBuffer, setKeyBuffer] = useState("");

  const boardRef = useRef<PlinkoBoardRef | null>(null);

  // Golden ball check helper: last 3 consecutive landings were bin 6
  const goldenBallActive =
    landingHistory.length >= 3 &&
    landingHistory.slice(0, 3).every((bin) => bin === 6);

  // Get next commitment when mounting or reset
  const generateNewCommitment = async () => {
    setIsCommitLoading(true);
    setPayoutAmount(null);
    setServerSeed(null);
    try {
      const res = await fetch("/api/rounds/commit", { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setRoundId(data.roundId);
        setCommitHex(data.commitHex);
        setNonce(data.nonce);
      }
    } catch (err) {
      console.error("Failed to commit next seed:", err);
    } finally {
      setIsCommitLoading(false);
    }
  };

  const fetchRecentRounds = async () => {
    try {
      const res = await fetch("/api/rounds?limit=10");
      if (res.ok) {
        const data = await res.json();
        setRecentRounds(data);
      }
    } catch (err) {
      console.error("Recent rounds fetching failures:", err);
    }
  };

  // Mount logic
  useEffect(() => {
    generateNewCommitment();
    fetchRecentRounds();
  }, []);

  // Keyboard shortcut listener and word typed tracker
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Avoid tracking during inputs
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }

      // Keys shortcut toggles
      if (e.key === "ArrowLeft") {
        setDropColumn((prev) => Math.max(0, prev - 1));
      } else if (e.key === "ArrowRight") {
        setDropColumn((prev) => Math.min(12, prev + 1));
      } else if (e.key === " " && !animating && roundId) {
        e.preventDefault();
        handleDrop();
      } else if (e.key.toLowerCase() === "t") {
        // Toggle board tilt angle randomly ±5 degrees
        setTiltAngle((current) => (current === 0 ? (Math.random() > 0.5 ? 5 : -5) : 0));
      } else if (e.key.toLowerCase() === "g") {
        // G key turns on Debug grid coordinates mapping overlay
        setDebugGrid((prev) => !prev);
      }

      // Buffer capturing for word triggers "open sesame"
      const ch = e.key.toLowerCase();
      if (ch.length === 1 || ch === " ") {
        setKeyBuffer((prev) => {
          const updated = (prev + ch).slice(-30); // secure bounds
          if (updated.endsWith("open sesame")) {
            setDungeonTheme((d) => !d);
            // reset buffer
            return "";
          }
          return updated;
        });
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [animating, roundId, clientSeed, betCents, dropColumn]);

  // Drop callback routine
  const handleDrop = async () => {
    if (animating || !roundId) return;

    try {
      setAnimating(true);
      setPayoutAmount(null);

      const res = await fetch(`/api/rounds/${roundId}/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clientSeed,
          betCents,
          dropColumn,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json();
        alert(errorData.error || "Simulation error. Please reset seed.");
        setAnimating(false);
        return;
      }

      const data = await res.json();
      setPath(data.path);
      setBinIndex(data.binIndex);
      setOutcomePegMapHash(data.pegMapHash);

      // Start actual HTML5 Canvas physical motion track ball path!
      if (boardRef.current) {
        boardRef.current.dropBall();
      }
    } catch (error) {
      console.error(error);
      setAnimating(false);
    }
  };

  // Callback when ball landing triggered inside canvas board
  const onAnimationComplete = async () => {
    if (!roundId || binIndex === null) return;

    try {
      // POST reveal server seed
      const res = await fetch(`/api/rounds/${roundId}/reveal`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        setServerSeed(data.serverSeed);

        // Retrieve current payout
        const mult = getPayoutMultiplier(binIndex);
        const payoutVal = (betCents * mult) / 100;
        setPayoutAmount(payoutVal);

        // Append to local streak tracking for golden balls
        setLandingHistory((prev) => [binIndex, ...prev]);

        // Refresh lists
        fetchRecentRounds();
      }
    } catch (err) {
      console.error("Reveal sequence failure:", err);
    } finally {
      setAnimating(false);
    }
  };

  // Reset to let user continue playing!
  const playAgain = () => {
    generateNewCommitment();
  };

  // Toggle tab view safely
  if (activeTab === "verify") {
    return (
      <div className="min-h-screen bg-[#07070c] selection:bg-purple-500/30 selection:text-white">
        <Verifier onBack={() => setActiveTab("game")} />
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen w-full selection:bg-cyan-500/30 selection:text-white transition-colors duration-500 ${
        dungeonTheme ? "bg-[#180e07]" : "bg-[#07070c]"
      }`}
      id="main-scaffold-layout"
    >
      <div className="max-w-7xl mx-auto px-4 py-6 md:py-10">
        {/* Navigation / Header */}
        <div className="flex flex-col sm:flex-row justify-between items-center mb-8 border-b border-white/5 pb-6">
          <div className="text-center sm:text-left mb-4 sm:mb-0">
            <h1
              id="main-app-title"
              className={`text-4xl font-black tracking-widest uppercase select-none ${
                dungeonTheme
                  ? "bg-gradient-to-r from-orange-400 to-amber-600 bg-clip-text text-transparent drop-shadow-[0_2px_12px_rgba(249,115,22,0.4)]"
                  : "bg-gradient-to-r from-cyan-400 to-purple-500 bg-clip-text text-transparent drop-shadow-[0_2px_15px_rgba(6,182,212,0.4)]"
              }`}
            >
              PLINKO LAB
            </h1>
            <p className="text-xs font-mono tracking-tight text-gray-400 mt-1">
              PROVABLY FAIR PHYSICAL PROTOTYPING NODE
            </p>
          </div>

          <div className="flex items-center gap-4">
            <button
              onClick={() => setActiveTab("verify")}
              id="nav-to-verifier"
              className="px-4 py-2 border border-white/10 text-gray-300 hover:text-white hover:border-cyan-500/50 rounded font-mono text-xs transition-all font-semibold"
            >
              VERIFIER ENGINE
            </button>
            <button
              onClick={() => setMuted(!muted)}
              id="btn-mute-toggle"
              className="p-2 border border-white/5 bg-white/5 rounded text-gray-400 hover:text-white hover:bg-white/10 transition-all text-xs font-mono"
              title={muted ? "Unmute audio" : "Mute audio"}
            >
              {muted ? "🔊 MUTED" : "🔊 AUDIO ON"}
            </button>
          </div>
        </div>

        {/* Layout Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          
          {/* LEFT PANEL: CONFIGURATION */}
          <div className="lg:col-span-4 space-y-6">
            <div className="bg-slate-950/45 p-6 rounded-2xl border border-white/5 backdrop-blur-md space-y-6 shadow-xl">
              <h2
                className={`text-sm font-bold font-mono tracking-wider border-b pb-2 ${
                  dungeonTheme ? "text-orange-400 border-orange-500/20" : "text-cyan-400 border-cyan-500/20"
                }`}
              >
                LAB CONTROL MODULE
              </h2>

              {/* Client Seed */}
              <div id="cfg-client-seed">
                <label className="block text-xs font-mono text-gray-400 mb-1">
                  CLIENT SEED (USER SOLVENT)
                </label>
                <input
                  type="text"
                  value={clientSeed}
                  onChange={(e) => setClientSeed(e.target.value)}
                  disabled={animating}
                  className="w-full bg-slate-900/60 border border-white/10 rounded px-3 py-2 text-sm font-mono text-gray-200 focus:border-cyan-500 focus:outline-none disabled:opacity-50"
                  placeholder="Enter custom client seed"
                />
              </div>

              {/* Bet Amount */}
              <div id="cfg-bet-cents">
                <label className="block text-xs font-mono text-gray-400 mb-1 flex justify-between">
                  <span>BET AMOUNT</span>
                  <span className="text-cyan-300">${(betCents / 100).toFixed(2)}</span>
                </label>
                <div className="grid grid-cols-4 gap-2">
                  <button
                    onClick={() => setBetCents(50)}
                    disabled={animating}
                    className={`text-xs py-1.5 font-mono rounded border ${
                      betCents === 50 ? "border-cyan-500 bg-cyan-950/30 text-white" : "border-white/5 hover:bg-white/5 text-gray-400"
                    } disabled:opacity-50`}
                  >
                    $0.50
                  </button>
                  <button
                    onClick={() => setBetCents(100)}
                    disabled={animating}
                    className={`text-xs py-1.5 font-mono rounded border ${
                      betCents === 100 ? "border-cyan-500 bg-cyan-950/30 text-white" : "border-white/5 hover:bg-white/5 text-gray-400"
                    } disabled:opacity-50`}
                  >
                    $1.00
                  </button>
                  <button
                    onClick={() => setBetCents(200)}
                    disabled={animating}
                    className={`text-xs py-1.5 font-mono rounded border ${
                      betCents === 200 ? "border-cyan-500 bg-cyan-950/30 text-white" : "border-white/5 hover:bg-white/5 text-gray-400"
                    } disabled:opacity-50`}
                  >
                    $2.00
                  </button>
                  <input
                    type="number"
                    value={betCents}
                    disabled={animating}
                    onChange={(e) => setBetCents(Math.max(1, parseInt(e.target.value) || 1))}
                    className="bg-slate-900 border border-white/10 rounded text-center text-xs font-mono text-gray-200 focus:border-cyan-500 focus:outline-none focus:outline-0"
                    placeholder="Cents"
                  />
                </div>
              </div>

              {/* Drop Column Slider */}
              <div id="cfg-drop-column">
                <label className="block text-xs font-mono text-gray-400 mb-1 flex justify-between">
                  <span>LAUNCH VECTOR (DROP COLUMN)</span>
                  <span className="text-purple-300">COL {dropColumn}</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={12}
                  disabled={animating}
                  value={dropColumn}
                  onChange={(e) => setDropColumn(parseInt(e.target.value, 10))}
                  className="w-full h-1 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-purple-500 focus:outline-none"
                />
                <div className="flex justify-between text-[10px] font-mono text-gray-500 mt-1">
                  <span>COL 0</span>
                  <span>CENTER (6)</span>
                  <span>COL 12</span>
                </div>
              </div>

              {/* Large Glowing Launcher Button */}
              {payoutAmount !== null ? (
                <button
                  onClick={playAgain}
                  id="btn-play-again"
                  className="w-full py-4 bg-gradient-to-r from-purple-500 to-indigo-600 hover:opacity-90 active:scale-98 text-white font-extrabold tracking-wider uppercase rounded-xl transition-all shadow-[0_0_20px_rgba(168,85,247,0.3)] font-mono"
                >
                  LOAD NEXT ROUND
                </button>
              ) : (
                <button
                  onClick={handleDrop}
                  id="btn-drop-ball"
                  disabled={animating || !roundId || isCommitLoading}
                  className={`w-full py-4 rounded-xl font-extrabold tracking-widest text-white transition-all uppercase font-mono select-none ${
                    animating || isCommitLoading
                      ? "bg-gray-800 text-gray-500 cursor-not-allowed border border-white/5"
                      : dungeonTheme
                      ? "bg-gradient-to-r from-orange-500 to-red-600 hover:shadow-[0_0_25px_rgba(249,115,22,0.45)] hover:scale-[1.01] active:scale-[0.99] border-t border-orange-400/40"
                      : "bg-gradient-to-r from-cyan-500 to-purple-600 hover:shadow-[0_0_25px_rgba(6,182,212,0.45)] hover:scale-[1.01] active:scale-[0.99] border-t border-cyan-400/40"
                  }`}
                >
                  {isCommitLoading ? "MUTATING SEED..." : animating ? "ANALYST DROPPING..." : "RELEASE SPHERE"}
                </button>
              )}

              {/* Outcome / Landing banner popup */}
              {payoutAmount !== null && binIndex !== null && (
                <div
                  id="round-outcome-banner"
                  className="p-4 rounded-xl border bg-gradient-to-b from-slate-900 to-slate-950 flex flex-col items-center justify-center border-white/10"
                >
                  <span className="text-[10px] text-gray-400 font-mono tracking-widest">OUTCOME payout</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-3xl font-extrabold text-green-400">${payoutAmount.toFixed(2)}</span>
                    <span className="text-xs font-mono text-gray-400">({getPayoutMultiplier(binIndex)}x)</span>
                  </div>
                  <p className="text-[10px] text-gray-500 mt-2 text-center leading-relaxed">
                    Arrived at <span className="text-purple-400 font-bold">Bin {binIndex}</span> symmetrically calibrated.
                  </p>
                </div>
              )}
            </div>

            {/* INTEGRITY / FAIRNESS PANEL */}
            <div className="bg-slate-950/45 p-6 rounded-2xl border border-white/5 backdrop-blur-md space-y-4 shadow-xl">
              <h2 className="text-xs font-bold text-gray-300 tracking-wider font-mono uppercase">
                ⚙️ Provable cryptographic fairness
              </h2>

              <div className="space-y-3 font-mono text-[11px] leading-relaxed">
                <div>
                  <span className="text-gray-400 block font-semibold">PRE-DROP COMMITMENT (SHA-256):</span>
                  <span className="text-cyan-400 break-all select-all font-mono" id="label-commit-hex">
                    {commitHex || "GENESIS_PENDING"}
                  </span>
                </div>

                <div>
                  <span className="text-gray-400 block font-semibold">SERVER SEED (SALT HEX):</span>
                  {serverSeed ? (
                    <span className="text-amber-400 break-all select-all font-mono" id="label-server-seed">
                      {serverSeed}
                    </span>
                  ) : (
                    <span className="text-gray-500 block italic bg-[#050508] p-1.5 rounded border border-white/5 p-1 animate-pulse">
                      🔐 UNREVEALED (Locked by Contract)
                    </span>
                  )}
                </div>

                <div className="flex justify-between border-t border-white/5 pt-2 text-[10px] text-gray-500">
                  <span>INTEGRITY ID: {roundId?.substring(0, 10)}...</span>
                  <span className="text-purple-300">NONCE: {nonce || "0"}</span>
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT PANEL: BOARD & PAYTABLE */}
          <div className="lg:col-span-8 flex flex-col items-center">
            
            {/* Golden ball active notifier */}
            {goldenBallActive && (
              <div
                id="golden-mode-banner"
                className="w-full bg-gradient-to-r from-amber-500/20 to-yellow-600/20 text-yellow-400 border border-yellow-500/40 py-2.5 px-4 mb-4 rounded-xl font-mono text-center text-xs tracking-wider uppercase font-bold animate-pulse flex items-center justify-center gap-2"
              >
                <span>🌟 GOLDEN SPHERE ACTIVATED 🌟</span>
                <span className="text-[10px] font-normal text-gray-400 italic">(3 consecutive center-6 landings)</span>
              </div>
            )}

            {/* Canvas wrapper */}
            <div className="bg-gradient-to-b from-slate-950/30 to-slate-950/45 border border-white/5 p-4 rounded-3xl relative shadow-[0_0_50px_rgba(0,0,0,0.5)]">
              <PlinkoBoard
                ref={boardRef}
                rows={12}
                path={path}
                binIndex={binIndex}
                onAnimationComplete={onAnimationComplete}
                muted={muted}
                debugGrid={debugGrid}
                tiltAngle={tiltAngle}
                goldenBallActive={goldenBallActive}
                dungeonTheme={dungeonTheme}
              />
            </div>

            {/* Colored Paytable Indicators */}
            <div className="w-full max-w-[620px] mt-6 bg-slate-950/20 border border-white/5 rounded-2xl p-4">
              <span className="text-[10px] text-gray-400 font-mono block uppercase text-center mb-3 tracking-widest font-semibold">
                PAYTABLE SPECTRUM MULTIPLIERS
              </span>
              <div className="grid gap-1 animate-fadeIn" style={{ gridTemplateColumns: "repeat(13, minmax(0, 1fr))" }}>
                {Object.entries(paytable).map(([bin, val]) => (
                  <div
                    key={bin}
                    id={`paytable-${bin}`}
                    className={`text-center py-2 text-[9px] font-bold rounded-lg font-mono flex flex-col justify-between items-center h-12 transition-all ${
                      binIndex === parseInt(bin, 10)
                        ? "bg-white border-2 border-amber-400 text-slate-950 scale-105 shadow-md"
                        : "bg-slate-900 border border-white/5 text-gray-300"
                    }`}
                  >
                    <span className="text-gray-500 text-[8px]">#{bin}</span>
                    <span>{val}x</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* RECENT ROUNDS TABLE */}
        <div className="mt-12 bg-slate-950/35 p-6 rounded-2xl border border-white/5 backdrop-blur-md shadow-lg">
          <h2 className="text-sm font-bold font-mono tracking-wider border-b border-white/5 pb-2 mb-4 text-cyan-400">
            RECENT DROPS HISTORY (GLOBAL FEED)
          </h2>

          <div className="overflow-x-auto">
            <table className="w-full text-left font-mono text-xs border-collapse">
              <thead>
                <tr className="text-gray-400 border-b border-white/5">
                  <th className="py-2">ROUND ID</th>
                  <th className="py-2">DROP COL</th>
                  <th className="py-2">LANDED BIN</th>
                  <th className="py-2">MULTIPLIER</th>
                  <th className="py-2">BET VALUE</th>
                  <th className="py-2">STATUS</th>
                  <th className="py-2">SERVER SEED (REVEALED)</th>
                </tr>
              </thead>
              <tbody>
                {recentRounds.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-gray-500">
                      No drops recorded in laboratory yet. Release a sphere to start!
                    </td>
                  </tr>
                ) : (
                  recentRounds.map((r, idx) => (
                    <tr key={idx} className="border-b border-white/5 hover:bg-white/5 transition-colors">
                      <td className="py-2.5 text-gray-400 pr-4">{r.id?.substring(0, 8)}...</td>
                      <td className="py-2.5 text-gray-300">{r.dropColumn}</td>
                      <td className="py-2.5 text-cyan-300 font-bold">{r.status !== "CREATED" ? r.binIndex : "-"}</td>
                      <td className="py-2.5 text-purple-300 font-bold">
                        {r.status !== "CREATED" ? `${r.payoutMultiplier}x` : "-"}
                      </td>
                      <td className="py-2.5 text-gray-300">${(r.betCents / 100).toFixed(2)}</td>
                      <td className="py-2.5">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            r.status === "REVEALED"
                              ? "bg-green-950/30 text-green-400 border border-green-500/20"
                              : "bg-amber-950/30 text-amber-400 border border-amber-500/20"
                          }`}
                        >
                          {r.status}
                        </span>
                      </td>
                      <td className="py-2.5 text-gray-500 max-w-xs truncate font-mono select-all hover:text-gray-300">
                        {r.serverSeed || "🔐 LOCK_STATE_SEED"}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
