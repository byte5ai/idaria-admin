import type { SVGProps } from "react";

import { type IconName, ICONS } from "./icon-paths";

export type { IconName };

type IconProps = Omit<SVGProps<SVGSVGElement>, "name"> & {
  name: IconName;
  size?: number;
};

export function Icon({
  name,
  size = 16,
  strokeWidth = 1.5,
  ...rest
}: IconProps) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ width: size, height: size, flexShrink: 0 }}
      {...rest}
    >
      {ICONS[name]}
    </svg>
  );
}

export function Mark({ size = 18 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 32 150 150"
      style={{ width: size, height: size, flexShrink: 0 }}
    >
      <path
        d="M24.14 82.49A47 47 0 1 1 24.14 132.31"
        fill="none"
        stroke="currentColor"
        strokeWidth="16"
        strokeLinecap="round"
      />
      <circle cx="64" cy="107.4" r="11.5" fill="currentColor" />
    </svg>
  );
}
