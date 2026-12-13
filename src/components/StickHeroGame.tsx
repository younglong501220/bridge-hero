import { gamePause } from '../pauseControl';
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Volume2, VolumeX, RotateCcw, Award, Sparkles, HelpCircle } from 'lucide-react';
import { GameState, Platform, Stick, Hero, FloatingText } from '../types';
import { sound } from '../utils/sound';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  alpha: number;
  life: number;
}

export const StickHeroGame: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [gameState, setGameState] = useState<GameState>('START');
  const [currentScore, setCurrentScore] = useState<number>(0);
  const [highScore, setHighScore] = useState<number>(() => {
    try {
      return parseInt(localStorage.getItem('stick_hero_hs') || '0', 10) || 0;
    } catch {
      return 0;
    }
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);

  // Game internal state references for the animation loop
  const stateRef = useRef<GameState>('START');
  const scoreRef = useRef<number>(0);
  const highScoreRef = useRef<number>(highScore);
  const perfectNoticeRef = useRef<boolean>(false);

  const platformsRef = useRef<Platform[]>([]);
  const stickRef = useRef<Stick>({ x: 0, y: 0, length: 0, rotation: 0 });
  const heroRef = useRef<Hero>({ x: 0, y: 0, walkTarget: 0 });
  const sceneOffsetRef = useRef<number>(0);
  const targetOffsetRef = useRef<number>(0);
  const isHoldingRef = useRef<boolean>(false);
  const lastTimeRef = useRef<number>(0);
  const animationFrameIdRef = useRef<number | null>(null);

  // Particles & Floating text
  const particlesRef = useRef<Particle[]>([]);
  const floatingTextsRef = useRef<FloatingText[]>([]);
  const nextTextIdRef = useRef<number>(1);
  const walkStepTimeRef = useRef<number>(0);

  // Virtual game dimensions
  const CANVAS_WIDTH = 375;
  const CANVAS_HEIGHT = 667;
  const GROUND_Y = CANVAS_HEIGHT * 0.75;
  const HERO_WIDTH = 18;
  const HERO_HEIGHT = 28;
  const STICK_GROWTH_SPEED = 280; // px/s
  const HERO_SPEED = 240; // px/s
  const RED_DOT_WIDTH = 8;

  // Sound grow throttle
  const lastGrowSoundTimeRef = useRef<number>(0);

  const spawnNextPlatform = useCallback(() => {
    const plats = platformsRef.current;
    const lastPlatform = plats[plats.length - 1];
    const minGap = 40;
    const maxGap = 160;
    const minWidth = 30;
    const maxWidth = 75;

    const gap = minGap + Math.random() * (maxGap - minGap);
    const width = minWidth + Math.random() * (maxWidth - minWidth);

    plats.push({
      x: lastPlatform.x + lastPlatform.w + gap,
      w: width,
    });
  }, []);

  const resetGame = useCallback(() => {
    scoreRef.current = 0;
    setCurrentScore(0);
    perfectNoticeRef.current = false;
    sceneOffsetRef.current = 0;
    targetOffsetRef.current = 0;
    isHoldingRef.current = false;
    particlesRef.current = [];
    floatingTextsRef.current = [];

    platformsRef.current = [
      { x: 40, w: 80 },
      { x: 180 + Math.random() * 80, w: 40 + Math.random() * 50 },
    ];

    stickRef.current = {
      x: platformsRef.current[0].x + platformsRef.current[0].w,
      y: GROUND_Y,
      length: 0,
      rotation: 0, // 0 is vertical, Math.PI / 2 is horizontal
    };

    heroRef.current = {
      x: platformsRef.current[0].x + platformsRef.current[0].w - HERO_WIDTH - 6,
      y: GROUND_Y - HERO_HEIGHT,
      walkTarget: 0,
    };

    stateRef.current = 'WAITING';
    setGameState('WAITING');
  }, [GROUND_Y, HERO_HEIGHT, HERO_WIDTH]);

  const addParticles = (x: number, y: number, count: number, colorScheme: string[] = ['#e74c3c', '#ff7675', '#ffeaa7', '#ffffff']) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 40 + Math.random() * 160;
      particlesRef.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        color: colorScheme[Math.floor(Math.random() * colorScheme.length)],
        size: 3 + Math.random() * 4,
        alpha: 1,
        life: 0.6 + Math.random() * 0.4,
      });
    }
  };

  const addFloatingText = (x: number, y: number, text: string, color: string = '#e74c3c') => {
    floatingTextsRef.current.push({
      id: nextTextIdRef.current++,
      x,
      y,
      text,
      color,
      opacity: 1,
      scale: 1.4,
    });
  };

  const handleInputStart = useCallback(() => {
    sound.init();
    const currentState = stateRef.current;
    if (currentState === 'START' || currentState === 'GAMEOVER') {
      resetGame();
      return;
    }
    if (currentState === 'WAITING') {
      stateRef.current = 'GROWING';
      setGameState('GROWING');
      isHoldingRef.current = true;
      lastGrowSoundTimeRef.current = 0;
    }
  }, [resetGame]);

  const handleInputEnd = useCallback(() => {
    if (stateRef.current === 'GROWING' && isHoldingRef.current) {
      isHoldingRef.current = false;
      stateRef.current = 'ROTATING';
      setGameState('ROTATING');
    }
  }, []);

  const toggleMute = () => {
    const muted = sound.toggleMute();
    setIsMuted(muted);
    if (!muted) sound.click();
  };

  const restartCurrentGame = () => {
    sound.click();
    resetGame();
  };

  // Keyboard & Touch events
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        handleInputStart();
      } else if (e.code === 'KeyR' || e.key === 'r') {
        restartCurrentGame();
      } else if (e.code === 'KeyM' || e.key === 'm') {
        toggleMute();
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        handleInputEnd();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [handleInputStart, handleInputEnd]);

  // Main game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    resetGame();
    stateRef.current = 'START';
    setGameState('START');

    const update = (dt: number) => {
      const currentState = stateRef.current;

      // Update Particles
      for (let i = particlesRef.current.length - 1; i >= 0; i--) {
        const p = particlesRef.current[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 300 * dt; // Gravity on particles
        p.life -= dt;
        p.alpha = Math.max(0, p.life / 0.8);
        if (p.life <= 0) {
          particlesRef.current.splice(i, 1);
        }
      }

      // Update Floating Texts
      for (let i = floatingTextsRef.current.length - 1; i >= 0; i--) {
        const ft = floatingTextsRef.current[i];
        ft.y -= 45 * dt;
        ft.scale = Math.max(1, ft.scale - 0.8 * dt);
        ft.opacity -= 0.9 * dt;
        if (ft.opacity <= 0) {
          floatingTextsRef.current.splice(i, 1);
        }
      }

      if (currentState === 'GROWING') {
        stickRef.current.length += STICK_GROWTH_SPEED * dt;
        const now = performance.now();
        if (now - lastGrowSoundTimeRef.current > 75) {
          sound.grow();
          lastGrowSoundTimeRef.current = now;
        }
      } else if (currentState === 'ROTATING') {
        stickRef.current.rotation += Math.PI * 2 * dt;
        if (stickRef.current.rotation >= Math.PI / 2) {
          stickRef.current.rotation = Math.PI / 2;
          sound.fallStick();

          // Calculate where the stick end lands
          const stickEnd = stickRef.current.x + stickRef.current.length;
          const targetP = platformsRef.current[1];
          const pStart = targetP.x;
          const pEnd = targetP.x + targetP.w;
          const center = pStart + targetP.w / 2;

          if (stickEnd >= pStart && stickEnd <= pEnd) {
            // Success! Walk to the edge of the second platform
            stateRef.current = 'WALKING';
            setGameState('WALKING');
            heroRef.current.walkTarget = pEnd - HERO_WIDTH - 6;

            // Check if center red dot is hit (within RED_DOT_WIDTH / 2 + 2)
            if (Math.abs(stickEnd - center) <= RED_DOT_WIDTH / 2 + 2.5) {
              scoreRef.current += 2;
              setCurrentScore(scoreRef.current);
              perfectNoticeRef.current = true;
              sound.perfect();
              addFloatingText(stickEnd, GROUND_Y - 20, '+2 PERFECT!', '#ff4757');
              addParticles(stickEnd, GROUND_Y, 24);
            } else {
              scoreRef.current += 1;
              setCurrentScore(scoreRef.current);
              perfectNoticeRef.current = false;
              addFloatingText(stickEnd, GROUND_Y - 20, '+1', '#2ed573');
              addParticles(stickEnd, GROUND_Y, 8, ['#ffffff', '#2ed573']);
            }

            if (scoreRef.current > highScoreRef.current) {
              highScoreRef.current = scoreRef.current;
              setHighScore(scoreRef.current);
              try {
                localStorage.setItem('stick_hero_hs', scoreRef.current.toString());
              } catch {
                // Ignore storage errors
              }
            }
          } else {
            // Missed! Walk to the tip of stick then fall down
            stateRef.current = 'WALKING';
            setGameState('WALKING');
            heroRef.current.walkTarget = stickEnd;
            perfectNoticeRef.current = false;
          }
        }
      } else if (currentState === 'WALKING') {
        heroRef.current.x += HERO_SPEED * dt;
        walkStepTimeRef.current += dt * 15;

        if (heroRef.current.x >= heroRef.current.walkTarget) {
          heroRef.current.x = heroRef.current.walkTarget;

          const stickEnd = stickRef.current.x + stickRef.current.length;
          const targetP = platformsRef.current[1];

          // Check if successfully on target platform
          if (stickEnd < targetP.x || stickEnd > targetP.x + targetP.w) {
            stateRef.current = 'FALLING';
            setGameState('FALLING');
            sound.fallHero();
          } else {
            // Move camera to prepare for next platform
            stateRef.current = 'SCROLLING';
            setGameState('SCROLLING');
            targetOffsetRef.current = platformsRef.current[1].x - 40;
          }
        }
      } else if (currentState === 'FALLING') {
        heroRef.current.y += 620 * dt;
        stickRef.current.rotation += Math.PI * dt; // Stick flips down as well
        if (heroRef.current.y > CANVAS_HEIGHT + 50) {
          stateRef.current = 'GAMEOVER';
          setGameState('GAMEOVER');
        }
      } else if (currentState === 'SCROLLING') {
        const diff = targetOffsetRef.current - sceneOffsetRef.current;
        const scrollSpeed = 440 * dt;
        if (diff > scrollSpeed) {
          sceneOffsetRef.current += scrollSpeed;
        } else {
          sceneOffsetRef.current = targetOffsetRef.current;

          // Remove old platform, spawn next one
          platformsRef.current.shift();
          spawnNextPlatform();

          // Reset stick on the new standing platform
          stickRef.current.x = platformsRef.current[0].x + platformsRef.current[0].w;
          stickRef.current.y = GROUND_Y;
          stickRef.current.length = 0;
          stickRef.current.rotation = 0;

          stateRef.current = 'WAITING';
          setGameState('WAITING');
        }
      }
    };

    const drawHero = (x: number, y: number) => {
      ctx.save();
      ctx.translate(x, y);

      const isWalking = stateRef.current === 'WALKING';
      const legBob = isWalking ? Math.sin(walkStepTimeRef.current) * 2 : 0;

      // Drop shadow underneath hero
      if (stateRef.current !== 'FALLING') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.beginPath();
        ctx.ellipse(HERO_WIDTH / 2, HERO_HEIGHT + 1, 8, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main ninja body
      ctx.fillStyle = '#1e272e';
      ctx.beginPath();
      ctx.roundRect(0, legBob, HERO_WIDTH, HERO_HEIGHT, [3, 3, 2, 2]);
      ctx.fill();

      // Belt / Sash
      ctx.fillStyle = '#eb2f06';
      ctx.fillRect(0, 16 + legBob, HERO_WIDTH, 3);

      // Red headband
      ctx.fillStyle = '#e74c3c';
      ctx.fillRect(0, 5 + legBob, HERO_WIDTH, 5);

      // Fluttering headband tails behind head
      const wave = Math.sin(Date.now() / 120) * 3;
      ctx.beginPath();
      ctx.moveTo(0, 6 + legBob);
      ctx.lineTo(-7, 7 + wave + legBob);
      ctx.lineTo(-5, 10 + wave + legBob);
      ctx.lineTo(0, 9 + legBob);
      ctx.closePath();
      ctx.fill();

      // Ninja eye mask cut
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(HERO_WIDTH - 6, 9 + legBob, 4, 3);
      // Pupil looking forward
      ctx.fillStyle = '#2c3e50';
      ctx.fillRect(HERO_WIDTH - 4, 9.5 + legBob, 2, 2);

      ctx.restore();
    };

    const drawBackground = () => {
      // Elegant sky gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, CANVAS_HEIGHT);
      skyGrad.addColorStop(0, '#74b9ff');
      skyGrad.addColorStop(0.45, '#dfe6e9');
      skyGrad.addColorStop(0.75, '#fab1a0');
      skyGrad.addColorStop(1, '#e17055');
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      // Distant mountains / pagodas silhouette with parallax
      const offset = sceneOffsetRef.current;

      // Far mountain layer
      ctx.fillStyle = 'rgba(116, 125, 140, 0.25)';
      ctx.beginPath();
      ctx.moveTo(-50, GROUND_Y);
      const farMountainPeriod = 180;
      for (let mx = -50; mx <= CANVAS_WIDTH + 50; mx += 20) {
        const my = GROUND_Y - 90 - Math.sin((mx + offset * 0.15) / farMountainPeriod * Math.PI) * 45;
        ctx.lineTo(mx, my);
      }
      ctx.lineTo(CANVAS_WIDTH + 50, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Closer hill layer
      ctx.fillStyle = 'rgba(87, 96, 111, 0.35)';
      ctx.beginPath();
      ctx.moveTo(-50, GROUND_Y);
      for (let mx = -50; mx <= CANVAS_WIDTH + 50; mx += 25) {
        const my = GROUND_Y - 50 - Math.cos((mx + offset * 0.35) / 120 * Math.PI) * 30;
        ctx.lineTo(mx, my);
      }
      ctx.lineTo(CANVAS_WIDTH + 50, GROUND_Y);
      ctx.closePath();
      ctx.fill();

      // Subtle warm sun / moon in top corner
      ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
      ctx.beginPath();
      ctx.arc(CANVAS_WIDTH - 70, 80, 26, 0, Math.PI * 2);
      ctx.fill();
    };

    const drawPlatformsAndStick = () => {
      const offset = sceneOffsetRef.current;
      ctx.save();
      ctx.translate(-offset, 0);

      // 1. Draw Platforms
      platformsRef.current.forEach((p, index) => {
        // Platform block
        const platGrad = ctx.createLinearGradient(p.x, GROUND_Y, p.x + p.w, GROUND_Y);
        platGrad.addColorStop(0, '#1e272e');
        platGrad.addColorStop(0.5, '#2f3542');
        platGrad.addColorStop(1, '#1e272e');

        ctx.fillStyle = platGrad;
        ctx.fillRect(p.x, GROUND_Y, p.w, CANVAS_HEIGHT - GROUND_Y);

        // Platform top border highlight
        ctx.fillStyle = '#57606f';
        ctx.fillRect(p.x, GROUND_Y, p.w, 2);

        // Platform subtle brick groove lines
        ctx.strokeStyle = '#151a1e';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gy = GROUND_Y + 24; gy < CANVAS_HEIGHT; gy += 24) {
          ctx.moveTo(p.x, gy);
          ctx.lineTo(p.x + p.w, gy);
        }
        ctx.stroke();

        // Center Red Dot (Target bonus) for the next landing platform (index === 1)
        if (index === 1) {
          const rx = p.x + (p.w - RED_DOT_WIDTH) / 2;

          // Subtle pulse glow
          const pulse = (Math.sin(Date.now() / 200) + 1) * 0.5;
          ctx.fillStyle = `rgba(255, 71, 87, ${0.4 + pulse * 0.4})`;
          ctx.fillRect(rx - 2, GROUND_Y, RED_DOT_WIDTH + 4, 5);

          // Center solid red dot
          ctx.fillStyle = '#ff4757';
          ctx.fillRect(rx, GROUND_Y, RED_DOT_WIDTH, 4);

          // Top pin highlight
          ctx.fillStyle = '#ff6b81';
          ctx.fillRect(rx + 2, GROUND_Y, RED_DOT_WIDTH - 4, 1.5);
        }
      });

      // 2. Draw Stick
      const stick = stickRef.current;
      if (stick.length > 0) {
        ctx.save();
        ctx.translate(stick.x, stick.y);
        ctx.rotate(stick.rotation);

        // Stick drop shadow / outline
        ctx.fillStyle = 'rgba(0, 0, 0, 0.2)';
        ctx.fillRect(-1.5, -stick.length, 5, stick.length);

        // Main stick body
        ctx.fillStyle = '#2f3542';
        ctx.fillRect(-2, -stick.length, 3.5, stick.length);

        // Stick tip highlight
        ctx.fillStyle = '#e74c3c';
        ctx.fillRect(-2, -stick.length, 3.5, Math.min(stick.length, 4));

        ctx.restore();
      }

      // 3. Draw Hero
      drawHero(heroRef.current.x, heroRef.current.y);

      // 4. Draw Particles in world coords
      particlesRef.current.forEach((p) => {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1.0;
      });

      // 5. Draw Floating texts in world coords
      floatingTextsRef.current.forEach((ft) => {
        ctx.save();
        ctx.translate(ft.x, ft.y);
        ctx.scale(ft.scale, ft.scale);
        ctx.font = '900 18px "Fredoka", "Noto Sans TC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = ft.color;
        ctx.globalAlpha = ft.opacity;
        ctx.shadowColor = 'rgba(0, 0, 0, 0.4)';
        ctx.shadowBlur = 4;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      });

      ctx.restore();
    };

    const drawUI = () => {
      const currentState = stateRef.current;

      // In-game score display
      if (currentState !== 'START' && currentState !== 'GAMEOVER') {
        // Score Badge
        ctx.save();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.beginPath();
        ctx.roundRect(CANVAS_WIDTH / 2 - 45, 45, 90, 48, 12);
        ctx.fill();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.15)';
        ctx.shadowBlur = 8;
        ctx.shadowOffsetY = 2;

        ctx.fillStyle = '#2f3542';
        ctx.font = 'bold 32px "Fredoka", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(scoreRef.current.toString(), CANVAS_WIDTH / 2, 69);
        ctx.restore();

        // Perfect notification banner
        if (perfectNoticeRef.current && (currentState === 'SCROLLING' || currentState === 'WALKING')) {
          ctx.save();
          ctx.font = 'bold 16px "Noto Sans TC", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#ff4757';
          ctx.shadowColor = 'rgba(255, 255, 255, 0.8)';
          ctx.shadowBlur = 4;
          ctx.fillText('✨ PERFECT +2! ✨', CANVAS_WIDTH / 2, 110);
          ctx.restore();
        }
      }

      // Overlay screens (START / GAMEOVER)
      if (currentState === 'START') {
        drawOverlay(
          'BRIDGE HERO',
          '搭橋英雄',
          ['按住螢幕 / 空白鍵使棍子變長', '放開以搭橋讓忍者通行', '落在紅心可獲 PERFECT +2 分'],
          '點擊螢幕 或 按空白鍵開始'
        );
      } else if (currentState === 'GAMEOVER') {
        drawOverlay(
          'GAME OVER',
          '挑戰失敗！',
          [`本次得分: ${scoreRef.current}`, `歷史最高: ${highScoreRef.current}`],
          '點擊螢幕 或 按空白鍵重新挑戰'
        );
      }
    };

    const drawOverlay = (title: string, subtitle: string, descLines: string[], actionText: string) => {
      // Backdrop fade
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);

      ctx.save();
      ctx.textAlign = 'center';

      // Card container
      const cardW = 310;
      const cardH = 340;
      const cardX = (CANVAS_WIDTH - cardW) / 2;
      const cardY = (CANVAS_HEIGHT - cardH) / 2 - 10;

      ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cardX, cardY, cardW, cardH, 20);
      ctx.fill();
      ctx.stroke();

      // Title
      ctx.font = '900 32px "Fredoka", "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(title, CANVAS_WIDTH / 2, cardY + 52);

      // Subtitle
      ctx.font = 'bold 16px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#ff6b81';
      ctx.fillText(subtitle, CANVAS_WIDTH / 2, cardY + 84);

      // Divider line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.beginPath();
      ctx.moveTo(cardX + 24, cardY + 104);
      ctx.lineTo(cardX + cardW - 24, cardY + 104);
      ctx.stroke();

      // Description lines
      ctx.font = '500 14px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#cbd5e1';
      descLines.forEach((line, i) => {
        ctx.fillText(line, CANVAS_WIDTH / 2, cardY + 140 + i * 28);
      });

      // Interactive Action Button Pill
      const btnW = 240;
      const btnH = 46;
      const btnX = (CANVAS_WIDTH - btnW) / 2;
      const btnY = cardY + cardH - 64;

      const pulse = (Math.sin(Date.now() / 250) + 1) * 0.5;
      ctx.fillStyle = `rgb(${Math.round(231 + pulse * 20)}, 76, 60)`;
      ctx.beginPath();
      ctx.roundRect(btnX, btnY, btnW, btnH, 23);
      ctx.fill();

      ctx.font = 'bold 16px "Noto Sans TC", sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(actionText, CANVAS_WIDTH / 2, btnY + 28);

      ctx.restore();
    };

    const render = () => {
      ctx.clearRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
      drawBackground();
      drawPlatformsAndStick();
      drawUI();
    };

    const gameLoop = (timestamp: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = timestamp;
      const dt = Math.min((timestamp - lastTimeRef.current) / 1000, 0.1);
      lastTimeRef.current = timestamp;

      // 暫停中只畫面、不更新
      if (!gamePause.isPaused()) update(dt);
      render();

      animationFrameIdRef.current = requestAnimationFrame(gameLoop);
    };

    animationFrameIdRef.current = requestAnimationFrame(gameLoop);

    return () => {
      if (animationFrameIdRef.current) {
        cancelAnimationFrame(animationFrameIdRef.current);
      }
    };
  }, [spawnNextPlatform, resetGame, CANVAS_WIDTH, CANVAS_HEIGHT, GROUND_Y, HERO_WIDTH, HERO_HEIGHT, RED_DOT_WIDTH]);

  // 暫停鈕（遊戲進行中才出現）、P／Esc、切換分頁自動暫停
  useEffect(
    () =>
      gamePause.mount({
        container: containerRef.current,
        top: 56, // 放在右上角「紅點」徽章下方
        canPause: () => stateRef.current !== 'START' && stateRef.current !== 'GAMEOVER',
      }),
    [],
  );

  return (
    <div className="relative flex flex-col items-center justify-center w-full max-w-md mx-auto select-none">
      {/* Top Header Bar */}
      <div className="w-full flex items-center justify-between px-3 py-2.5 mb-2 bg-slate-800/80 backdrop-blur-md rounded-xl border border-slate-700/60 shadow-lg text-sm">
        <div className="flex items-center gap-2">
          <span className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></span>
          <h1 className="font-bold text-slate-100 text-base tracking-wide">Bridge Hero</h1>
          <span className="text-xs px-2 py-0.5 rounded-full bg-slate-700 text-slate-300 font-medium">
            搭橋英雄
          </span>
        </div>

        <div className="flex items-center gap-2">
          {/* Audio toggle */}
          <button
            type="button"
            id="btn-toggle-sound"
            onClick={toggleMute}
            className={`p-2 rounded-lg transition-colors border ${
              isMuted
                ? 'bg-slate-700 text-slate-400 border-slate-600'
                : 'bg-emerald-600/20 text-emerald-400 border-emerald-500/40 hover:bg-emerald-600/30'
            }`}
            title={isMuted ? '開啟音效 (M)' : '靜音 (M)'}
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Quick restart */}
          <button
            type="button"
            id="btn-restart"
            onClick={restartCurrentGame}
            className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition-colors"
            title="重新開始 (R)"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          {/* Help instructions */}
          <button
            type="button"
            id="btn-help"
            onClick={() => setShowHelpModal(true)}
            className="p-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 transition-colors"
            title="玩法說明"
          >
            <HelpCircle className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Canvas Arcade Container */}
      <div
        ref={containerRef}
        id="game-canvas-container"
        className="relative overflow-hidden rounded-2xl border-4 border-slate-800 shadow-2xl bg-black cursor-pointer touch-none"
        style={{
          width: '100%',
          maxWidth: '375px',
          aspectRatio: '375 / 667',
        }}
        onMouseDown={handleInputStart}
        onMouseUp={handleInputEnd}
        onTouchStart={(e) => {
          e.preventDefault();
          handleInputStart();
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          handleInputEnd();
        }}
      >
        <canvas
          ref={canvasRef}
          id="gameCanvas"
          width={CANVAS_WIDTH}
          height={CANVAS_HEIGHT}
          className="w-full h-full block"
        />

        {/* Floating Top In-Game Bar */}
        <div className="absolute top-3 left-3 right-3 flex justify-between items-center pointer-events-none text-xs">
          <div className="flex items-center gap-1.5 bg-slate-900/60 backdrop-blur-sm text-slate-200 px-3 py-1.5 rounded-full border border-slate-700/50 shadow-sm">
            <Award className="w-3.5 h-3.5 text-amber-400" />
            <span>最高紀錄:</span>
            <span className="font-bold text-amber-300 text-sm">{highScore}</span>
          </div>

          <div className="flex items-center gap-1 bg-slate-900/60 backdrop-blur-sm text-slate-200 px-2.5 py-1.5 rounded-full border border-slate-700/50">
            <Sparkles className="w-3.5 h-3.5 text-red-400" />
            <span>紅點 +2</span>
          </div>
        </div>

        {/* Holding Visual Indicator */}
        {gameState === 'GROWING' && (
          <div className="absolute bottom-6 left-1/2 -translate-x-1/2 pointer-events-none bg-red-600/90 text-white font-bold text-xs tracking-wider px-4 py-1.5 rounded-full shadow-lg animate-pulse uppercase">
            生長中... 放開以搭建橋樑
          </div>
        )}
      </div>

      {/* Bottom Controls & Key Guide */}
      <div className="w-full flex items-center justify-between text-xs text-slate-400 px-3 py-2 mt-2 bg-slate-800/60 rounded-xl border border-slate-700/40">
        <div className="flex items-center gap-1">
          <span className="px-1.5 py-0.5 rounded bg-slate-700 font-mono text-slate-300 font-semibold">空白鍵</span>
          <span>或</span>
          <span className="px-1.5 py-0.5 rounded bg-slate-700 font-mono text-slate-300 font-semibold">滑鼠長按</span>
          <span>使棍子生長</span>
        </div>
        <div className="font-medium text-slate-300">
          目前得分: <span className="text-emerald-400 font-bold text-sm">{currentScore}</span>
        </div>
      </div>

      {/* Instructions Modal */}
      {showHelpModal && (
        <div
          id="help-modal"
          className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4 backdrop-blur-sm"
          onClick={() => setShowHelpModal(false)}
        >
          <div
            className="bg-slate-800 border border-slate-700 rounded-2xl max-w-sm w-full p-6 text-slate-200 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-700 pb-3">
              <h3 className="font-bold text-lg text-white flex items-center gap-2">
                <span className="text-red-500">🥢</span> 遊戲玩法指南
              </h3>
              <button
                type="button"
                onClick={() => setShowHelpModal(false)}
                className="text-slate-400 hover:text-white text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-sm leading-relaxed">
              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-700/50">
                <p className="font-semibold text-amber-400 mb-1">1. 按住生長棍子</p>
                <p className="text-slate-300">按住螢幕、滑鼠左鍵或空白鍵，棍子會持續向上生長。</p>
              </div>

              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-700/50">
                <p className="font-semibold text-emerald-400 mb-1">2. 放開搭橋過關</p>
                <p className="text-slate-300">放開後棍子倒下形成橋樑，忍者英雄會邁步前進。</p>
              </div>

              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-700/50">
                <p className="font-semibold text-red-400 mb-1">3. 中心紅點判定 (Perfect!)</p>
                <p className="text-slate-300">
                  棍子末端若剛好命中平台中央的<strong className="text-red-400">紅色標記</strong>，直接獲得 <strong className="text-white">PERFECT! +2 分</strong> 並伴隨清脆金屬鈴聲！
                </p>
              </div>

              <div className="p-3 bg-slate-900/60 rounded-xl border border-slate-700/50">
                <p className="font-semibold text-rose-400 mb-1">4. 墜入深淵</p>
                <p className="text-slate-300">若棍子太短（搆不到平台）或太長（超越平台），忍者會墜入深谷！</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowHelpModal(false)}
              className="w-full py-2.5 bg-red-600 hover:bg-red-500 font-bold text-white rounded-xl shadow-lg transition-all text-center"
            >
              我知道了，開始遊玩
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
