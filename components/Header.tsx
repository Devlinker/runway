"use client";

import React from "react";

interface HeaderProps {
  bagCount: number;
  storeName?: string;
  onReturnEntry: () => void;
  onOpenBag: () => void;
}

export function Header({
  bagCount,
  storeName = "Runway",
  onReturnEntry,
  onOpenBag,
}: HeaderProps) {
  return (
    <header className="w-full h-[68px] min-[750px]:h-[88px] bg-white border-b border-[#C8C8C8] shrink-0 z-30 relative">
      <div className="w-full max-w-[1220px] h-full mx-auto px-4 min-[750px]:px-[40px] flex items-center justify-between">
      <button
        type="button"
        onClick={onReturnEntry}
        aria-label={`${storeName} home — return to first look`}
        className="flex items-center gap-2.5 text-[#151413] hover:opacity-75 transition-opacity focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413] cursor-pointer"
      >
        <svg
          width="34"
          height="22"
          viewBox="0 0 34 22"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className="w-[28px] h-[18px] min-[750px]:w-[34px] min-[750px]:h-[22px]"
        >
          {/* Compact monochrome three slanted Adidas bars */}
          <polygon points="3.5,21 9.5,21 6.2,13.5 0.2,13.5" fill="#151413" />
          <polygon points="12.2,21 18.2,21 13.0,8.2 7.0,8.2" fill="#151413" />
          <polygon points="20.9,21 26.9,21 19.6,2.8 13.6,2.8" fill="#151413" />
        </svg>
      </button>

      <nav
        aria-label="Primary navigation"
        className="flex items-center gap-5 min-[750px]:gap-8 text-[13px] min-[750px]:text-[14px] text-[#151413] font-nav"
      >
        <button
          type="button"
          onClick={onReturnEntry}
          className="hover:text-[#66625C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413] cursor-pointer"
        >
          Home
        </button>

        <a
          href="#"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden min-[750px]:inline-block hover:text-[#66625C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413]"
        >
          Originals
        </a>

        <a
          href="#"
          target="_blank"
          rel="noopener noreferrer"
          className="hidden min-[750px]:inline-block hover:text-[#66625C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413]"
        >
          Sportswear
        </a>

        <button
          type="button"
          onClick={onReturnEntry}
          className="hover:text-[#66625C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413] cursor-pointer"
        >
          Runway
        </button>

        <button
          type="button"
          onClick={onOpenBag}
          aria-label={`Open styling bag (${bagCount} ${bagCount === 1 ? "item" : "items"})`}
          className="relative inline-flex items-center gap-1.5 hover:text-[#66625C] transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#151413] cursor-pointer"
        >
          <svg
            width="18"
            height="19"
            viewBox="0 0 18 19"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M2.25 5.75H15.75L14.85 17.25H3.15L2.25 5.75Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path
              d="M6 5.75V4.5C6 2.84315 7.34315 1.5 9 1.5C10.6569 1.5 12 2.84315 12 4.5V5.75"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          </svg>
          <span className="tabular-nums text-[12px] min-w-[1ch]" data-testid="bag-count">
            {bagCount}
          </span>
        </button>
      </nav>
      </div>
    </header>
  );
}

