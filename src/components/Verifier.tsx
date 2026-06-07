import { useState } from "react";
import { makeCommit, makeCombinedSeed } from "../lib/hash";
import { runPlinkoEngine } from "../lib/engine";

interface VerifierProps {
  onBack: () => void;
}

export default function Verifier({ onBack }: VerifierProps) {
  const [serverSeed, setServerSeed] = useState("");
  const [clientSeed, setClientSeed] = useState("");
  const [nonce, setNonce] = useState("");
  const [dropColumn, setDropColumn] = useState(6);
  const [roundId, setRoundId] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Result state
  const [result, setResult] = useState<{
    commitHex: string;
    combinedSeed: string;
    pegMapHash: string;
    binIndex: number;
    match: boolean | null;
    path: Array<{ row: number; pos: number; dir: "L" | "R"; posAfter: number }>;
  } | null>(null);

  const loadTestVector = () => {
    // Official test vector values from spec
    setServerSeed("b2a5f3f32a4d9c6ee7a8c1d33456677890abcdeffedcba0987654321ffeeddcc");
    setClientSeed("candidate-hello");
    setNonce("42");
    setDropColumn(6);
    setRoundId("");
    setError(null);
    setResult(null);
  };

  const verifyRound = async () => {
    if (!serverSeed || !clientSeed || !nonce) {
      setError("Please fill out Server Seed, Client Seed, and Nonce.");
      return;
    }
    setError(null);
    setLoading(true);

    try {
      // 1. Call API Verification endpoint
      const queryParams = new URLSearchParams({
        serverSeed,
        clientSeed,
        nonce,
        dropColumn: dropColumn.toString(),
      });
      if (roundId.trim()) {
        queryParams.append("roundId", roundId.trim());
      }

      const res = await fetch(`/api/verify?${queryParams.toString()}`);
      
      // 2. Client Side recalculation (fully transparent, cryptographic verification)
      const calculatedCommitHex = makeCommit(serverSeed, nonce);
      const calculatedCombinedSeed = makeCombinedSeed(serverSeed, clientSeed, nonce);
      const calculatedResult = runPlinkoEngine(calculatedCombinedSeed, dropColumn, 12);

      if (!res.ok) {
        // Fall back to pure local verification if API fails or isn't running yet in server rebuild env
        setResult({
          commitHex: calculatedCommitHex,
          combinedSeed: calculatedCombinedSeed,
          pegMapHash: calculatedResult.pegMapHash,
          binIndex: calculatedResult.binIndex,
          match: null, // Match is null since server API didn't respond
          path: calculatedResult.path,
        });
        setLoading(false);
        return;
      }

      const apiData = await res.json();
      setResult({
        commitHex: apiData.commitHex,
        combinedSeed: apiData.combinedSeed,
        pegMapHash: apiData.pegMapHash,
        binIndex: apiData.binIndex,
        match: apiData.match,
        path: calculatedResult.path,
      });
    } catch (err: any) {
      console.error(err);
      // Fallback
      const calculatedCommitHex = makeCommit(serverSeed, nonce);
      const calculatedCombinedSeed = makeCombinedSeed(serverSeed, clientSeed, nonce);
      const calculatedResult = runPlinkoEngine(calculatedCombinedSeed, dropColumn, 12);
      
      setResult({
        commitHex: calculatedCommitHex,
        combinedSeed: calculatedCombinedSeed,
        pegMapHash: calculatedResult.pegMapHash,
        binIndex: calculatedResult.binIndex,
        match: null,
        path: calculatedResult.path,
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto px-4 py-8 text-gray-200" id="verifier-root">
      <div className="flex justify-between items-center mb-8 border-b border-purple-500/20 pb-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-cyan-400 to-purple-400 bg-clip-text text-transparent">
            PROVABLE FAIRNESS VERIFIER
          </h1>
          <p className="text-xs text-gray-400 font-mono mt-1">
            CRIPYOTGRAPHIC PROOF &middot; SHA-256 &middot; XORSHIFT32
          </p>
        </div>
        <button
          onClick={onBack}
          id="btn-back-to-game"
          className="px-4 py-2 border border-cyan-500/40 rounded bg-cyan-950/20 text-cyan-400 hover:bg-cyan-500/20 font-mono text-sm transition-all shadow-[0_0_15px_rgba(6,182,212,0.1)] hover:shadow-[0_0_20px_rgba(6,182,212,0.25)]"
        >
          &larr; BACK TO LAB
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8">
        {/* Left Side: Inputs */}
        <div className="md:col-span-5 space-y-6 bg-slate-950/40 p-6 rounded-xl border border-white/5 backdrop-blur-md">
          <h2 className="text-lg font-semibold text-cyan-300 border-b border-white/5 pb-2">
            Verification Inputs
          </h2>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-mono text-gray-400 mb-1">
                SERVER SEED (HEX)
              </label>
              <input
                type="text"
                id="input-v-server"
                value={serverSeed}
                onChange={(e) => setServerSeed(e.target.value)}
                placeholder="Unreleased or revealed server seed"
                className="w-full bg-slate-900 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-gray-400 mb-1">
                CLIENT SEED
              </label>
              <input
                type="text"
                id="input-v-client"
                value={clientSeed}
                onChange={(e) => setClientSeed(e.target.value)}
                placeholder="User seed input"
                className="w-full bg-slate-900 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-gray-400 mb-1">
                NONCE
              </label>
              <input
                type="text"
                id="input-v-nonce"
                value={nonce}
                onChange={(e) => setNonce(e.target.value)}
                placeholder="Internal unique index (e.g. 42)"
                className="w-full bg-slate-900 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-gray-400 mb-1">
                DROP COLUMN (0-12)
              </label>
              <input
                type="number"
                id="input-v-col"
                min={0}
                max={12}
                value={dropColumn}
                onChange={(e) => setDropColumn(Math.max(0, Math.min(12, parseInt(e.target.value, 10) || 0)))}
                className="w-full bg-slate-900 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-mono text-gray-400 mb-1">
                ROUND ID (OPTIONAL)
              </label>
              <input
                type="text"
                id="input-v-id"
                value={roundId}
                onChange={(e) => setRoundId(e.target.value)}
                placeholder="To check against DB records"
                className="w-full bg-slate-900 border border-white/10 rounded px-3 py-2 text-sm font-mono focus:border-cyan-500 focus:outline-none"
              />
            </div>
          </div>

          {error && <p className="text-red-400 text-sm font-mono bg-red-950/20 border border-red-500/20 p-2 rounded">{error}</p>}

          <div className="flex gap-3 pt-2">
            <button
              onClick={verifyRound}
              id="btn-verify-calc"
              disabled={loading}
              className="flex-1 px-4 py-3 bg-gradient-to-r from-cyan-500 to-purple-600 font-bold tracking-wider rounded text-white text-sm hover:opacity-90 active:scale-98 transition-all shadow-[0_0_15px_rgba(168,85,247,0.2)] disabled:opacity-50"
            >
              {loading ? "VERIFYING..." : "VERIFY"}
            </button>
            <button
              onClick={loadTestVector}
              id="btn-load-test-vector"
              className="px-3 py-3 border border-white/10 text-gray-300 hover:border-cyan-500/40 hover:text-cyan-400 rounded text-xs font-mono transition-colors"
            >
              TEST VECTOR
            </button>
          </div>
        </div>

        {/* Right Side: Verification Outcomes */}
        <div className="md:col-span-7 space-y-6">
          <div className="bg-slate-950/40 p-6 rounded-xl border border-white/5 backdrop-blur-md h-full flex flex-col justify-between">
            <div>
              <h2 className="text-lg font-semibold text-purple-300 border-b border-white/5 pb-2 mb-4">
                Recalculated Cryptographic Signatures
              </h2>

              {!result ? (
                <div className="py-12 text-center text-gray-500 font-mono text-sm leading-relaxed">
                  Enter inputs manually or load the <span className="text-purple-400 font-semibold">Test Vector</span> to simulate mathematical determinism verified instantly on-the-spot.
                </div>
              ) : (
                <div className="space-y-4">
                  {result.match !== null && (
                    <div
                      className={`p-3 rounded-lg border font-mono text-sm mb-4 flex items-center justify-between ${
                        result.match
                          ? "bg-green-950/20 border-green-500/30 text-green-400 font-bold"
                          : "bg-red-950/20 border-red-500/30 text-red-400 font-bold"
                      }`}
                      id="verifier-match-banner"
                    >
                      <span>DATABASE INTEGRITY CHECK:</span>
                      <span>{result.match ? "✅ PROVABLY MATCHED" : "❌ DISCREPANCY DETECTED"}</span>
                    </div>
                  )}

                  <div className="bg-slate-950 p-4 rounded-lg space-y-3 font-mono text-xs border border-white/5">
                    <div>
                      <span className="text-gray-400 block mb-1">COMMITMENT HASH (sha256(serverSeed:nonce)):</span>
                      <span className="text-cyan-300 break-all">{result.commitHex}</span>
                    </div>

                    <div>
                      <span className="text-gray-400 block mb-1">COMBINED SEED (sha256(serverSeed:clientSeed:nonce)):</span>
                      <span className="text-purple-300 break-all">{result.combinedSeed}</span>
                    </div>

                    <div>
                      <span className="text-gray-400 block mb-1">PEG MAP HASH:</span>
                      <span className="text-amber-400 break-all">{result.pegMapHash}</span>
                    </div>

                    <div className="flex justify-between items-center pt-2 border-t border-white/5">
                      <span className="text-gray-400">CALCULATED OUTCOME BIN INDEX:</span>
                      <span className="text-xl font-bold bg-white/10 px-3 py-1 rounded text-white font-mono">
                        {result.binIndex}
                      </span>
                    </div>
                  </div>

                  <div className="mt-6">
                    <h3 className="text-sm font-semibold text-gray-300 mb-2 font-mono">
                      TEXT PATH REPLAY (RNG DRIVEN):
                    </h3>
                    <div className="bg-slate-900 border border-white/5 p-4 rounded-lg font-mono text-[11px] text-gray-300 max-h-40 overflow-y-auto space-y-1">
                      {result.path.map((item, index) => (
                        <div key={index} className="flex justify-between hover:bg-white/5 px-2 py-0.5 rounded">
                          <span className="text-gray-500">Row {item.row.toString().padStart(2, "0")}:</span>
                          <span>Peg {item.pos} &rarr; Dir <strong className={item.dir === "L" ? "text-cyan-400" : "text-purple-400"}>{item.dir}</strong> &rarr; Peg {item.posAfter}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="mt-6 pt-4 border-t border-white/5 text-xs text-gray-500 font-mono flex items-center justify-between">
              <span>ALGORITHM: xorshift32 + SHA-256</span>
              <span className="text-purple-500/80">LAB CONTROL v1.1</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
