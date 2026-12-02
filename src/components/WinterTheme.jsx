import React, { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'dz_winter_theme';
const FLAKES = 70;
const SLEIGH_EVERY_MS = 75000;
const SLEIGH_FLIGHT_MS = 16000;

const inSeason = () => {
    const now = new Date();
    const month = now.getMonth();
    return month === 11 || (month === 0 && now.getDate() <= 14);
};

const readEnabled = () => {
    try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved === 'on') return true;
        if (saved === 'off') return false;
    } catch {
        // localStorage может быть недоступен — работаем по сезону
    }
    return inSeason();
};

const prefersReducedMotion = () =>
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const Snow = () => {
    const canvasRef = useRef(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        let width = 0;
        let height = 0;
        let frame = 0;
        let flakes = [];

        const spawn = (anywhere) => ({
            x: Math.random() * width,
            y: anywhere ? Math.random() * height : -10,
            r: 1 + Math.random() * 2.6,
            speed: 0.4 + Math.random() * 0.9,
            drift: Math.random() * Math.PI * 2,
        });
        const resize = () => {
            width = canvas.width = window.innerWidth;
            height = canvas.height = window.innerHeight;
        };
        const draw = () => {
            ctx.clearRect(0, 0, width, height);
            ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
            ctx.shadowColor = 'rgba(120, 160, 220, 0.8)';
            ctx.shadowBlur = 3;
            flakes.forEach((flake, index) => {
                flake.y += flake.speed;
                flake.drift += 0.012;
                flake.x += Math.sin(flake.drift) * 0.5;
                if (flake.y > height + 10) flakes[index] = spawn(false);
                ctx.beginPath();
                ctx.arc(flake.x, flake.y, flake.r, 0, Math.PI * 2);
                ctx.fill();
            });
            frame = window.requestAnimationFrame(draw);
        };
        const onVisibility = () => {
            window.cancelAnimationFrame(frame);
            if (!document.hidden) frame = window.requestAnimationFrame(draw);
        };

        resize();
        flakes = Array.from({ length: FLAKES }, () => spawn(true));
        frame = window.requestAnimationFrame(draw);
        window.addEventListener('resize', resize);
        document.addEventListener('visibilitychange', onVisibility);
        return () => {
            window.cancelAnimationFrame(frame);
            window.removeEventListener('resize', resize);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, []);

    return <canvas ref={canvasRef} className="winter-snow" aria-hidden="true" />;
};


const TIERS = [
    { top: 40, bottom: 100, half: 36 },
    { top: 72, bottom: 140, half: 54 },
    { top: 112, bottom: 184, half: 72 },
    { top: 156, bottom: 234, half: 90 },
    { top: 206, bottom: 290, half: 108 },
    { top: 262, bottom: 346, half: 124 },
];
const TREE_CENTER = 130;
const LIGHTS = ['#ff5a5f', '#ffd23f', '#3fa7ff', '#ff9f1c'];

// Простая детерминированная «случайность»: ёлка выглядит одинаково при каждой отрисовке.
const pseudo = (index) => {
    const value = Math.sin(index * 127.1 + 311.7) * 43758.5453;
    return value - Math.floor(value);
};

function boughs({ top, bottom, half }, left) {
    const teeth = 7;
    const step = (2 * half) / teeth;
    const height = bottom - top;
    const count = left ? Math.floor(teeth / 2) : teeth;
    let d = `M${TREE_CENTER} ${top} C${TREE_CENTER - half * 0.35} ${top + height * 0.35} `
        + `${TREE_CENTER - half * 0.8} ${top + height * 0.7} ${TREE_CENTER - half} ${bottom} `;
    let x = TREE_CENTER - half;
    for (let i = 0; i < count; i += 1) {
        d += `Q${x + step / 2} ${bottom + 14 + (i % 2) * 4} ${x + step} ${bottom} `;
        x += step;
    }
    d += left
        ? `L${TREE_CENTER} ${bottom - 6}Z`
        : `C${TREE_CENTER + half * 0.8} ${top + height * 0.7} ${TREE_CENTER + half * 0.35} ${top + height * 0.35} ${TREE_CENTER} ${top}Z`;
    return d;
}

function WinterTree() {
    const star = Array.from({ length: 10 }, (_, i) => {
        const radius = i % 2 === 0 ? 15 : 6.5;
        return `${(TREE_CENTER + radius * Math.sin((i * Math.PI) / 5)).toFixed(1)},${(30 - radius * Math.cos((i * Math.PI) / 5)).toFixed(1)}`;
    }).join(' ');
    return (
        <svg className="winter-tree" viewBox="0 0 260 380" aria-hidden="true">
            <rect x="116" y="340" width="28" height="34" fill="#6b4423" />
            <rect x="116" y="340" width="9" height="34" fill="#7f5230" />
            {[...TIERS].reverse().map((tier, tierIndex) => {
                const index = TIERS.length - 1 - tierIndex;
                const width = tier.half * 2;
                return (
                    <g key={tier.top}>
                        <path d={boughs(tier, false)} fill="#0f4a2c" />
                        <path d={boughs(tier, true)} fill="#17663c" />
                        {Array.from({ length: 5 }, (_, k) => {
                            const seed = index * 10 + k;
                            const y = tier.top + (tier.bottom - tier.top) * (0.3 + 0.6 * pseudo(seed));
                            const reach = tier.half * ((y - tier.top) / (tier.bottom - tier.top));
                            const x = TREE_CENTER + (pseudo(seed + 50) - 0.5) * reach * 1.6;
                            const dir = pseudo(seed + 90) > 0.5 ? 1 : -1;
                            return <path key={k} d={`M${x.toFixed(0)} ${y.toFixed(0)} l${dir * 14} 10`}
                                stroke="#3b9a62" strokeWidth="2" strokeLinecap="round" opacity="0.6" fill="none" />;
                        })}
                        <path d={`M${TREE_CENTER - width * 0.3} ${tier.top + (tier.bottom - tier.top) * 0.6}
                            q${width * 0.1} -6 ${width * 0.28} -2 q${width * 0.14} 4 ${width * 0.2} -1`}
                        stroke="#f2f7ff" strokeWidth="4" strokeLinecap="round" fill="none" />
                    </g>
                );
            })}
            {TIERS.slice(1).map((tier, index) => {
                const y = tier.top + 28;
                const reach = tier.half * 0.78;
                return (
                    <g key={tier.top}>
                        <path d={`M${TREE_CENTER - reach} ${y} Q${TREE_CENTER} ${y + 30} ${TREE_CENTER + reach} ${y}`}
                            stroke="#f5c542" strokeWidth="2" strokeDasharray="1 7" strokeLinecap="round" fill="none" />
                        {[0.2, 0.4, 0.6, 0.8].map((t, k) => (
                            <g key={t}>
                                <circle cx={TREE_CENTER - reach + 2 * reach * t} cy={y + 60 * t * (1 - t)} r="5"
                                    fill={LIGHTS[(k + index) % LIGHTS.length]} />
                                <circle cx={TREE_CENTER - reach + 2 * reach * t - 1.5} cy={y + 60 * t * (1 - t) - 1.5}
                                    r="1.6" fill="#fff" opacity="0.8" />
                            </g>
                        ))}
                    </g>
                );
            })}
            <polygon points={star} fill="#ffd23f" stroke="#e0a800" strokeWidth="1.5" />
        </svg>
    );
}

function Reindeer({ x, y, nose }) {
    return (
        <g transform={`translate(${x},${y})`}>
            <path d="M18 10 L40 30 L47 44" stroke="#5a3a1e" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M12 12 L-2 32 L-9 46" stroke="#6b4423" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M-20 12 L-40 26 L-54 36" stroke="#5a3a1e" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M-26 12 L-20 32 L-28 46" stroke="#6b4423" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
            <path d="M-30 -6 Q-38 -10 -35 -2 Q-37 4 -30 6Z" fill="#fff" />
            <ellipse cx="0" cy="0" rx="34" ry="17" fill="#8a5a32" />
            <ellipse cx="2" cy="8" rx="26" ry="8" fill="#b88a5c" />
            <path d="M22 -8 L40 -38 L56 -34 L38 0Z" fill="#8a5a32" />
            <ellipse cx="54" cy="-38" rx="12" ry="8" fill="#8a5a32" transform="rotate(25 54 -38)" />
            <ellipse cx="62" cy="-34" rx="6" ry="5" fill="#b88a5c" transform="rotate(25 62 -34)" />
            <path d="M44 -44 L38 -54 L47 -50Z" fill="#6b4423" />
            <circle cx="55" cy="-41" r="2" fill="#1b1b1b" />
            <path d="M50 -46 C48 -62 38 -70 30 -72 M44 -62 L36 -62 M42 -56 L48 -66 M50 -46 C54 -62 60 -70 70 -72 M58 -62 L66 -64"
                stroke="#d8c8a8" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path d="M6 -14 Q22 -20 30 -8" stroke="#d9a521" strokeWidth="2.5" fill="none" />
            {nose && <circle cx="68" cy="-31" r="4.5" fill="#e5484d" />}
        </g>
    );
}

function SleighArt() {
    return (
        <svg viewBox="0 0 660 200" aria-hidden="true">
            <g transform="translate(10,50)">
                <path d="M-4 118 L150 118 Q186 118 190 86" stroke="#d9a521" strokeWidth="5" strokeLinecap="round" fill="none" />
                <path d="M34 118 L38 92 M122 118 L120 92" stroke="#d9a521" strokeWidth="4" strokeLinecap="round" />
                <path d="M6 60 L150 60 Q176 58 184 30 L194 30 Q194 82 150 92 L26 92 Q4 92 6 60Z" fill="#c62f3a" />
                <path d="M10 66 L148 66 Q176 64 186 36" stroke="#f0c14b" strokeWidth="3" fill="none" />
                <circle cx="30" cy="52" r="22" fill="#a8552a" />
                <path d="M14 38 Q30 28 46 38" stroke="#7a3d1b" strokeWidth="3" fill="none" />
                <rect x="18" y="26" width="16" height="14" fill="#3fa7ff" />
                <rect x="24" y="26" width="4" height="14" fill="#fff" />
                <rect x="38" y="30" width="14" height="14" fill="#2aa85a" transform="rotate(8 45 37)" />
                <path d="M84 60 L84 22 Q84 8 100 8 Q116 8 116 22 L116 60Z" fill="#d6343f" />
                <rect x="84" y="46" width="32" height="6" fill="#222" />
                <rect x="96" y="44" width="8" height="10" fill="#f0c14b" />
                <path d="M108 30 Q132 38 140 54" stroke="#d6343f" strokeWidth="9" strokeLinecap="round" fill="none" />
                <circle cx="142" cy="56" r="6" fill="#fff" />
                <circle cx="100" cy="-4" r="13" fill="#f6d2b0" />
                <path d="M88 0 Q100 30 112 0 Q112 14 100 20 Q88 14 88 0Z" fill="#fff" />
                <path d="M93 -2 Q100 6 107 -2" stroke="#f0c0a0" strokeWidth="3" fill="none" />
                <circle cx="95" cy="-7" r="1.6" fill="#222" />
                <circle cx="105" cy="-7" r="1.6" fill="#222" />
                <circle cx="100" cy="-1" r="3" fill="#ee9b8c" />
                <path d="M86 -10 Q90 -34 112 -30 Q124 -28 130 -10 Q120 -22 100 -18Z" fill="#d6343f" />
                <rect x="86" y="-14" width="28" height="7" rx="3" fill="#fff" />
                <circle cx="130" cy="-8" r="6" fill="#fff" />
            </g>
            <path d="M150 112 L300 125 M300 125 L425 118 M425 118 L550 110" stroke="#7a5a2a" strokeWidth="1.5" fill="none" />
            <Reindeer x={300} y={125} />
            <Reindeer x={425} y={118} />
            <Reindeer x={550} y={110} nose />
        </svg>
    );
}

const Sleigh = () => {
    const [flying, setFlying] = useState(false);
    const [top, setTop] = useState(12);

    useEffect(() => {
        let stop;
        let start;
        const fly = () => {
            setTop(8 + Math.random() * 22);
            setFlying(true);
            stop = window.setTimeout(() => setFlying(false), SLEIGH_FLIGHT_MS);
        };
        start = window.setTimeout(fly, 8000);
        const timer = window.setInterval(fly, SLEIGH_EVERY_MS);
        return () => {
            window.clearTimeout(start);
            window.clearTimeout(stop);
            window.clearInterval(timer);
        };
    }, []);

    if (!flying) return null;
    return (
        <div
            className="winter-sleigh"
            style={{ top: `${top}%`, animationDuration: `${SLEIGH_FLIGHT_MS}ms` }}
            aria-hidden="true"
        >
            <SleighArt />
        </div>
    );
};

const WinterTheme = () => {
    const [enabled, setEnabled] = useState(readEnabled);
    const [still] = useState(prefersReducedMotion);

    const toggle = () => {
        const next = !enabled;
        setEnabled(next);
        try {
            window.localStorage.setItem(STORAGE_KEY, next ? 'on' : 'off');
        } catch {
            // не критично: выбор просто не запомнится
        }
    };

    return (
        <>
            {enabled && !still && <Snow />}
            {enabled && !still && <Sleigh />}
            {enabled && <WinterTree />}
            <button
                type="button"
                className="winter-toggle"
                onClick={toggle}
                title={enabled ? 'Выключить зимнее настроение' : 'Включить зимнее настроение'}
                aria-label="Зимняя тема"
            >
                {enabled ? '❄️' : '☃️'}
            </button>
        </>
    );
};

export default WinterTheme;
