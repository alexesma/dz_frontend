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

export default function WinterTree({ className = 'winter-tree' }) {
    const star = Array.from({ length: 10 }, (_, i) => {
        const radius = i % 2 === 0 ? 15 : 6.5;
        return `${(TREE_CENTER + radius * Math.sin((i * Math.PI) / 5)).toFixed(1)},${(30 - radius * Math.cos((i * Math.PI) / 5)).toFixed(1)}`;
    }).join(' ');
    return (
        <svg className={className} viewBox="0 0 260 380" aria-hidden="true">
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

