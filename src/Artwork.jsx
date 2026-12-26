import React from "react";
import { ArrowRight } from "lucide-react";

export function Route() {
  return (
    <div className="route">
      <svg
        className="waves"
        viewBox="0 0 700 140"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="wave">
            <stop stopColor="#31d996" />
            <stop offset=".5" stopColor="#8158fe" />
            <stop offset="1" stopColor="#ff637b" />
          </linearGradient>
        </defs>
        {Array.from({ length: 29 }, (_, i) => {
          const n = i / 28;
          return (
            <path
              key={i}
              d={`M-10 ${34 + 55 * n} C55 ${145 - 120 * n} 86 68 145 67 C236 ${-50 + 186 * n} 257 ${170 - 100 * n} 350 67 C430 ${132 - 115 * n} 480 ${-32 + 196 * n} 555 67 Q633 ${138 - 142 * n} 710 ${42 + 59 * n}`}
              stroke="url(#wave)"
              strokeWidth=".9"
              opacity=".41"
              fill="none"
            />
          );
        })}
      </svg>
      <div className="service">
        <div className="disc">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#1ed760" />
            <path
              d="M13 22Q33 15 52 26"
              fill="none"
              stroke="#101011"
              strokeWidth="6"
              strokeLinecap="round"
            />
            <path
              d="M15 32Q32 26 48 35"
              fill="none"
              stroke="#101011"
              strokeWidth="5"
              strokeLinecap="round"
            />
            <path
              d="M17 41Q32 37 45 44"
              fill="none"
              stroke="#101011"
              strokeWidth="4"
              strokeLinecap="round"
            />
          </svg>
        </div>
        Spotify
      </div>
      <span className="arrow">
        <ArrowRight size={24} strokeWidth={2.5} />
      </span>
      <div className="service">
        <div className="disc">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="32" fill="#ff0033" />
            <circle
              cx="32"
              cy="32"
              r="21"
              fill="none"
              stroke="white"
              strokeWidth="2"
            />
            <path fill="white" d="M26 21v22l18-11z" />
          </svg>
        </div>
        YouTube Music
      </div>
    </div>
  );
}

export function Folder() {
  return (
    <svg width="100" height="80" viewBox="0 0 100 80" aria-hidden="true">
      <defs>
        <linearGradient id="folder" x2=".2" y2="1">
          <stop stopColor="#b79aff" />
          <stop offset="1" stopColor="#7841ed" />
        </linearGradient>
      </defs>
      <g transform="rotate(-7 50 40)">
        <path fill="#6730dc" d="M14 63V20q0-6 6-6h18l8 8h31q6 0 6 6v35z" />
        <rect
          x="27"
          y="12"
          width="47"
          height="48"
          rx="5"
          fill="#faf7ff"
          stroke="#cabafa"
          transform="rotate(15 50 36)"
        />
        <path
          d="M14 62l3-25q1-5 6-5h59q6 0 5 6l-4 25q-1 6-7 6H20q-6 0-6-7"
          fill="url(#folder)"
        />
        <path
          fill="white"
          d="M48 43l13-2v13a4 3 0 1 1-2-3v-6l-9 2v9a4 3 0 1 1-2-3z"
        />
      </g>
      <path
        fill="#9d76ff"
        d="M8 7q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9M89 1q1 7 7 8-6 1-7 8-1-7-7-8 6-1 7-8M94 50l2 5 4 1-4 2-2 5-1-5-4-2 4-1z"
      />
    </svg>
  );
}
