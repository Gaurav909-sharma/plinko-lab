import { useEffect, useRef, useState, useImperativeHandle, forwardRef } from "react";
import { playPegTick, playLandingArpeggio, playEdgeWinFanfare } from "./SoundManager";

interface PathStep {
  row: number;
  pos: number;
  dir: "L" | "R";
  posAfter: number;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface Sparkle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
}

interface PegPulse {
  row: number;
  p: number;
  scale: number;
}

interface PlinkoBoardProps {
  rows?: number;
  path: PathStep[];
  binIndex: number | null;
  onAnimationComplete: () => void;
  muted: boolean;
  debugGrid: boolean;
  tiltAngle: number;
  goldenBallActive: boolean;
  dungeonTheme: boolean;
}

export interface PlinkoBoardRef {
  dropBall: () => void;
}

export const PlinkoBoard = forwardRef<PlinkoBoardRef, PlinkoBoardProps>(
  (
    {
      rows = 12,
      path,
      binIndex,
      onAnimationComplete,
      muted,
      debugGrid,
      tiltAngle,
      goldenBallActive,
      dungeonTheme,
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const containerRef = useRef<HTMLDivElement | null>(null);

    // Board Constants
    const baseWidth = 600;
    const baseHeight = 650;
    const pegRadius = 4;
    const ballRadius = 7;
    const startY = 70;
    const spacingY = 38;
    const spacingX = 38;

    // Simulation/Animation state
    const [isAnimating, setIsAnimating] = useState(false);
    const animationFrameRef = useRef<number | null>(null);

    // Tracking objects for animation loops
    const ballPosRef = useRef<{ x: number; y: number } | null>(null);
    const ballTrailRef = useRef<Array<{ x: number; y: number; alpha: number }>>([]);
    const sparksRef = useRef<Sparkle[]>([]);
    const confettiRef = useRef<Confetti[]>([]);
    const pegPulsesRef = useRef<PegPulse[]>([]);
    const activeBinRef = useRef<number | null>(null);
    const binPulseRef = useRef<number>(1);

    // Precise segment interpolation control
    const currentSegmentRef = useRef<number>(0);
    const segmentDurationRef = useRef<number>(14); // lower is faster. 14 frames per peg bounce is smooth and feels natural
    const segmentTimeRef = useRef<number>(0);

    // Expose drop control to parent
    useImperativeHandle(ref, () => ({
      dropBall() {
        if (isAnimating) return;
        
        // Reset simulation variables
        currentSegmentRef.current = 0;
        segmentTimeRef.current = 0;
        ballPosRef.current = null;
        ballTrailRef.current = [];
        sparksRef.current = [];
        confettiRef.current = [];
        pegPulsesRef.current = [];
        activeBinRef.current = null;
        binPulseRef.current = 1;

        setIsAnimating(true);
      },
    }));

    // Bins configurations
    const binCount = rows + 1; // 13 bins for 12 rows
    const binY = startY + rows * spacingY + 20;
    const binHeight = 35;
    const binWidth = spacingX;

    // Calculate peg position helper
    const getPegCoordinates = (r: number, p: number) => {
      const rowWidth = r * spacingX;
      const startX = baseWidth / 2 - rowWidth / 2;
      const x = startX + p * spacingX;
      const y = startY + r * spacingY;
      return { x, y };
    };

    // Calculate bin position helper
    const getBinCoordinates = (b: number) => {
      const binsWidth = (binCount - 1) * spacingX;
      const startX = baseWidth / 2 - binsWidth / 2;
      const x = startX + b * spacingX;
      const y = binY + binHeight / 2;
      return { x, y };
    };

    // Main Canvas Render Loop
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      // Ensure crisp high-DPI rendering details
      const dpr = window.devicePixelRatio || 1;
      canvas.width = baseWidth * dpr;
      canvas.height = baseHeight * dpr;
      ctx.scale(dpr, dpr);

      let lastTime = performance.now();

      const loop = (time: number) => {
        const delta = time - lastTime;
        lastTime = time;

        // Clear view area
        ctx.clearRect(0, 0, baseWidth, baseHeight);

        // Apply theme styles
        if (dungeonTheme) {
          // Dungeon earthy brown slate bg
          ctx.fillStyle = "#1e140d";
          ctx.fillRect(0, 0, baseWidth, baseHeight);
          // Dark vignetting
          const grad = ctx.createRadialGradient(baseWidth/2, baseHeight/2, 100, baseWidth/2, baseHeight/2, 450);
          grad.addColorStop(0, "rgba(20, 10, 5, 0)");
          grad.addColorStop(1, "rgba(0, 0, 0, 0.85)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, baseWidth, baseHeight);
        } else {
          // Standard dark futuristic navy bg
          ctx.fillStyle = "#07070c";
          ctx.fillRect(0, 0, baseWidth, baseHeight);
          // Subtle circular background grid glow
          const grad = ctx.createRadialGradient(baseWidth/2, baseHeight/2, 80, baseWidth/2, baseHeight/2, 400);
          grad.addColorStop(0, "rgba(30, 27, 75, 0.2)");
          grad.addColorStop(1, "rgba(3, 3, 5, 0)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, baseWidth, baseHeight);
        }

        // --- UPDATE SIMULATION IF ANIMATING ---
        if (isAnimating && path && path.length > 0) {
          segmentTimeRef.current += 1;
          const progress = segmentTimeRef.current / segmentDurationRef.current;

          // Determine starting and ending positions for current segment
          let pA = { x: baseWidth / 2, y: 15 }; // initial drop center top
          let pB = getPegCoordinates(0, 0); // row 0 peg 0

          const idx = currentSegmentRef.current;

          if (idx > 0 && idx <= path.length) {
            // Animating between peg transitions
            const stepA = path[idx - 1];
            pA = getPegCoordinates(stepA.row, stepA.posAfter);
            if (idx < path.length) {
              const stepB = path[idx];
              pB = getPegCoordinates(stepB.row, stepB.posAfter);
            } else if (idx === path.length && binIndex !== null) {
              // Final landing transition from peg 11 to bin
              pB = getBinCoordinates(binIndex);
            }
          }

          // Interpolation calculation (Hermite Curve with parabolic gravity bounce overlay)
          const px = pA.x + (pB.x - pA.x) * progress;
          // Add parabolic arc bounce to make falling look beautiful and physical
          const arc = Math.sin(progress * Math.PI) * 11;
          const py = pA.y + (pB.y - pA.y) * progress - arc;

          ballPosRef.current = { x: px, y: py };

          // Build sparkle trails for Golden Ball
          if (goldenBallActive) {
            if (Math.random() < 0.4) {
              sparksRef.current.push({
                x: px + (Math.random() - 0.5) * 6,
                y: py + (Math.random() - 0.5) * 6,
                vx: (Math.random() - 0.5) * 1.5,
                vy: (Math.random() * -1.2) - 0.5,
                color: "rgba(251, 191, 36, 0.9)", // Gold golden stars
                size: Math.random() * 2.5 + 1.2,
                life: 1.0,
              });
            }
          }

          // segment progression check
          if (segmentTimeRef.current >= segmentDurationRef.current) {
            segmentTimeRef.current = 0;
            currentSegmentRef.current += 1;

            // Trigger peg tick collision sound and effects!
            if (currentSegmentRef.current <= path.length) {
              const step = path[currentSegmentRef.current - 1];
              const collisionPeg = getPegCoordinates(step.row, step.posAfter);
              
              // Spark particles
              for (let s = 0; s < 5; s++) {
                sparksRef.current.push({
                  x: collisionPeg.x,
                  y: collisionPeg.y,
                  vx: (Math.random() - 0.5) * 4,
                  vy: (Math.random() - 0.8) * 4,
                  color: dungeonTheme ? "rgba(249, 115, 22, 0.8)" : "rgba(6, 182, 212, 0.85)", // Orange flame for dungeon, Cyan for standard
                  size: Math.random() * 3 + 1.5,
                  life: 1.0,
                });
              }

              // Pulse effect on collision peg
              pegPulsesRef.current.push({
                row: step.row,
                p: step.posAfter,
                scale: 2.2,
              });

              playPegTick(muted);
            }

            // Finished falling! Landing event triggered!
            if (currentSegmentRef.current > path.length) {
              setIsAnimating(false);
              ballPosRef.current = null;
              currentSegmentRef.current = 0; // Prevent duplicate frame executions before React state updates
              if (binIndex !== null) {
                activeBinRef.current = binIndex;
                binPulseRef.current = 2.0;

                // CONFETTI BURST CELEBRATION!
                const binLoc = getBinCoordinates(binIndex);
                const colors = ["#f59e0b", "#10b981", "#3b82f6", "#ec4899", "#8b5cf6", "#ef4444", "#eab308"];
                const count = (binIndex === 0 || binIndex === 12) ? 60 : 35; // bigger burst for jackpot bins!

                for (let c = 0; c < count; c++) {
                  confettiRef.current.push({
                    x: binLoc.x,
                    y: binLoc.y - 10,
                    vx: (Math.random() - 0.5) * 8,
                    vy: (Math.random() * -6) - 3,
                    color: colors[Math.floor(Math.random() * colors.length)],
                    size: Math.random() * 4 + 3,
                    life: 1.0,
                  });
                }

                // Play appropriate winning theme
                if (binIndex === 0 || binIndex === 12) {
                  playEdgeWinFanfare(muted);
                } else {
                  playLandingArpeggio(muted);
                }
              }
              onAnimationComplete();
            }
          }
        }

        // --- UPDATE PARTICLES LIFE AND VELOCITIES ---
        // 1. Sparks
        sparksRef.current.forEach((s) => {
          s.x += s.vx;
          s.y += s.vy;
          s.vy += 0.12; // slow gravity drop
          s.life -= 0.045; // custom swift decay
        });
        sparksRef.current = sparksRef.current.filter((s) => s.life > 0);

        // 2. Confetti
        confettiRef.current.forEach((c) => {
          c.x += c.vx;
          c.y += c.vy;
          c.vy += 0.16; // gravity
          c.life -= 0.015; // slow fading layout
        });
        confettiRef.current = confettiRef.current.filter((c) => c.life > 0);

        // 3. Peg Pulses
        pegPulsesRef.current.forEach((p) => {
          p.scale -= 0.15;
        });
        pegPulsesRef.current = pegPulsesRef.current.filter((p) => p.scale > 1.0);

        // 4. Bin Pulses
        if (activeBinRef.current !== null) {
          binPulseRef.current -= 0.05;
          if (binPulseRef.current <= 1.0) {
            binPulseRef.current = 1.0;
            activeBinRef.current = null;
          }
        }

        // --- DRAW ELEMENTS ON SCREEN ---
        
        // A. Draw Bins Multipliers at Bottom
        const colorsByDistance = [
          "#ef4444", // bin 0 (red)
          "#f97316", // bin 1
          "#f59e0b", // bin 2
          "#eab308", // bin 3
          "#84cc16", // bin 4
          "#10b981", // bin 5
          "#4b5563", // bin 6 (gray)
          "#10b981", // bin 7
          "#84cc16", // bin 8
          "#eab308", // bin 9
          "#f59e0b", // bin 10
          "#f97316", // bin 11
          "#ef4444", // bin 12 (red)
        ];

        const multipliersText = ["16", "9.0", "4.0", "2.0", "1.5", "1.2", "1.0", "1.2", "1.5", "2.0", "4.0", "9.0", "16"];

        for (let b = 0; b < binCount; b++) {
          const loc = getBinCoordinates(b);
          const isWinner = activeBinRef.current === b;
          const currentScale = isWinner ? binPulseRef.current : 1.0;

          // Draw Bin cell
          ctx.save();
          ctx.translate(loc.x, loc.y);
          ctx.scale(currentScale, currentScale);

          // Outer Box Border
          ctx.lineWidth = isWinner ? 2.5 : 1.0;
          ctx.strokeStyle = isWinner ? "#fbbf24" : "rgba(255,255,255,0.15)";
          
          // Background layout
          ctx.fillStyle = colorsByDistance[b] + (isWinner ? "35" : "15");
          
          // Custom rounded rect paths
          ctx.beginPath();
          ctx.roundRect(
            -binWidth / 2 + 2,
            -binHeight / 2,
            binWidth - 4,
            binHeight,
            5
          );
          ctx.fill();
          ctx.stroke();

          // Text label
          ctx.fillStyle = isWinner ? "#ffffff" : "rgba(255,255,255,0.85)";
          ctx.font = "bold 9px monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          // Append 'x' multipliers
          ctx.fillText(multipliersText[b] + "x", 0, 0);

          ctx.restore();
        }

        // B. Draw Peg Triangle
        for (let r = 0; r < rows; r++) {
          for (let p = 0; p <= r; p++) {
            const peg = getPegCoordinates(r, p);
            
            // Check active pulse scale
            const pulse = pegPulsesRef.current.find((pu) => pu.row === r && pu.p === p);
            const rPeg = pegRadius * (pulse ? pulse.scale : 1.0);

            ctx.beginPath();
            ctx.arc(peg.x, peg.y, rPeg, 0, Math.PI * 2);

            if (dungeonTheme) {
              // Bronze torches glow styling
              ctx.shadowColor = "rgba(249, 115, 22, 0.4)";
              ctx.shadowBlur = pulse ? 12 : 3;
              ctx.fillStyle = pulse ? "#f97316" : "#b45309";
            } else {
              // Cyan glowing future nodes
              ctx.shadowColor = "rgba(6, 182, 212, 0.4)";
              ctx.shadowBlur = pulse ? 15 : 4;
              ctx.fillStyle = pulse ? "#ffffff" : "rgba(6, 182, 212, 0.8)";
            }

            ctx.fill();
            ctx.shadowBlur = 0; // reset shadow effects
          }
        }

        // C. Draw Particles (Sparks & Confetti)
        // 1. Sparks
        sparksRef.current.forEach((s) => {
          ctx.beginPath();
          ctx.arc(s.x, s.y, s.size, 0, Math.PI * 2);
          ctx.fillStyle = s.color;
          ctx.globalAlpha = s.life;
          ctx.fill();
          ctx.globalAlpha = 1.0;
        });

        // 2. Confetti
        confettiRef.current.forEach((c) => {
          ctx.save();
          ctx.translate(c.x, c.y);
          ctx.rotate(c.life * Math.PI * 4); // spin effect
          ctx.fillStyle = c.color;
          ctx.globalAlpha = c.life;
          ctx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size);
          ctx.restore();
          ctx.globalAlpha = 1.0;
        });

        // D. Draw Ball falling
        if (isAnimating && ballPosRef.current) {
          const { x, y } = ballPosRef.current;

          // Draw neon drop shadow/glow
          ctx.save();
          ctx.beginPath();
          ctx.arc(x, y, ballRadius, 0, Math.PI * 2);

          if (goldenBallActive) {
            ctx.shadowColor = "rgba(251, 191, 36, 0.8)";
            ctx.shadowBlur = 18;
            ctx.fillStyle = "#facc15"; // shimmering bright golden
          } else if (dungeonTheme) {
            ctx.shadowColor = "rgba(239, 68, 68, 0.8)";
            ctx.shadowBlur = 12;
            ctx.fillStyle = "#ef4444"; // fire red
          } else {
            ctx.shadowColor = "rgba(168, 85, 247, 0.8)";
            ctx.shadowBlur = 15;
            ctx.fillStyle = "#c084fc"; // rich magenta/purple neon
          }
          ctx.fill();
          ctx.restore();
        }

        // E. Draw Debug Grid coords and bias markers
        if (debugGrid) {
          ctx.fillStyle = "rgba(236, 72, 153, 0.85)"; // bright pink for debug
          ctx.font = "7px sans-serif";
          ctx.textAlign = "center";

          for (let r = 0; r < rows; r++) {
            for (let p = 0; p <= r; p++) {
              const peg = getPegCoordinates(r, p);
              ctx.fillText(`r${r}p${p}`, peg.x, peg.y - 8);
            }
          }

          // Render bottom bin index numbers for verify checks
          for (let b = 0; b < binCount; b++) {
            const loc = getBinCoordinates(b);
            ctx.fillStyle = "#fb7185";
            ctx.font = "bold 8px monospace";
            ctx.fillText(`Idx:${b}`, loc.x, loc.y - 20);
          }
        }

        // Request next frame
        animationFrameRef.current = requestAnimationFrame(loop);
      };

      animationFrameRef.current = requestAnimationFrame(loop);

      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };
    }, [isAnimating, path, binIndex, muted, debugGrid, goldenBallActive, dungeonTheme, rows]);

    return (
      <div
        ref={containerRef}
        id="canvas-container"
        className="relative w-full overflow-hidden flex items-center justify-center transition-all duration-300 rounded-2xl"
        style={{
          transform: `rotate(${tiltAngle}deg)`,
          filter: tiltAngle !== 0 ? "sepia(0.3) contrast(1.1) brightness(1.1) saturate(1.2)" : "none",
        }}
      >
        <canvas
          ref={canvasRef}
          id="plinko-board-canvas"
          className="max-w-full aspect-[600/650] block h-[650px] md:h-[650px] xs:h-[480px] select-none"
          style={{ width: `${baseWidth}px` }}
        />

        {/* TILT Screen Banner Overlay */}
        {tiltAngle !== 0 && (
          <div
            id="tilt-overlay"
            className="absolute inset-0 bg-red-950/20 border-2 border-red-500/50 pointer-events-none flex flex-col justify-center items-center backdrop-blur-xs select-none uppercase font-mono animate-pulse"
          >
            <div className="bg-red-950 text-red-500 text-3xl font-extrabold tracking-widest px-6 py-2 border border-red-500 border-dashed rounded shadow-lg text-center animate-bounce">
              TILT DETECTED!
            </div>
            <p className="text-[10px] text-red-400 mt-2">Peg offset angle adjusted randomly</p>
          </div>
        )}

        {/* CRT Scanline aesthetics overlays for Tilt modes */}
        {tiltAngle !== 0 && (
          <div className="absolute inset-0 pointer-events-none bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0)_60%,rgba(0,0,0,0.4)_100%)] opacity-80" />
        )}
      </div>
    );
  }
);

PlinkoBoard.displayName = "PlinkoBoard";
