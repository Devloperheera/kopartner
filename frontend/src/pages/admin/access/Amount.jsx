import React, { useSyncExternalStore } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// One show/hide choice for every amount in the admin panel. Hidden until the admin opens it.
const STORAGE_KEY = 'admin_show_amounts';
const listeners = new Set();
let visible = localStorage.getItem(STORAGE_KEY) === '1';

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const toggleAmounts = () => {
  visible = !visible;
  localStorage.setItem(STORAGE_KEY, visible ? '1' : '0');
  listeners.forEach((listener) => listener());
};

const useAmountsVisible = () => useSyncExternalStore(subscribe, () => visible);

/** Wrap any rupee amount in this so the eye icon can hide it */
export const Amount = ({ children }) => (
  useAmountsVisible() ? <>{children}</> : <span aria-label="Amount hidden" className="tracking-wider">₹ ••••</span>
);

/** The eye icon. Every copy of it shows or hides all amounts together. */
export const AmountToggle = ({ className = '', size = 'h-3.5 w-3.5', label }) => {
  const shown = useAmountsVisible();
  const Icon = shown ? Eye : EyeOff;
  const title = shown ? 'Amount chhupayein' : 'Amount dikhayein';
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); toggleAmounts(); }}
      title={title}
      aria-label={title}
      aria-pressed={shown}
      className={`inline-flex items-center gap-1.5 align-middle rounded p-0.5 opacity-80 hover:opacity-100 transition ${className}`}
    >
      <Icon className={size} />
      {label && <span>{label}</span>}
    </button>
  );
};
