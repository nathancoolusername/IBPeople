"use client";

import Link from "next/link";
import { useState, useRef, useEffect } from "react";
import { ChevronDown } from "lucide-react";
import { DiplomaProBadge } from "@/components/DiplomaProBadge";

export default function ProfileDropdown({
  display_name,
  points,
  is_pro,
  sign_out,
  id,
  isAdmin,
  isAmbassador,
}: {
  display_name: string;
  id: string;
  points: number;
  is_pro: boolean;
  sign_out: () => void;
  isAdmin?: boolean;
  /** A current ambassador: links to their ambassador page. */
  isAmbassador?: boolean;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  return (
    <div className="relative w-full" ref={ref}>
      <div className="flex flex-row items-center gap-sm w-full justify-between">
        <button
          onClick={() => setIsOpen(!isOpen)}
          className="flex flex-row cursor-pointer text-body-md text-on-surface hover:border-primary transition-colors flex-1 min-w-0 justify-between"
        >
          <span className="text-body-md sm:text-body-lg text-primary font-bold font-serif flex flex-col min-w-0">
            <span className="break-words">{display_name}</span>
            {is_pro && (
              <DiplomaProBadge className="hidden sm:block text-on-primary-fixed-variant text-label-md self-start font-bold" />
            )}
          </span>
          <ChevronDown
            className={`w-4 h-4 sm:w-[22px] sm:h-[22px] shrink-0 text-on-primary-fixed-variant font-bold transition-transform ${isOpen ? "rotate-180" : ""}`}
          />
        </button>
        <Link
          href="/leaderboard"
          className="hidden sm:inline text-label-md text-on-surface-variant hover:text-primary hover:underline shrink-0 whitespace-nowrap"
        >
          {points}pts
        </Link>
      </div>
      {isOpen && (
        <div
          className={`absolute right-0 top-full mt-xs bg-surface-raised glass border border-outline-variant rounded-xl shadow-md z-10 min-w-full overflow-hidden`}
        >
          <Link href={`/profile/${id}`}>
            <button
              onClick={() => {
                setIsOpen(false);
              }}
              className={`cursor-pointer w-full text-left px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif`}
            >
              See profile
            </button>
          </Link>
          {/* Phones don't show the points beside the name, so the leaderboard is here too. */}
          <Link href="/leaderboard" onClick={() => setIsOpen(false)} className="sm:hidden block px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif">
            Leaderboard · {points} pts
          </Link>
          {isAmbassador && (
            <Link href="/ambassador" onClick={() => setIsOpen(false)} className="block px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif">
              Ambassador page
            </Link>
          )}
          <Link href="/codes" onClick={() => setIsOpen(false)} className="block px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif">
            Codes
          </Link>
          <Link href="/squads" onClick={() => setIsOpen(false)} className="block px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif">
            Squads
          </Link>
          {isAdmin && (
            <Link href="/admin">
              <button
                onClick={() => {
                  setIsOpen(false);
                }}
                className={`cursor-pointer w-full text-left px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-primary font-serif`}
              >
                Admin
              </button>
            </Link>
          )}
          <button
            onClick={() => {
              setIsOpen(false);
              sign_out();
            }}
            className={`cursor-pointer w-full text-left px-md py-sm text-body-lg transition-colors hover:bg-surface-container text-error font-serif`}
          >
            Sign Out
          </button>
        </div>
      )}
    </div>
  );
}
