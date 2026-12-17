interface StarIconProps {
  className?: string;
}

export function StarIcon({ className = "w-7 h-7" }: StarIconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 1.2l2.95 7.25 7.8.65-5.95 5.1 1.82 7.6L12 17.75 5.38 21.8l1.82-7.6L1.25 9.1l7.8-.65L12 1.2z" />
    </svg>
  );
}
