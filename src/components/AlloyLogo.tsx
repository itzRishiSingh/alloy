import React from 'react';

interface AlloyLogoProps {
  className?: string;
}

/** Braun / Teenage Engineering geometric signal-orange badge */
export const AlloyLogo: React.FC<AlloyLogoProps> = ({ className = 'w-5 h-5' }) => {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect x="1.5" y="1.5" width="21" height="21" rx="4.5" fill="#F2541B" />
      <rect
        x="1.5"
        y="1.5"
        width="21"
        height="21"
        rx="4.5"
        stroke="#181816"
        strokeOpacity="0.22"
        strokeWidth="1.2"
      />
      <circle cx="12" cy="12" r="4.2" fill="#ECEAE4" />
      <circle cx="12" cy="12" r="1.4" fill="#181816" />
    </svg>
  );
};
