import { Check } from 'lucide-react';
import { INTEREST_OPTIONS } from '../data/gyeongsan.ts';

interface InterestSelectorProps {
  selected: string[];
  onChange: (next: string[]) => void;
  label?: string;
}

export function InterestSelector({
  selected,
  onChange,
  label = '관심 분야',
}: InterestSelectorProps) {
  const toggle = (item: string) => {
    if (selected.includes(item)) {
      onChange(selected.filter((x) => x !== item));
    } else if (selected.length < 10) {
      onChange([...selected, item]);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-slate-700">{label}</span>
        <span className="text-xs text-slate-500 tabular-nums">{selected.length}/10</span>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-2">
        {INTEREST_OPTIONS.map((item) => {
          const active = selected.includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggle(item)}
              className={`inline-flex min-h-8 items-center gap-1 rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              {active && <Check className="h-3 w-3" />}
              {item}
            </button>
          );
        })}
      </div>
    </div>
  );
}
