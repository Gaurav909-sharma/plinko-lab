# 🔵 Plinko Lab &middot; Provably Fair Simulator

An offline-first, high-fidelity full-stack Plinko simulation laboratory designed for cryptographic honesty and physical determinism. Powered by standard Node.js crypto, a custom-built xorshift32 Pseudo-Random Number Generator, and optimized HTML5 Canvas renderers.

---

## 🚀 Key Features

- **Provable Fairness Core**: Integrates a SHA-256 seed commitment framework to prevent system-side outcome influence.
- **Custom PRNG Engine**: Built-in 32-bit `xorshift32` implementation ensuring predictable results based solely on seed state.
- **Responsive Dynamic Canvas**: Symmetrical triangular peg layout with gorgeous collision spark effects and confetti celebrations.
- **Synthesized Audio Node**: Direct Web Audio API synthesis generating tactile sound ticks and arpeggiators without heavy audio assets.
- **Fairness Verifier Panel**: Built-in instant recalculator verifying that every bounce is mathematically deterministic.

---

## 📐 Mathematical Fairness Specification

Plinko Lab accomplishes provable fairness by generating a series of pseudo-random decisions linked directly to three inputs (Server Seed, Client Seed, and Nonce):

1. **Server Seed Commitment**: The server pre-generates a secret random 32-byte `serverSeed` and commits to it by publishing its SHA-256 hash (`commitHex`):
   $$\text{commitHex} = \text{SHA256}(\text{serverSeed} : \text{nonce})$$
2. **User Input State (Client Seed)**: The user provides their own client seed (representing entropy/solvent) and a starting drop column (Launch Vector).
3. **Combined Seed State**: On release, the combined seed is derived cryptographically:
   $$\text{combinedSeed} = \text{SHA256}(\text{serverSeed} : \text{clientSeed} : \text{nonce})$$
4. **xorshift32 PRNG Execution**: The first 4 bytes of `combinedSeed` are parsed as a big-endian uint32 to seed our custom generator.
5. **Calibrated Peg Physics**: For row index $r$ (from 0 to 11) matching peg index $p$, a baseline left-bias is randomized:
   $$\text{bias} = 0.5 + (\text{rand}() - 0.5) \cdot 0.2$$
   Then, the launcher alignment adjustments ($\text{adj}$) are added to nudge outcomes symmetrically based on launch vector offset:
   $$\text{adj} = (\text{dropColumn} - \lfloor\text{rows}/2\rfloor) \cdot 0.01$$
   $$\text{bias}' = \text{clamp}(\text{bias} + \text{adj}, 0, 1)$$
   The path step makes a left bounce if a subsequent $\text{rand}()$ call is less than $\text{bias}'$; otherwise it drops to the right!

---

## 🧪 Test Vectors Reference

The determinism of the algorithms is fully tested. Given the template parameters:
* **Server Seed**: `b2a5f3f32a4d9c6ee7a8c1d33456677890abcdeffedcba0987654321ffeeddcc`
* **Client Seed**: `candidate-hello`
* **Nonce**: `42`
* **Drop Column**: `6`

Executing computations leads to the following exact outputs:
* **Commitment**: `bb9acdc67f3f18f3345236a01f0e5072596657a9005c7d8a22cff061451a6b34`
* **Combined Seed**: `e1dddf77de27d395ea2be2ed49aa2a59bd6bf12ee8d350c16c008abd406c07e0`
* **PRNG 5 Values**: `~[0.1106166649, 0.7625129214, 0.0439292176, 0.4578678815, 0.3438999297]`
* **Final Landing Bin**: `6` (Middle safe bin)

---

## 🛠️ Local Setup and Execution

### Prerequisites
- Node.js (v18+)
- npm or pnpm

### Setup Commands
1. **Clone and Install**:
   ```bash
   npm install
   ```
2. **Perform Database Configuration**:
   ```bash
   npx prisma db push
   ```
3. **Execute Unit Tests Suite**:
   ```bash
   npx vitest run
   ```
4. **Boot Development Environment**:
   ```bash
   npm run dev
   ```

---

## 📂 System Architecture Blueprint

```text
/
├── prisma/
│   └── schema.prisma      # Local SQLite Round persistence
├── src/
│   ├── components/
│   │   ├── PlinkoBoard.tsx # High-DPI HTML5 canvas animator
│   │   ├── SoundManager.tsx # Synths & Audio Nodes
│   │   └── Verifier.tsx    # Instantly accessible proof checker
│   ├── lib/
│   │   ├── db.ts          # Singleton Prisma client instance
│   │   ├── engine.ts      # Math physical simulator
│   │   ├── hash.ts        # Hashing & cryptographies
│   │   └── paytable.ts    # Bins spectrum multipliers
│   ├── App.tsx            # Controllers & primary view selectors
│   └── main.tsx           # Entry layout bootstrap
├── tests/                 # Full unit verification specs
├── server.ts              # Express custom server routes
└── package.json           # Scripts & modules dependency declarations
```

---

## 💡 AI Usage, Time log, and Links
- **AI Assist**: Built autonomously using Google DeepMind Gemini-assisted Antigravity developer agents.
- **Time Log**: ~1.5 Hours from initial scaffolding to fully verified production builds.
- **Production URL**: [Live Demo Link placeholder]
- **Developer API Endpoint**: `/api/rounds`
