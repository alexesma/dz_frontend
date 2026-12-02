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
            <span className="winter-sleigh-santa">🛷🎅</span>
            <span className="winter-sleigh-deer">🦌🦌</span>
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
            {enabled && <div className="winter-tree" aria-hidden="true">🎄</div>}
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
