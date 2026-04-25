'use client'

import { useId } from 'react'

/**
 * Compact terminal-style SVG — short window, minimal lines.
 */
type Variant = 'jobs' | 'notFound'

const LINE_H = 12
const START_Y = 46
const FONT_SIZE = 10

export default function TerminalIllustration({
  variant = 'jobs',
  className = '',
}: {
  variant?: Variant
  className?: string
}) {
  const scanId = useId().replace(/:/g, '')

  const lines =
    variant === 'jobs'
      ? [
          { fill: '#a3a3a3', text: '$ tierup jobs search' },
          { fill: '#86efac', text: '[ok] Apify + Claude | save | star' },
        ]
      : [
          { fill: '#a3a3a3', text: '$ cd /tierup/jobs' },
          { fill: '#fca5a5', text: 'bash: 404 not found' },
        ]

  /* viewBox height ~124: title strip + compact body */
  const VB_W = 288
  const VB_H = 124
  const winW = VB_W - 2
  const winH = VB_H - 2
  const titleH = 28
  const bodyY = 34
  const bodyH = 78
  const bodyPad = 8

  return (
    <svg
      className={className}
      viewBox={`0 0 ${VB_W} ${VB_H}`}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
    >
      <rect x="1" y="1" width={winW} height={winH} rx="9" fill="#ffffff" stroke="#e5e5e5" strokeWidth="2" />
      <rect x="1" y="1" width={winW} height={titleH} rx="9" fill="#fafafa" />
      <rect x="1" y={titleH - 6} width={winW} height="8" fill="#fafafa" />
      <line x1="1" y1={titleH + 1} x2={VB_W - 1} y2={titleH + 1} stroke="#e5e5e5" strokeWidth="1" />
      <circle cx="16" cy="15" r="4" fill="#ff5f57" opacity="0.9" />
      <circle cx="30" cy="15" r="4" fill="#febc2e" opacity="0.9" />
      <circle cx="44" cy="15" r="4" fill="#28c840" opacity="0.9" />
      <text
        x={VB_W / 2}
        y="19"
        textAnchor="middle"
        fill="#737373"
        fontSize="10"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
      >
        tierup-ai — zsh
      </text>
      <rect
        x={bodyPad}
        y={bodyY}
        width={VB_W - 2 * bodyPad}
        height={bodyH}
        rx="5"
        fill="#171717"
      />
      <rect
        x={bodyPad}
        y={bodyY}
        width={VB_W - 2 * bodyPad}
        height={bodyH}
        rx="5"
        fill={`url(#${scanId})`}
        opacity="0.35"
      />
      <defs>
        <linearGradient id={scanId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.03" />
          <stop offset="50%" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="100%" stopColor="#ffffff" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      {lines.map((line, i) => (
        <text
          key={i}
          x="18"
          y={START_Y + i * LINE_H}
          fill={line.fill}
          fontSize={FONT_SIZE}
          fontFamily="ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace"
        >
          {line.text}
        </text>
      ))}
      <rect
        x="18"
        y={START_Y + lines.length * LINE_H - 9}
        width="6"
        height="10"
        rx="1"
        fill="#fafafa"
      >
        <animate attributeName="opacity" values="1;0.15;1" dur="1.15s" repeatCount="indefinite" />
      </rect>
    </svg>
  )
}
