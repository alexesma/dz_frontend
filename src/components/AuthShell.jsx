import React from 'react';
import { Card } from 'antd';
import WinterTree from './WinterTree';
import { readEnabled } from '../utils/winter';

const BULBS = 22;
const COLORS = ['#ff4d6d', '#ffd23f', '#3fd0ff', '#7CFF6B', '#ff9f1c', '#c77dff'];

function Garland() {
    return (
        <svg className="auth-garland" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
            <path d="M0 6 Q250 56 500 6 T1000 6" stroke="#1f6b3f" strokeWidth="3" fill="none" />
            {Array.from({ length: BULBS }, (_, i) => {
                const t = (i + 0.5) / BULBS;
                const x = t * 1000;
                const phase = (t * 2) % 1;
                const y = 6 + 50 * Math.sin(phase * Math.PI) * 0.5 * 1;
                return (
                    <circle key={i} cx={x} cy={y + 4} r="7" fill={COLORS[i % COLORS.length]}
                        className="auth-bulb" style={{ animationDelay: `${(i % 6) * 0.25}s` }} />
                );
            })}
        </svg>
    );
}

export default function AuthShell({ title, children }) {
    const festive = readEnabled();
    return (
        <div className={`auth-screen${festive ? ' auth-festive' : ''}`}>
            {festive && <Garland />}
            {festive && <WinterTree className="auth-tree auth-tree-left" />}
            {festive && <WinterTree className="auth-tree auth-tree-right" />}
            <div className="auth-center">
                <div className="auth-brand">
                    DragonZap
                    {festive && <span className="auth-greeting">С Новым годом!</span>}
                </div>
                <Card className="auth-card">
                    <h3 className="auth-title">{title}</h3>
                    {children}
                </Card>
            </div>
        </div>
    );
}
