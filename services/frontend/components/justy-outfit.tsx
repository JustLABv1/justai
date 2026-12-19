"use client"

import { useSyncExternalStore, type ReactNode } from "react"

import {
  outfitFor,
  type JustyOutfit,
  type OutfitChoice,
} from "@/lib/justy-outfits"
import { getSeason } from "@/lib/season"
import { useSeasonsDisabled } from "@/lib/season-preference"
import styles from "./mascot.module.css"

function subscribe(notify: () => void) {
  // A tab left open overnight changes clothes when someone looks at it again.
  document.addEventListener("visibilitychange", notify)
  return () => document.removeEventListener("visibilitychange", notify)
}
function today() {
  const now = new Date()
  return outfitFor(now, getSeason(now))
}

/** The chosen outfit, or today's. The server does not know the viewer's date. */
export function useJustyOutfit(choice: OutfitChoice): JustyOutfit | null {
  const seasonsDisabled = useSeasonsDisabled()
  const auto = useSyncExternalStore(subscribe, today, () => null)
  if (choice === "none") return null
  if (choice !== "auto") return choice
  return seasonsDisabled ? null : auto
}

function Flower({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      {[0, 72, 144, 216, 288].map((angle) => (
        <circle
          key={angle}
          cy={-4.6}
          fill={color}
          r={4.2}
          transform={`rotate(${angle})`}
        />
      ))}
      <circle fill="#ffd84d" r={3.3} />
    </g>
  )
}

// Drawn around Justy's body, which fills 100 × 93 units. Hats reach above it.
const drawings: Record<JustyOutfit, ReactNode> = {
  santa: (
    <>
      <path
        d="M20 11C21-14 38-36 60-34C79-32 91-20 92-7C84-15 77-13 80 11Q50-5 20 11Z"
        fill="#e3263b"
      />
      <path
        d="M80 11C77-13 84-15 92-7C86-21 74-25 66-22C74-14 73-4 72 7Z"
        fill="#ad1228"
      />
      <path
        d="M32-4C36-18 46-27 58-27"
        fill="none"
        stroke="#ff8391"
        strokeLinecap="round"
        strokeWidth="3.5"
      />
      <circle cx="92" cy="-4" fill="#fff" r="8" />
      <path
        d="M18 14Q50-4 82 14"
        fill="none"
        stroke="#d5dff2"
        strokeLinecap="round"
        strokeWidth="14"
      />
      <path
        d="M18 12.5Q50-5.5 82 12.5"
        fill="none"
        stroke="#fff"
        strokeLinecap="round"
        strokeWidth="11"
      />
    </>
  ),
  party: (
    <g transform="rotate(10 50 5)">
      <path d="M28 6L50-42L72 6Q50-5 28 6Z" fill="#ff4f9a" />
      <path d="M50-42L72 6Q65 2 58 1Z" fill="#c92e77" />
      <path d="M43.5-28L58-24L60.5-19L40.5-22Z" fill="#ffe14d" />
      <path d="M36.5-12L65-9L68-3L33.5-6Z" fill="#4fdcff" />
      <path
        d="M29 6Q50-5 71 6"
        fill="none"
        stroke="#ffe14d"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <circle cx="50" cy="-43" fill="#ffe14d" r="7" />
      <g strokeLinecap="round" strokeWidth="4">
        <path d="M13-18l3 4" stroke="#4fdcff" />
        <path d="M22-36l4-2" stroke="#ffe14d" />
        <path d="M82-32l4 3" stroke="#ff4f9a" />
        <path d="M89-12l1-5" stroke="#7dea7a" />
      </g>
    </g>
  ),
  beanie: (
    <>
      <circle cx="50" cy="-25" fill="#fff" r="10" />
      <circle cx="53" cy="-22" fill="#cddcf3" r="5" />
      <path d="M15 13C13-31 87-31 85 13Q50-5 15 13Z" fill="#e2574c" />
      <path
        d="M17 1Q50-19 83 1"
        fill="none"
        stroke="#fff"
        strokeDasharray="5 5"
        strokeWidth="5"
      />
      <path
        d="M15 14Q50-4 85 14"
        fill="none"
        stroke="#a83337"
        strokeLinecap="round"
        strokeWidth="14"
      />
      <path
        d="M15 12.500Q50-5.5 85 12.5"
        fill="none"
        stroke="#f47c69"
        strokeLinecap="round"
        strokeWidth="11"
      />
      <path
        d="M15 12.500Q50-5.5 85 12.5"
        fill="none"
        stroke="#c9473f"
        strokeDasharray="1.5 6"
        strokeWidth="10"
      />
    </>
  ),
  flowers: (
    <>
      <path
        d="M14 16Q50-9 86 16"
        fill="none"
        stroke="#39a85b"
        strokeLinecap="round"
        strokeWidth="5"
      />
      <g fill="#6fd66f">
        <ellipse cx="25" cy="3" rx="6" ry="3" transform="rotate(-50 25 3)" />
        <ellipse cx="42" cy="-5" rx="6" ry="3" transform="rotate(-70 42 -5)" />
        <ellipse cx="59" cy="-5" rx="6" ry="3" transform="rotate(70 59 -5)" />
        <ellipse cx="76" cy="3" rx="6" ry="3" transform="rotate(50 76 3)" />
      </g>
      <Flower color="#ff8fc2" x={16} y={13} />
      <Flower color="#fff" x={33} y={4} />
      <Flower color="#ff6f91" x={50} y={1} />
      <Flower color="#fff" x={67} y={4} />
      <Flower color="#c69bff" x={84} y={13} />
    </>
  ),
  bunny: (
    <>
      <g transform="rotate(-13 33 8)">
        <ellipse cx="33" cy="-17" fill="#fff" rx="10.5" ry="27" />
        <ellipse cx="33" cy="-15" fill="#ffa9c6" rx="5" ry="19" />
      </g>
      <g transform="rotate(15 67 8)">
        <ellipse cx="67" cy="-17" fill="#fff" rx="10.5" ry="27" />
        <ellipse cx="67" cy="-15" fill="#ffa9c6" rx="5" ry="19" />
      </g>
      <path
        d="M17 15Q50-7 83 15"
        fill="none"
        stroke="#ff82ad"
        strokeLinecap="round"
        strokeWidth="6"
      />
    </>
  ),
  strawhat: (
    <g transform="rotate(-5 50 6)">
      <ellipse cx="50" cy="9" rx="53" ry="10.5" fill="#d99a3c" />
      <ellipse cx="50" cy="6.5" rx="53" ry="10" fill="#f7cf72" />
      <ellipse
        cx="50"
        cy="6"
        rx="44"
        ry="6.5"
        fill="none"
        stroke="#e3ac4b"
        strokeWidth="1.8"
      />
      <path
        d="M23 5C23-22 33-29 50-28C67-29 77-22 77 5Q50 14 23 5Z"
        fill="#fbd984"
      />
      <path
        d="M63-26C73-22 77-14 77 5Q71 7.5 63 8.600C68-4 68-16 63-26Z"
        fill="#e9b655"
      />
      <path
        d="M27-15Q50-8 73-15M36-25Q50-21 64-25"
        fill="none"
        stroke="#e3ac4b"
        strokeWidth="1.8"
      />
      <path
        d="M22.800 5Q50 14.500 77.200 5L76.600-6Q50 3.500 23.400-6Z"
        fill="#ff5a5f"
      />
    </g>
  ),
  scarf: (
    <>
      <path d="M65 78L85 75L91 101L73 105Z" fill="#b9501f" />
      <path
        d="M74 106l-1 5M80 105l0 5M86 103l1 5"
        stroke="#f3a13d"
        strokeLinecap="round"
        strokeWidth="2.5"
      />
      <path d="M68 87L88 83L90 89L70 93Z" fill="#ffc25c" />
      <path
        d="M10 69Q50 97 90 69"
        fill="none"
        stroke="#b9501f"
        strokeLinecap="round"
        strokeWidth="16"
      />
      <path
        d="M10 67Q50 95 90 67"
        fill="none"
        stroke="#e87731"
        strokeLinecap="round"
        strokeWidth="13"
      />
      <path
        d="M10 67Q50 95 90 67"
        fill="none"
        stroke="#ffc25c"
        strokeDasharray="6 12"
        strokeWidth="13"
      />
      <g transform="translate(57 -1) rotate(24)">
        <path
          d="M0 9V1"
          stroke="#8d4a1d"
          strokeLinecap="round"
          strokeWidth="2.5"
        />
        <path
          d="M0 3L-12 5L-9-1L-17-8L-9-9L-8-15L-3-11L0-22L3-11L8-15L9-9L17-8L9-1L12 5Z"
          fill="#f0592b"
          strokeLinejoin="round"
          stroke="#f0592b"
          strokeWidth="2"
        />
        <path
          d="M0 2V-15M0-3L-9-6M0-3L9-6"
          fill="none"
          stroke="#ffb25e"
          strokeLinecap="round"
          strokeWidth="1.5"
        />
      </g>
    </>
  ),
  witch: (
    <>
      <ellipse
        cx="50"
        cy="8"
        fill="#241640"
        rx="49"
        ry="9"
        transform="rotate(-4 50 8)"
      />
      <path
        d="M22 5C35-8 34-30 50-43C60-49 72-43 78-32C70-35 64-32 66-24C68-12 71-4 78 2Q50 14 22 5Z"
        fill="#472b78"
      />
      <path
        d="M78 2C71-4 68-12 66-24C64-32 70-35 78-32C69-42 59-39 58-27C57-14 60-2 63 6Z"
        fill="#321d58"
      />
      <path d="M25 2Q50 11 75-1L72-9Q50 1 30-6Z" fill="#ff8a2b" />
      <rect
        fill="none"
        height="9"
        rx="1.5"
        stroke="#ffe27a"
        strokeWidth="3"
        width="11"
        x="45"
        y="-5"
      />
    </>
  ),
}

/** Clothes for Justy, drawn over the body and under the eyes. */
export function JustyOutfitLayer({ outfit }: { outfit: JustyOutfit }) {
  return (
    <svg aria-hidden="true" className={styles.outfit} viewBox="0 0 100 93">
      {drawings[outfit]}
    </svg>
  )
}
