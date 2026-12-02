import React, { useEffect, useRef, useState } from 'react';
import WinterTree from './WinterTree';
import { STORAGE_KEY, readEnabled } from '../utils/winter';

const FLAKES = 70;
const SLEIGH_EVERY_MS = 75000;
const SLEIGH_FLIGHT_MS = 16000;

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
