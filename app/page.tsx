"use client";

import { useEffect, useRef, useState } from "react";

type Vec = { x: number; y: number };

type Rect = { x: number; y: number; w: number; h: number };

function rectsOverlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function resolveAABBCollision(mover: Rect, solid: Rect, prev: Rect): Vec {
  const overlapLeft = prev.x + prev.w - solid.x;
  const overlapRight = solid.x + solid.w - prev.x;
  const overlapTop = prev.y + prev.h - solid.y;
  const overlapBottom = solid.y + solid.h - prev.y;
  const xOverlap = Math.min(overlapLeft, overlapRight);
  const yOverlap = Math.min(overlapTop, overlapBottom);

  let dx = 0;
  let dy = 0;

  if (xOverlap < yOverlap) {
    if (overlapLeft < overlapRight) {
      dx = -xOverlap;
    } else {
      dx = xOverlap;
    }
  } else {
    if (overlapTop < overlapBottom) {
      dy = -yOverlap;
    } else {
      dy = yOverlap;
    }
  }

  return { x: dx, y: dy };
}

export default function Page() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [gameOver, setGameOver] = useState(false);
  const [won, setWon] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;

    let animationFrame = 0;
    const targetHeight = 480;
    const aspect = 16 / 9;

    function resize() {
      const maxWidth = Math.min(window.innerWidth - 32, 1200);
      const width = Math.floor(Math.min(maxWidth, targetHeight * aspect));
      const height = Math.floor(width / aspect);
      canvas.width = width;
      canvas.height = height;
    }

    resize();
    window.addEventListener("resize", resize);

    // WORLD
    const gravity = 1800; // px/s^2
    const moveAccel = 2200; // px/s^2
    const maxRunSpeed = 360; // px/s
    const jumpSpeed = 650; // px/s

    const levelWidth = 6000; // px
    const groundY = 380; // base ground top

    // SOLIDS: ground + platforms + pipes + blocks + flag base
    const solids: Rect[] = [];
    // ground segments
    for (let i = 0; i < levelWidth; i += 400) {
      solids.push({ x: i, y: groundY, w: 400, h: 200 });
    }
    // some platforms
    const addPlatform = (x: number, y: number, w: number) => solids.push({ x, y, w, h: 24 });
    addPlatform(400, 320, 160);
    addPlatform(650, 270, 120);
    addPlatform(900, 320, 160);
    addPlatform(1200, 280, 240);
    addPlatform(1550, 240, 200);
    addPlatform(1850, 210, 140);
    addPlatform(2100, 280, 180);
    addPlatform(2400, 240, 240);
    addPlatform(2700, 200, 200);
    addPlatform(3000, 260, 200);
    addPlatform(3300, 310, 300);
    addPlatform(3700, 260, 240);
    addPlatform(4000, 230, 180);
    addPlatform(4300, 280, 220);
    addPlatform(4600, 240, 220);

    // pipes
    solids.push({ x: 1400, y: groundY - 60, w: 60, h: 60 });
    solids.push({ x: 2200, y: groundY - 90, w: 80, h: 90 });

    // flag pole and castle zone
    const flagPole: Rect = { x: levelWidth - 140, y: groundY - 160, w: 12, h: 160 };
    solids.push({ x: flagPole.x - 10, y: groundY - 10, w: 32, h: 10 });

    // COINS
    const coins: Rect[] = [];
    const addCoinLine = (startX: number, y: number, count: number, gap = 36) => {
      for (let i = 0; i < count; i++) coins.push({ x: startX + i * gap, y, w: 18, h: 18 });
    };
    addCoinLine(460, 280, 4);
    addCoinLine(1220, 240, 6);
    addCoinLine(2100, 230, 5);
    addCoinLine(3300, 260, 6);
    addCoinLine(4200, 210, 4);

    // ENEMIES (goomba-like)
    type Enemy = Rect & { vx: number; minX: number; maxX: number; alive: boolean; squishTimer: number };
    const enemies: Enemy[] = [
      { x: 700, y: groundY - 24, w: 28, h: 24, vx: -60, minX: 640, maxX: 820, alive: true, squishTimer: 0 },
      { x: 1350, y: groundY - 24, w: 28, h: 24, vx: 80, minX: 1300, maxX: 1500, alive: true, squishTimer: 0 },
      { x: 2500, y: groundY - 24, w: 28, h: 24, vx: 70, minX: 2440, maxX: 2640, alive: true, squishTimer: 0 },
      { x: 3600, y: groundY - 24, w: 28, h: 24, vx: -75, minX: 3540, maxX: 3720, alive: true, squishTimer: 0 },
      { x: 4700, y: groundY - 24, w: 28, h: 24, vx: 90, minX: 4640, maxX: 4840, alive: true, squishTimer: 0 },
    ];

    // PLAYER
    const player: Rect & { vx: number; vy: number; onGround: boolean; facing: 1 | -1 } = {
      x: 60,
      y: groundY - 48,
      w: 26,
      h: 48,
      vx: 0,
      vy: 0,
      onGround: false,
      facing: 1,
    };

    let camX = 0; // camera left

    // INPUT
    const keys = new Set<string>();
    const down = (k: string) => keys.has(k);

    const onKeyDown = (e: KeyboardEvent) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " ", "Space"].includes(e.key)) e.preventDefault();
      keys.add(e.key);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keys.delete(e.key);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

    // UTILS
    function restart(hard = false) {
      player.x = hard ? 60 : Math.max(60, player.x - 80);
      player.y = groundY - 48;
      player.vx = 0;
      player.vy = 0;
      player.onGround = false;
      camX = Math.max(0, player.x - 200);
    }

    function killPlayer() {
      const remaining = lives - 1;
      setLives(remaining);
      if (remaining <= 0) {
        setGameOver(true);
      }
      restart();
    }

    // PHYSICS STEP
    let last = performance.now();
    const maxDt = 1 / 30; // clamp large frames

    function step(ts: number) {
      const now = ts;
      let dt = (now - last) / 1000;
      last = now;
      dt = Math.min(dt, maxDt);

      // controls
      const left = down("ArrowLeft") || down("a") || down("A");
      const right = down("ArrowRight") || down("d") || down("D");
      const jump = down("ArrowUp") || down("w") || down("W") || down(" ") || down("Space");

      // horizontal
      if (left) {
        player.vx -= moveAccel * dt;
        player.facing = -1;
      }
      if (right) {
        player.vx += moveAccel * dt;
        player.facing = 1;
      }

      // friction
      player.vx *= player.onGround ? 0.88 : 0.99;
      if (Math.abs(player.vx) < 5) player.vx = 0;
      player.vx = Math.max(-maxRunSpeed, Math.min(maxRunSpeed, player.vx));

      // jump
      if (jump && player.onGround) {
        player.vy = -jumpSpeed;
        player.onGround = false;
      }

      // gravity
      player.vy += gravity * dt;

      const prev: Rect = { x: player.x, y: player.y, w: player.w, h: player.h };
      player.x += player.vx * dt;
      player.y += player.vy * dt;

      // collisions with solids
      player.onGround = false;
      for (const s of solids) {
        if (rectsOverlap(player, s)) {
          const adj = resolveAABBCollision(player, s, prev);
          player.x += adj.x;
          player.y += adj.y;
          if (adj.y < 0) {
            // bumped head
            player.vy = Math.max(0, player.vy);
          } else if (adj.y > 0) {
            // landed
            player.vy = 0;
            player.onGround = true;
          }
          if (adj.x !== 0) {
            player.vx = 0;
          }
        }
      }

      // level bounds
      if (player.y > groundY + 400) killPlayer();
      player.x = Math.max(0, Math.min(levelWidth - player.w, player.x));

      // enemies
      for (const e of enemies) {
        if (!e.alive) {
          e.squishTimer -= dt;
          continue;
        }
        e.x += e.vx * dt;
        if (e.x < e.minX) {
          e.x = e.minX;
          e.vx = Math.abs(e.vx);
        }
        if (e.x + e.w > e.maxX) {
          e.x = e.maxX - e.w;
          e.vx = -Math.abs(e.vx);
        }
        // prevent enemies falling through terrain
        // simple vertical snap to ground/platform beneath
        const enemyFeet = { x: e.x, y: e.y + e.h, w: e.w, h: 2 };
        for (const s of solids) {
          if (rectsOverlap(enemyFeet, s)) {
            e.y = s.y - e.h;
            break;
          }
        }

        // player vs enemy
        if (rectsOverlap(player, e)) {
          const isStomp = prev.y + player.h <= e.y + 6 && player.vy > 0;
          if (isStomp) {
            e.alive = false;
            e.squishTimer = 0.5;
            setScore((s) => s + 100);
            player.vy = -jumpSpeed * 0.6; // bounce
          } else {
            killPlayer();
          }
        }
      }

      // coins
      for (let i = coins.length - 1; i >= 0; i--) {
        if (rectsOverlap(player, coins[i])) {
          coins.splice(i, 1);
          setScore((s) => s + 10);
        }
      }

      // goal
      if (rectsOverlap(player, flagPole)) {
        setWon(true);
      }

      // camera follows
      const marginLeft = 220;
      const marginRight = 260;
      if (player.x - camX < marginLeft) camX = Math.max(0, player.x - marginLeft);
      if (player.x - camX > canvas.width - marginRight) camX = Math.min(levelWidth - canvas.width, player.x - (canvas.width - marginRight));

      // RENDER
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // world to screen scale (we keep 1:1 by mapping world px to screen px relative to cam)

      // sky already via background, draw parallax clouds
      const cloudCount = 8;
      for (let i = 0; i < cloudCount; i++) {
        const cx = (i * 700 + (Date.now() * 0.01) % 700) - camX * 0.3;
        drawCloud(ctx, cx, 80 + (i % 3) * 30);
      }

      // ground and solids
      for (const s of solids) drawSolid(ctx, s, camX);

      // flag pole
      drawFlag(ctx, flagPole, camX, won);

      // coins
      for (const c of coins) drawCoin(ctx, c, camX);

      // enemies
      for (const e of enemies) drawEnemy(ctx, e, camX);

      // player
      drawPlayer(ctx, player, camX);

      // overlay win/lose
      if (gameOver) drawCenterText(ctx, canvas, "GAME OVER - Press R to Restart");
      if (won) drawCenterText(ctx, canvas, "YOU WIN! - Press R to Play Again");

      // R to restart
      if (down("r") || down("R")) {
        if (gameOver) setLives(3);
        setGameOver(false);
        setWon(false);
        setScore(0);
        restart(true);
      }

      animationFrame = requestAnimationFrame(step);
    }

    // drawing helpers
    function drawSolid(ctx: CanvasRenderingContext2D, r: Rect, camX: number) {
      const x = Math.floor(r.x - camX);
      const y = Math.floor(r.y);
      ctx.fillStyle = "#7c4a14";
      ctx.fillRect(x, y, r.w, r.h);
      ctx.fillStyle = "#3e260a";
      for (let i = 0; i < r.w; i += 16) {
        ctx.fillRect(x + i, y - 4, 12, 4);
      }
      // grass top
      ctx.fillStyle = "#2ecc71";
      ctx.fillRect(x, y - 6, r.w, 6);
    }

    function drawPlayer(ctx: CanvasRenderingContext2D, p: Rect & { facing: 1 | -1 }, camX: number) {
      const x = Math.floor(p.x - camX);
      const y = Math.floor(p.y);
      // body
      ctx.fillStyle = "#ff5733"; // shirt
      ctx.fillRect(x, y, p.w, p.h);
      // head
      ctx.fillStyle = "#f5cba7";
      ctx.fillRect(x + 4, y - 16, p.w - 8, 16);
      // hat
      ctx.fillStyle = "#c0392b";
      ctx.fillRect(x + (p.facing === 1 ? 2 : 0), y - 22, p.w - 4, 6);
      // boots
      ctx.fillStyle = "#5d4037";
      ctx.fillRect(x, y + p.h - 6, p.w, 6);
    }

    function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, camX: number) {
      const x = Math.floor(e.x - camX);
      const y = Math.floor(e.y);
      if (!e.alive) {
        ctx.fillStyle = "#8e44ad";
        ctx.fillRect(x, y + e.h - 10, e.w, 10);
        return;
      }
      ctx.fillStyle = "#8e44ad";
      ctx.fillRect(x, y, e.w, e.h);
      // eyes
      ctx.fillStyle = "#fff";
      ctx.fillRect(x + 6, y + 6, 6, 6);
      ctx.fillRect(x + e.w - 12, y + 6, 6, 6);
      ctx.fillStyle = "#000";
      ctx.fillRect(x + 8, y + 8, 2, 2);
      ctx.fillRect(x + e.w - 10, y + 8, 2, 2);
    }

    function drawCoin(ctx: CanvasRenderingContext2D, c: Rect, camX: number) {
      const x = Math.floor(c.x - camX + c.w / 2);
      const y = Math.floor(c.y + c.h / 2);
      const r = Math.min(c.w, c.h) / 2;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.closePath();
      ctx.fillStyle = "#ffcc00";
      ctx.fill();
      ctx.strokeStyle = "#a37800";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    function drawFlag(ctx: CanvasRenderingContext2D, pole: Rect, camX: number, lowered: boolean) {
      const x = Math.floor(pole.x - camX);
      const y = Math.floor(pole.y);
      ctx.fillStyle = "#dddddd";
      ctx.fillRect(x, y, pole.w, pole.h);
      // flag cloth
      ctx.fillStyle = lowered ? "#2ecc71" : "#e74c3c";
      const flagY = lowered ? y + pole.h - 28 : y + 12;
      ctx.fillRect(x + pole.w, flagY, 40, 20);
    }

    function drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number) {
      ctx.fillStyle = "rgba(255,255,255,0.9)";
      ctx.beginPath();
      ctx.ellipse(x, y, 40, 18, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 24, y + 6, 30, 14, 0, 0, Math.PI * 2);
      ctx.ellipse(x - 24, y + 6, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    function drawCenterText(ctx: CanvasRenderingContext2D, canvas: HTMLCanvasElement, text: string) {
      ctx.fillStyle = "rgba(0,0,0,0.35)";
      ctx.fillRect(0, canvas.height / 2 - 30, canvas.width, 60);
      ctx.fillStyle = "#fff";
      ctx.font = "bold 22px sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(text, canvas.width / 2, canvas.height / 2 + 8);
    }

    animationFrame = requestAnimationFrame(step);

    return () => {
      cancelAnimationFrame(animationFrame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, [lives, gameOver, won]);

  return (
    <div className="container">
      <div className="hud">
        <div>Score: {score}</div>
        <div>Lives: {lives}</div>
      </div>
      <div className="canvasWrap">
        <canvas ref={canvasRef} style={{ display: "block" }} />
        <div className="overlay" style={{ pointerEvents: "none" }}>
          <div className="legend">Arrows/WASD to move, Space to jump, R to restart</div>
        </div>
      </div>
      <div className="footer">No assets used. Pure Canvas. Ready for Vercel.</div>
    </div>
  );
}
