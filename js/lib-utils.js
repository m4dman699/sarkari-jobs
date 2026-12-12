// Local stand-in for the shadcn "@/lib/utils" module used by infinite-slider.tsx.
// cn(...) joins truthy class names (same behaviour as clsx for plain strings).
export function cn(...classes) {
  return classes.filter(Boolean).join(' ');
}
