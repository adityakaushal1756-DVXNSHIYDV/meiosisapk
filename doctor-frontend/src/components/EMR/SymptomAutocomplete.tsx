import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { apiUrl, getAuthHeader } from '../../lib/api';
import { Loader } from 'lucide-react';

interface SymptomAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onSelect: (name: string) => void;
  suggestions: Array<{ name: string; severity: string }>;
  placeholder?: string;
  className?: string;
  autoFocus?: boolean;
  full?: boolean;
}

export function SymptomAutocomplete({
  value,
  onChange,
  onSelect,
  suggestions: initialSuggestions = [],
  placeholder = "Complaint",
  className = "",
  autoFocus,
  full = false
}: SymptomAutocompleteProps) {
  const [query, setQuery] = useState(value);
  const [results, setResults] = useState<string[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [dropPos, setDropPos] = useState<{ top: number; left: number; width: number } | null>(null);

  const inputRef = useRef<HTMLInputElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setQuery(value); }, [value]);

  function computePos() {
    const input = inputRef.current;
    if (!input) return;

    const inputRect = input.getBoundingClientRect();
    const dropH = 200;
    const spaceBelow = window.innerHeight - inputRect.bottom;
    const spaceAbove = inputRect.top;
    const openUp = spaceBelow < dropH && spaceAbove > spaceBelow;
    if (inputRect.width === 0) return;

    setDropPos({
      top: openUp ? inputRect.top - dropH - 4 : inputRect.bottom + 4,
      left: inputRect.left,
      width: Math.max(inputRect.width, 240),
    });
  }

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (wrapperRef.current && !wrapperRef.current.contains(target) && 
          !(document.getElementById('symptom-autocomplete-portal')?.contains(target))) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const handler = () => computePos();
    window.addEventListener('scroll', handler, true);
    window.addEventListener('resize', handler);
    return () => {
      window.removeEventListener('scroll', handler, true);
      window.removeEventListener('resize', handler);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    
    if (!query.trim()) { 
      if (!full) {
        setResults(initialSuggestions.map(s => s.name).slice(0, 10)); 
      } else {
        setResults([]);
      }
      setActiveIndex(-1);
      return; 
    }
    
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const response = await fetch(
          apiUrl(`/intel/suggestions?type=symptom&query=${encodeURIComponent(query)}&full=${full}`),
          { headers: getAuthHeader() }
        );
        const data = await response.json();
        if (Array.isArray(data.suggestions)) {
          setResults(data.suggestions);
          setActiveIndex(data.suggestions.length > 0 ? 0 : -1);
        } else {
          // Fallback to local filter if API fails
          const q = query.toLowerCase();
          const filtered = initialSuggestions
            .map(s => s.name)
            .filter(name => name.toLowerCase().includes(q))
            .slice(0, 10);
          setResults(filtered);
          setActiveIndex(filtered.length > 0 ? 0 : -1);
        }
      } catch (err) {
        console.warn('[SymptomAutocomplete] Search failed:', err);
      } finally {
        setLoading(false);
      }
    }, 150); // Faster debounce

    return () => clearTimeout(timer);
  }, [query, isOpen, initialSuggestions, full]);

  const selectItem = (name: string) => {
    onChange(name);
    setQuery(name);
    setIsOpen(false);
    onSelect(name);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen || results.length === 0) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex(prev => (prev + 1) % results.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex(prev => (prev - 1 + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (activeIndex >= 0) {
        e.preventDefault();
        selectItem(results[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  const dropdown = isOpen && results.length > 0 ? createPortal(
    <div
      id="symptom-autocomplete-portal"
      style={{
        position: 'fixed',
        top: dropPos?.top ?? 0,
        left: dropPos?.left ?? 0,
        width: dropPos?.width ?? 240,
        zIndex: 99999,
        maxHeight: 200,
        overflowY: 'auto',
        borderRadius: 14,
        border: '1px solid rgba(255,255,255,0.12)',
        background: '#0e1a27',
        boxShadow: '0 12px 32px rgba(0,0,0,0.6)',
        backdropFilter: 'blur(20px)',
      }}
      className="no-scrollbar"
    >
      {results.map((name, index) => (
        <button
          key={`${name}-${index}`}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            selectItem(name);
          }}
          style={{
            display: 'flex',
            width: '100%',
            alignItems: 'center',
            padding: '8px 12px',
            fontSize: 12,
            background: index === activeIndex ? 'rgba(56, 189, 248, 0.15)' : 'transparent',
            border: 'none',
            borderBottom: index !== results.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none',
            cursor: 'pointer',
            textAlign: 'left',
            color: index === activeIndex ? '#38bdf8' : 'rgba(255,255,255,0.85)',
            transition: 'background 0.12s, color 0.12s',
          }}
          onMouseEnter={() => setActiveIndex(index)}
        >
          {name}
        </button>
      ))}
    </div>,
    document.body
  ) : null;

  return (
    <div className={`relative flex flex-col ${className}`} ref={wrapperRef}>
      <input
        ref={inputRef}
        className="input-shell w-full py-1.5 text-sm font-medium border-transparent focus:border-sky-400/30"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          onChange(e.target.value);
          setIsOpen(true);
          setTimeout(computePos, 0);
        }}
        onFocus={() => {
          setIsOpen(true);
          computePos();
        }}
        onKeyDown={handleKeyDown}
        autoFocus={autoFocus}
        placeholder={placeholder}
      />
      {loading && (
        <div className="absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none">
          <Loader size={13} className="animate-spin text-sky-400/60" />
        </div>
      )}
      {dropdown}
    </div>
  );
}

