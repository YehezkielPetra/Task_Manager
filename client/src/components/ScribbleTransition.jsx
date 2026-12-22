import React from 'react';

const SCRIBBLE_PATH =
  'M -120 70 C 180 40, 820 90, 1120 40 ' +
  'L -120 250 C 200 220, 800 270, 1120 220 ' +
  'L -120 430 C 180 400, 820 450, 1120 400 ' +
  'L -120 610 C 200 580, 800 630, 1120 580 ' +
  'L -120 790 C 180 760, 820 810, 1120 760 ' +
  'L -120 960 C 220 930, 820 980, 1120 940';

const ScribbleTransition = ({ active }) => {
  if (!active) return null;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-[100] pointer-events-none overflow-hidden scribble-overlay"
    >
      <svg
        viewBox="0 0 1000 1000"
        preserveAspectRatio="none"
        className="w-full h-full block"
      >
        {/* Main cobalt marker scribble */}
        <path
          d={SCRIBBLE_PATH}
          pathLength="1"
          fill="none"
          stroke="#2563eb"
          strokeWidth="230"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="scribble-stroke"
        />
        {/* Subtle lighter blue highlight stroke for marker texture */}
        <path
          d={SCRIBBLE_PATH}
          pathLength="1"
          fill="none"
          stroke="#3b82f6"
          strokeWidth="90"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="scribble-stroke-highlight"
        />
      </svg>
    </div>
  );
};

export default ScribbleTransition;
